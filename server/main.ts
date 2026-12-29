import { readSnow, snowpack, snowPacket, type Snowpack } from '../shared/snowpack.ts'
import { BUS_PHYSICS_CONFIG } from '../shared/busPhysicsConfig.ts'
import { decodeSurvey } from '../shared/baltBin.ts'
import { diffSnapshot, quantizeValue } from '../shared/snapshot.ts'
import { modelOf } from '../shared/fleet.ts'
import { useDistrict } from '../shared/baltGeo.ts'
import { districtSpawn } from '../shared/game.ts'
import { gridBasis } from '../shared/expedition.ts'
import http from 'node:http'
import { createHash, randomBytes, randomInt } from 'node:crypto'
import { mkdirSync, writeFileSync, readFileSync, renameSync, existsSync } from 'node:fs'
import { WebSocketServer, WebSocket } from 'ws'
import sirv from 'sirv'
import { action, fresh, newPlayer, step, type Game, type Player } from '../shared/game.ts'
import { idle, newBus, type Input } from '../shared/vehicle.ts'
import { clamp } from '../shared/route.ts'
import { Inbox, pack } from './inbox.ts'
import { buy, newCareer, noUpgrades, prepare, settle, type Career } from '../shared/career.ts'

const port = Number(process.env.PORT || 1615),
  host = process.env.HOST || '127.0.0.1'
const prod = process.argv.includes('--production')
const surveyRoot = (prod ? 'dist' : 'public') + '/baltupiai/'
const surveyBinPath = surveyRoot + 'survey.bin'
if (prod && existsSync(surveyBinPath)) {
  const raw = readFileSync(surveyBinPath)
  const { map, dem } = decodeSurvey(
    raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength),
  )
  useDistrict(map, dem)
} else {
  const surveyFile = (name: string) =>
    JSON.parse(readFileSync(surveyRoot + name + '.json', 'utf8'))
  useDistrict(surveyFile('map'), surveyFile('height'))
}
const server = http.createServer()
const handler = prod
  ? sirv('dist', { single: true, etag: true, brotli: true })
  : (
      await (
        await import('vite')
      ).createServer({
        server: {
          middlewareMode: true,
          hmr: { server },
          fs: {
            deny: [
              '.env',
              '.env.*',
              '*.{crt,pem}',
              '**/.git/**',
              '**/.saves/**',
              '**/.tools/**',
              '**/references/**',
              '**/screenshots/**',
            ],
          },
        },
        appType: 'spa',
      })
    ).middlewares
server.on('request', (req, res) =>
  handler(req, res, () => {
    res.writeHead(404)
    res.end()
  }),
)
const sockets = new WebSocketServer({
  noServer: true,
  maxPayload: 16384,
  // Consecutive snapshots are nearly identical, so a shared window shrinks them to one small packet.
  perMessageDeflate: { threshold: 256, zlibDeflateOptions: { level: 1 } },
})
server.on('upgrade', (req, sock, head) => {
  if (req.url !== '/room') return
  if (
    req.headers.origin &&
    (!URL.canParse(req.headers.origin) || new URL(req.headers.origin).host !== req.headers.host)
  ) {
    sock.destroy()
    return
  }
  sockets.handleUpgrade(req, sock, head, (ws) => sockets.emit('connection', ws, req))
})
type Room = {
  code: string
  g: Game
  host: string
  solo: boolean
  tokens: Record<string, string>
  clients: Map<string, WebSocket>
  input: Record<string, Input>
  inbox: Record<string, Inbox>
  sent: number
  last: Record<string, number>
  left: Record<string, number>
  empty: number
  // The crew's career and the file it lives in, named by a hash of the creator's secret key.
  career: Career
  careerFile: string
}
const syncedBed = new WeakMap<WebSocket, { bed: Snowpack; missed: Set<number> }>()
const deltaClients = new WeakMap<WebSocket, { baseline: Record<string, unknown> | null }>()
const rooms = new Map<string, Room>()
const id = () => randomBytes(8).toString('hex')
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const code = () => Array.from({ length: 5 }, () => alphabet[randomInt(alphabet.length)]).join('')
const send = (s: WebSocket, data: unknown) => {
  if (s.readyState === 1) s.send(JSON.stringify(data))
}
const saveDir = process.env.SAVE_DIR || '.saves'
mkdirSync(saveDir, { recursive: true })
const file = (c: string) => saveDir + '/' + c + '.json'
const careerPath = (f: string) => saveDir + '/career-' + f + '.json'
function loadCareer(f: string): Career {
  const c = newCareer()
  if (!f || !existsSync(careerPath(f))) return c
  try {
    const data = JSON.parse(readFileSync(careerPath(f), 'utf-8'))
    return { ...c, ...data, up: { ...noUpgrades(), ...data.up } }
  } catch {
    return c
  }
}
function saveCareer(r: Room) {
  if (!r.careerFile) return
  writeFileSync(careerPath(r.careerFile) + '.tmp', JSON.stringify(r.career), { mode: 0o600 })
  renameSync(careerPath(r.careerFile) + '.tmp', careerPath(r.careerFile))
}
function save(r: Room) {
  if (!r.solo || r.g.phase === 'lobby') return
  const { g, host, code, tokens, careerFile } = r
  writeFileSync(
    file(code) + '.tmp',
    JSON.stringify({ g: { ...g, bed: snowPacket(g.bed, true) }, host, code, tokens, careerFile }),
    {
      mode: 0o600,
    },
  )
  renameSync(file(code) + '.tmp', file(code))
}
function room(solo: boolean, c: string) {
  const r: Room = {
    solo,
    code: c,
    g: fresh(),
    host: '',
    tokens: {},
    input: {},
    inbox: {},
    sent: 0,
    clients: new Map(),
    last: {},
    left: {},
    empty: Date.now(),
    career: newCareer(),
    careerFile: '',
  }
  rooms.set(c, r)
  return r
}
function reset(r: Room) {
  const old = r.g.players,
    { district: real, model } = r.g.bus
  r.g = fresh()
  r.g.bus.model = model
  if (real) districtSpawn(r.g)
  r.g.career = r.career
  r.g.night = r.career.night
  prepare(r.g)
  r.left = {}
  r.last = {}
  for (const box of Object.values(r.inbox)) box.clear()
  for (const [i, p] of Object.values(old).entries()) {
    if (p.online) {
      const q = (r.g.players[p.id] = newPlayer(p.id, p.name, i))
      q.look = p.look
      if (real) districtSpawn(r.g, q)
      q.ready = true
      r.input[p.id] = { ...idle(), yaw: q.yaw }
    } else delete r.tokens[p.id]
  }
  r.g.phase = 'play'
}
function disconnect(r: Room, p: Player) {
  r.clients.delete(p.id)
  delete r.inbox[p.id]
  r.empty = Date.now()
  p.online = false
  p.ready = false
  p.puzzle = ''
  p.seat = -1
  if (r.g.bus.driver === p.id) {
    r.g.bus.driver = ''
    p.x = 0
    p.z = -3.6
  }
  if (r.host === p.id && r.clients.size) r.host = r.clients.keys().next().value!
  if (!r.solo) r.left[p.id] = r.g.time
  save(r)
}
let tickMs = 0
sockets.on('connection', (ws) => {
  let r: Room | undefined,
    uid = '',
    count = 0,
    start = 0,
    actions = 0
  const error = (error: string) => send(ws, { error })
  ws.on('message', (raw) => {
    const now = Date.now()
    if (now - start >= 1000) {
      count = actions = 0
      start = now
    }
    if (++count > 90) return
    let m
    try {
      m = JSON.parse(raw.toString())
    } catch {
      return
    }
    if (!m || typeof m.type !== 'string') return
    if (m.type === 'echo') {
      send(ws, { echo: Number(m.t) })
      return
    }
    if (!uid) {
      if (!['create', 'join', 'resume'].includes(m.type)) return
      const name = (typeof m.name === 'string' ? m.name : '').trim().slice(0, 18) || '1615'
      const c = typeof m.code === 'string' ? m.code.toUpperCase() : ''
      if (m.type === 'create') {
        let key = code()
        while (rooms.has(key) || existsSync(file(key))) key = code()
        r = room(!!m.solo, key)
        r.g.bus.district = m.district === true
        r.g.bus.model = modelOf(m.model)
        // Only a hash of the secret names the file, and the secret itself is never sent out.
        if (typeof m.career === 'string' && /^[0-9a-f]{48}$/.test(m.career)) {
          r.careerFile = createHash('sha256').update(m.career).digest('hex').slice(0, 32)
          r.career = loadCareer(r.careerFile)
        }
        r.g.career = r.career
        r.g.night = r.career.night
      } else {
        if (!/^[A-Z2-9]{5}$/.test(c)) return error('missing')
        r = rooms.get(c)
        if (!r && m.type === 'resume' && existsSync(file(c))) {
          try {
            const data = JSON.parse(readFileSync(file(c), 'utf-8'))
            if (!data.g?.players || !data.tokens || data.code !== c) return error('missing')
            // Saves from before a control was added lack its field.
            const previous = data.g
            delete previous.ghost
            delete previous.tension
            const legacy = !previous.post
            data.g = {
              ...fresh(),
              ...previous,
              bed: readSnow(snowpack(), previous.bed ?? [], false),
              bus: { ...newBus(), ...previous.bus, model: modelOf(previous.bus.model) },
            }
            if (legacy) {
              data.g.relays = previous.grid
              data.g.grid = [true, true]
            }
            for (const player of Object.values(data.g.players) as Player[]) {
              data.g.players[player.id] = { ...newPlayer(player.id, player.name, 0), ...player }
            }
            r = Object.assign(room(true, c), data) as Room
            if (typeof data.careerFile === 'string' && /^[0-9a-f]{32}$/.test(data.careerFile)) {
              r.career = loadCareer(data.careerFile)
              // The career on disk may be newer than the shift that was saved.
              if (!r.careerFile) r.careerFile = data.careerFile
            } else r.career = { ...newCareer(), ...data.g.career }
            r.g.career = r.career
          } catch {
            return error('missing')
          }
        }
        if (!r) return error('missing')
        if (m.type === 'resume') {
          const match = Object.keys(r.tokens).find((k) => r!.tokens[k] === m.token)
          if (!match || !r.g.players[match]) return error('missing')
          uid = match
          const old = r.clients.get(uid)
          if (old && old !== ws) old.close(4001)
        } else if (r.solo || r.g.phase !== 'lobby' || Object.keys(r.g.players).length >= 4)
          return error('locked')
      }
      if (!uid) {
        uid = id()
        const used = Object.values(r.g.players).map((player) => player.look)
        const slot = [0, 1, 2, 3].find((i) => !used.includes(i))!
        r.g.players[uid] = newPlayer(uid, name, slot)
        r.tokens[uid] = randomBytes(24).toString('hex')
      }
      if (!r.clients.size) r.host = uid
      delete r.left[uid]
      delete r.last[uid]
      r.clients.set(uid, ws)
      r.inbox[uid] = new Inbox()
      r.g.players[uid].online = true
      r.input[uid] = { ...idle(), yaw: r.g.players[uid].yaw }
      if (m.delta === true) deltaClients.set(ws, { baseline: null })
      if (r.solo && r.g.phase === 'lobby') reset(r)
      send(ws, {
        welcome: true,
        id: uid,
        code: r.code,
        token: r.tokens[uid],
        solo: r.solo,
        ...(deltaClients.has(ws) ? { delta: true } : {}),
      })
      return
    }
    if (!r || r.clients.get(uid) !== ws) return
    const g = r.g,
      p = g.players[uid]
    if (!p) return
    const host = r.host === uid
    switch (m.type) {
      case 'ready':
        if (g.phase === 'lobby') p.ready = !p.ready
        break
      case 'start':
        if (host && g.phase === 'lobby' && Object.values(g.players).every((q) => q.online && q.ready))
          reset(r)
        break
      case 'restart':
        if (host && g.phase !== 'lobby') reset(r)
        break
      case 'buy':
        if (typeof m.item === 'string' && buy(r.career, g, m.item)) saveCareer(r)
        break
      case 'kick': {
        if (typeof m.id !== 'string') break
        const q = g.players[m.id]
        if (host && q && q.id !== uid && g.phase === 'lobby' && Object.hasOwn(g.players, q.id)) {
          r.clients.get(q.id)?.close(4002)
          r.clients.delete(q.id)
          delete g.players[q.id]
          delete r.tokens[q.id]
        }
        break
      }
      case 'input':
        if ([m.forward, m.right, m.yaw].every(Number.isFinite)) {
          const input = {
            forward: clamp(m.forward, -1, 1),
            right: clamp(m.right, -1, 1),
            yaw: clamp(m.yaw, -100, 100),
            sprint: !!m.sprint,
            brake: !!m.brake,
            reverse: !!m.reverse,
            retarder: !!m.retarder,
          }
          // Validate sequence before updating held throttle as well as walking.
          if (g.phase === 'play' && r.inbox[uid]?.push(m.seq, input)) {
            r.input[uid] = input
            r.last[uid] = now
          }
        }
        break
      case 'act':
        if (
          typeof m.key === 'string' &&
          ++actions <= 25 &&
          Number.isInteger(m.n) &&
          m.n >= 0 &&
          m.n <= 100
        ) {
          if (gridBasis(g, p, m.key) !== m.basis) break
          const wasInside = p.inside,
            wasDriver = g.bus.driver === uid,
            seat = p.seat
          action(g, p, m.key, m.n)
          if (wasInside !== p.inside || wasDriver !== (g.bus.driver === uid) || seat !== p.seat) {
            r.inbox[uid].clear()
            r.input[uid] = { ...idle(), yaw: p.yaw }
          }
        }
        break
      case 'chat':
        if (typeof m.text === 'string' && m.text.trim()) {
          g.messages.push({ name: p.name, text: m.text.trim().slice(0, 167) })
          g.messages = g.messages.slice(-12)
        }
        break
      case 'signal': {
        const peer = r.clients.get(m.to)
        if (peer && peer !== ws) send(peer, { from: uid, signal: m.signal })
        break
      }
    }
  })
  ws.on('close', () => {
    if (r && r.clients.get(uid) === ws) disconnect(r, r.g.players[uid])
  })
  ws.on('error', () => ws.terminate())
})
// The transport responds to pings even when a background tab throttles JS.
const alive = new WeakSet<WebSocket>()
sockets.on('connection', (ws) => {
  alive.add(ws)
  ws.on('pong', () => alive.add(ws))
})
setInterval(() => {
  for (const ws of sockets.clients) {
    if (!alive.has(ws)) ws.terminate()
    else if (ws.readyState === 1) {
      alive.delete(ws)
      ws.ping()
    }
  }
}, 12000).unref()
let frame = 0,
  previous = performance.now(),
  accumulator = 0
setInterval(() => {
  const now = performance.now()
  accumulator += Math.min(0.25, (now - previous) / 1000)
  previous = now
  while (accumulator >= 1 / 30) {
    frame++
    accumulator -= 1 / 30
    for (const [code, r] of rooms) {
      if (!r.clients.size) {
        if (Date.now() - r.empty > 3600000) rooms.delete(code)
        continue
      }
      // A brief outage preserves the crew member's loadout. If they do not
      // return, recover equipment and release their mail for the remaining crew.
      for (const [id, left] of Object.entries(r.left)) {
        if (r.g.time - left < 45) continue
        const p = r.g.players[id]
        if (p && !p.online) {
          r.g.store.push(...p.inv)
          p.inv = []
          p.satchel = -1
        }
        delete r.left[id]
      }
      const moves: Record<string, Input[]> = {}
      for (const id of r.clients.keys()) {
        moves[id] = r.inbox[id].take()
        if (Date.now() - (r.last[id] ?? 0) > 500) {
          r.input[id] = { ...idle(), brake: true, yaw: r.g.players[id].yaw }
          if (!moves[id].length) moves[id].push(r.input[id])
        }
      }
      step(r.g, r.input, 1 / 30, moves)
      if (r.g.phase !== 'play' && r.g.phase !== 'lobby' && !r.g.settled) {
        r.g.settled = true
        settle(r.career, r.g)
        saveCareer(r)
        save(r)
      }
      if (frame % 300 === 0) save(r)
    }
  }
  // Once per wake-up, so a late timer does not emit a stale snapshot just ahead of a fresh one.
  for (const r of rooms.values()) {
    if (!r.clients.size || frame - r.sent < (r.g.phase === 'play' ? 1 : 2)) continue
    r.sent = frame
    const ack = Object.fromEntries(Object.entries(r.inbox).map(([id, box]) => [id, box.ack]))
    // Send the modified cells once. For a slow socket track which cells
    // need refreshing, independent of how many frames it missed.
    const { bed, ...state } = r.g
    const base = { state, host: r.host, tickMs, ack }
    const snow = snowPacket(bed)
    let hasLegacy = false
    let hasDelta = false
    for (const ws of r.clients.values()) {
      if (deltaClients.has(ws)) hasDelta = true
      else hasLegacy = true
    }
    const msg = hasLegacy ? pack({ ...base, snow }) : undefined
    const qState = hasDelta ? (quantizeValue(state) as Record<string, unknown>) : undefined
    let full: string | undefined
    for (const ws of r.clients.values()) {
      const sync = syncedBed.get(ws)
      const dSync = deltaClients.get(ws)
      if (ws.readyState !== 1) continue
      if (ws.bufferedAmount >= 16000) {
        if (sync?.bed === bed) {
          for (const key of bed.dirty) sync.missed.add(key)
          if (sync.missed.size > BUS_PHYSICS_CONFIG.snow.maxCells) {
            syncedBed.delete(ws)
            if (dSync) dSync.baseline = null
          }
        }
        continue
      }
      if (sync?.bed !== bed || (dSync && !dSync.baseline)) {
        full ??= pack({ state: qState ?? state, host: r.host, tickMs, ack, snow: snowPacket(bed, true), freshSnow: true })
        ws.send(full)
        syncedBed.set(ws, { bed, missed: new Set() })
        if (dSync && qState) dSync.baseline = qState
      } else if (dSync && qState) {
        let cellPacket = snow
        if (sync.missed.size) {
          for (const key of bed.dirty) sync.missed.add(key)
          cellPacket = snowPacket(bed, false, sync.missed)
          sync.missed.clear()
        }
        const delta = diffSnapshot(dSync.baseline!, qState) ?? {}
        ws.send(pack({ delta, host: r.host, tickMs, ack, snow: cellPacket }))
        dSync.baseline = qState
      } else if (sync.missed.size) {
        for (const key of bed.dirty) sync.missed.add(key)
        ws.send(pack({ ...base, snow: snowPacket(bed, false, sync.missed) }))
        sync.missed.clear()
      } else ws.send(msg!)
    }
    bed.dirty.clear()
  }
  tickMs = tickMs * 0.92 + (performance.now() - now) * 0.08
}, 10)
server.listen(port, host, () => console.log('The Last Trolleybus ready at http://' + host + ':' + port))
