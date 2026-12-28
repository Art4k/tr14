import { loading, paint, ready } from './loading.ts'
import { publishTelemetry } from './telemetry.ts'
import { tyreHud } from './tyreHud.ts'
import { selectEdition, slot } from './edition.ts'
import { modelOf } from '../shared/fleet.ts'
import './style.css'
import { createRenderer } from './renderer.ts'
import { Link, Voice } from './net.ts'
import { Sound } from './audio.ts'
import { useDistrict } from '../shared/baltGeo.ts'
import { UI, by } from './ui.ts'
import { districtMode, pref, save, setQuality, tr } from './text.ts'
import { clamp } from '../shared/route.ts'
import { context, driving, districtSpawn, fresh, newPlayer } from '../shared/game.ts'
import type { Input } from '../shared/vehicle.ts'

async function readSurvey() {
  const [map, dem] = await Promise.all(
    ['map', 'height'].map(async (name) => {
      const r = await fetch('/baltupiai/' + name + '.json')
      if (!r.ok) throw Error('Baltupiai ' + name + ' ' + r.status)
      return r.json()
    }),
  )
  useDistrict(map, dem)
}

async function boot() {
  if (location.search.includes('inspect')) {
    await (await import('./inspect.ts')).inspect()
    ready()
    return
  }
  const params = new URLSearchParams(location.search)
  if (params.has('ultra')) setQuality(3)
  if (params.get('style') === 'print' && !(params.has('day') && params.has('balt'))) selectEdition(true)
  const net = new Link(),
    audio = new Sound(),
    voice = new Voice(net)
  const ui = new UI(net, audio, voice)
  const tyreDisplay = tyreHud()
  if (/[?&](world|balt)=/.test(location.search)) by('ui').style.display = 'none'
  loading(12, 'Preparing the city', 'Ruošiamas miestas')
  await paint()
  const inspecting = params.has('world') || params.has('balt')
  // An interrupted crew member has 45 seconds to reclaim their seat. Bring
  // up the networked menu before importing the procedural world. Keep the
  // surveyed road data ready for district snapshots while art loads.
  let returning =
    !inspecting && !!sessionStorage[slot('crewActive')] && !!sessionStorage[slot('rejoin')]
  const [renderer] = await Promise.all([createRenderer(), readSurvey()])
  if (returning) {
    by('ui').classList.add('returning')
    ready()
    document.body.dataset.ready = 'true'
  } else loading(25, 'Loading streets and vehicles', 'Įkeliamos gatvės ir transportas')
  await paint()
  const [{ makeScene }, { Playing }] = await Promise.all([import('./scene.ts'), import('./play.ts')])
  let assets = 0
  const v = await makeScene(renderer, () => {
    if (!returning)
      loading(25 + 13 * ++assets, 'Loading streets and vehicles', 'Įkeliamos gatvės ir transportas')
  })
  const game = new Playing(v)
  v.size(pref.scale)
  if (!returning) loading(72, 'Preparing the route', 'Ruošiamas maršrutas')
  await paint()
  game.reset()
  // Warm the actual starting camera before enabling a new shift. The
  // local preview never connects to a server.
  if (!inspecting && !returning) {
    const preview = fresh()
    const player = (preview.players.preview = newPlayer('preview', '', 0))
    preview.bus.model = modelOf(pref.model)
    if (districtMode()) {
      districtSpawn(preview)
      districtSpawn(preview, player)
    }
    preview.phase = 'play'
    game.render(preview, player.id)
    game.reset()
    by('markers').replaceChildren()
  }
  if (!returning) {
    loading(91, 'Lighting the streets', 'Įjungiamas gatvių apšvietimas')
    await paint()
    // Present the first frame behind the loading artwork before enabling input.
    v.menu(performance.now() / 1000)
    await paint()
  }
  const held = new Set<string>(),
    down = (k: string) => +held.has(k)
  let input = 0,
    last = 0,
    fps = 0,
    lastTime = 0,
    frames = 0,
    scale = pref.scale,
    frameTime = 0,
    wasPlaying = false,
    hudTime = 0
  let needsResize = false
  const resize = () => {
    scale = pref.scale
    needsResize = true
  }
  ui.onDisplay = resize
  window.onresize = resize
  const focused = () => !by('ui').inert && !net.retry && !ui.panel && net.current?.phase === 'play'
  const actions: Record<string, string> = {
    KeyP: 'power',
    KeyL: 'lights',
    KeyY: 'beam',
    KeyO: 'doors',
    KeyH: 'heat',
    KeyK: 'wipers',
    KeyC: 'horn',
    KeyN: 'cabin',
    KeyJ: 'glass',
    KeyF: 'lamp',
    KeyQ: 'exit',
    KeyG: 'ping',
  }
  const driverOnly = new Set([
    'power',
    'lights',
    'beam',
    'doors',
    'heat',
    'wipers',
    'horn',
    'cabin',
    'glass',
  ])
  function press(k: string) {
    if (k === 'KeyE') ui.interact()
    const act = actions[k]
    if (act) {
      const g = net.current,
        p = g?.players[net.id]
      if (driverOnly.has(act) && g && p && !driving(g, p)) {
        if (p.inside || (act === 'doors' && ['closed', 'enter', 'open'].includes(context(g, p))))
          ui.notify(tr('Only the driver can use vehicle controls', 'Mygtukus valdo tik vairuotojas'))
      } else if (act === 'exit' && g && p && p.inside && !driving(g, p) && !g.bus.doors) {
        ui.notify(
          tr('Doors closed · driver must open [O]', 'Durys uždarytos · vairuotojas turi atverti [O]'),
        )
      } else {
        net.act(act)
      }
    }
    if (k === 'KeyV' && net.current?.players[net.id].inside) game.external = !game.external
    if (k === 'KeyI' || k === 'Tab') ui.show('inventory')
    if (k === 'KeyZ') ui.show('wallet')
    if (k === 'KeyX') ui.cmd('punch')
    if (k === 'KeyM') ui.show('map')
    if (k === 'KeyT' || k === 'Enter') ui.show('chat')
    if (k === 'KeyB') void voice.toggle()
    if (k === 'Escape') ui.show('pause')
  }
  window.addEventListener('keydown', (e) => {
    if (by('ui').inert) return
    const k = e.code
    if (k === 'F3') {
      e.preventDefault()
      pref.perf = !pref.perf
      if (!pref.perf) by('stats').textContent = ''
      save()
      return
    }
    if (
      k === 'Tab' &&
      net.current?.phase === 'play' &&
      (!ui.panel || ['inventory', 'store', 'map'].includes(ui.panel))
    )
      e.preventDefault()
    if (e.repeat) return
    if (ui.panel === 'inventory' || ui.panel === 'store') {
      if (ui.packKey(k)) {
        e.preventDefault()
        return
      }
    }
    if (ui.panel === 'wallet' && ui.walletKey(k)) {
      e.preventDefault()
      return
    }
    if ((ui.panel === 'inventory' || ui.panel === 'store') && k === 'KeyZ') {
      ui.show('wallet')
      return
    }
    if (ui.panel === 'map' && k === 'Tab') {
      ui.show('inventory')
      return
    }
    if (ui.panel === 'chat') {
      if (k === 'Enter') {
        net.send({ type: 'chat', text: (by('chat') as HTMLInputElement).value })
        ui.show('')
      }
      if (k === 'Escape') ui.show('')
      return
    }
    if (ui.panel === 'home' && ['ArrowUp', 'ArrowDown', 'Enter'].includes(k)) {
      e.preventDefault()
      const opts = Array.from(document.querySelectorAll<HTMLButtonElement>('.mainNav button:enabled'))
      const i = opts.findIndex((o) => o.classList.contains('active'))
      if (k === 'Enter') opts[Math.max(i, 0)].click()
      else {
        opts[i]?.classList.remove('active')
        opts[(i + (k === 'ArrowDown' ? 1 : -1) + opts.length) % opts.length].classList.add('active')
      }
      return
    }
    if (ui.panel === 'puzzle' && /^Digit[1-4]$/.test(k)) {
      net.act('digit', Number(k.at(-1)))
      return
    }
    if (['create', 'join'].includes(ui.panel) && k === 'Enter') {
      ui.cmd('connect')
      return
    }
    if (ui.panel) {
      if (
        (k === 'Escape' && !['home', 'lobby', 'won', 'lost', 'connecting'].includes(ui.panel)) ||
        (ui.panel === 'inventory' && k === 'KeyI') ||
        (ui.panel === 'map' && k === 'KeyM')
      ) {
        e.preventDefault()
        ui.cmd('back')
      }
      return
    }
    if (!focused()) return
    if (!audio.c || audio.c.state !== 'running') audio.begin()
    held.add(k)
    e.preventDefault()
    press(k)
  })
  window.onkeyup = (e) => held.delete(e.code)
  window.onblur = () => held.clear()
  let drag = false
  by('ui').addEventListener('mousedown', (e) => {
    if (!focused() || e.button !== 0) return
    if (!audio.c || audio.c.state !== 'running') audio.begin()
    if (game.look) {
      if (game.look === 'punch') ui.show('wallet')
      else net.act(game.look)
      return
    }
    drag = true
    if (!document.pointerLockElement)
      by('ui')
        .requestPointerLock?.()
        ?.catch(() => {})
  })
  window.onmouseup = () => {
    drag = false
  }
  document.onmousemove = (e) => {
    if (!focused() || (!document.pointerLockElement && !drag)) return
    game.yaw -= e.movementX * pref.sensitivity
    game.pitch = clamp(game.pitch - e.movementY * pref.sensitivity, -1.47, 1.44)
  }
  document.addEventListener('pointerlockchange', () => {
    if (!document.pointerLockElement && focused()) {
      held.clear()
      ui.show('pause')
    }
  })
  let pads: boolean[] = []
  const read = (): Input => {
    const pad = focused() ? navigator.getGamepads?.()[0] : null
    const axis = (i: number) => (Math.abs(pad?.axes[i] || 0) > 0.16 ? pad!.axes[i] : 0)
    return {
      forward: clamp(down('KeyW') - down('KeyS') - axis(1), -1, 1),
      right: clamp(down('KeyD') - down('KeyA') + axis(0), -1, 1),
      sprint: !!down('ShiftLeft'),
      brake: !!down('Space') || !!ui.panel,
      reverse: !!down('KeyR'),
      retarder: !!down('KeyU') || !!pad?.buttons[4]?.pressed,
      yaw: game.yaw,
    }
  }
  // Called every frame, and by a timer so a slow or hidden page keeps reporting.
  const pump = () => {
    if (net.current?.phase === 'play' && game.lastMode) net.pump(performance.now(), read)
  }
  setInterval(() => {
    if (!net.current) return
    if (performance.now() - input > 500) {
      input = performance.now()
      net.send({ type: 'echo', t: input })
    }
    const pad = navigator.getGamepads?.()[0]
    const axis = (i: number) => (Math.abs(pad?.axes[i] || 0) > 0.16 ? pad!.axes[i] : 0)
    if (!focused()) held.clear()
    else {
      game.yaw += (down('ArrowLeft') - down('ArrowRight') - axis(2)) * 0.069
      game.pitch = clamp(
        game.pitch + (down('ArrowUp') - down('ArrowDown') - axis(3)) * 0.055,
        -1.47,
        1.47,
      )
      if (Math.abs(game.yaw) > Math.PI * 2) game.yaw %= Math.PI * 2
      if (pad)
        pads = pad.buttons.map((b, i) => {
          if (b.pressed && !pads[i]) press(['KeyE', 'KeyQ', 'KeyO', 'KeyV'][i])
          return b.pressed
        })
    }
    pump()
  }, 1000 / 30)
  let wasDriver = false,
    pendingScale: number | null = null,
    lastResizeAt = 0
  let entering = false
  let lobbyPreview = false
  await v.renderer.setAnimationLoop((now) => {
    // Keep a still backdrop behind the lobby. Its roster and ready state
    // update from socket messages, even while another client warms its GPU.
    const lobby = net.current?.phase === 'lobby'
    if (lobby && lobbyPreview && !needsResize && v.bus.active.model === net.current?.bus.model) return
    lobbyPreview = lobby && v.bus.active.model === net.current?.bus.model
    if (returning && (net.current || !['home', 'connecting'].includes(ui.panel) || needsResize)) {
      returning = false
      by('ui').classList.remove('returning')
    }
    const dt = now - last
    last = now
    frameTime += 0.08 * (dt - frameTime)
    // Apply any display or adaptive resolution change BEFORE rendering so the canvas is NEVER wiped black after drawing!
    if (needsResize || pendingScale !== null) {
      if (pendingScale !== null) {
        scale = pendingScale
        pendingScale = null
      }
      needsResize = false
      v.size(scale)
    }
    const g = net.current
    const selected = g?.bus.model ?? modelOf(pref.model)
    v.bus.select(selected)
    const switching = v.bus.active.model !== selected
    document.body.classList.toggle('loading-vehicle', switching)
    // Keep the menu preview up while loading, but never render a different
    // vehicle in the room during a join or reconnect.
    v.bus.active.root.visible = !switching || !g || g.phase === 'lobby'
    if (g && g.phase !== 'lobby' && g.players[net.id]) {
      if (!wasPlaying || switching || by('ui').inert) {
        if (!entering) {
          entering = true
          if (!by('ui').inert) {
            loading(85, 'Preparing departure', 'Ruošiamasi išvykti')
            return
          }
        }
        if (switching) return
      }
      pump()
      const model = net.sample(performance.now()),
        p = model.players[net.id]
      game.render(model, net.id)
      if (entering) {
        entering = false
        ready()
        lastResizeAt = now
        frameTime = frames = 0
        lastTime = now
      }
      const frame = publishTelemetry(model.bus)
      tyreDisplay(pref.perf ? frame : undefined)
      wasPlaying = true
      const driver = driving(g, p)
      if (!wasDriver && driver) {
        if (g.bus.assist !== pref.assist) net.act('assist')
        for (const key of ['abs', 'tcs'] as const)
          if (g.bus[key] !== pref[key]) net.act(key, pref[key] ? 1 : 2)
      }
      wasDriver = driver
      audio.update(model, net.id, game.yaw + (p.inside ? model.bus.yaw : 0), pref.volume)
      if (now - hudTime > 84) {
        ui.hud(g, g.players[net.id], game.look)
        voice.update(g)
        hudTime = now
      }
    } else {
      if (entering || ui.panel === 'lobby') {
        entering = false
        ready()
      }
      if (wasPlaying) {
        tyreDisplay()
        game.reset()
        wasPlaying = false
        wasDriver = false
      }
      if (!returning) v.menu(now / 1000)
    }
    frames++
    if (now - lastTime > 1200) {
      fps = Math.round((frames * 1000) / (now - lastTime))
      lastTime = now
      frames = 0
      const info = v.renderer.info
      if (pref.dynamic && wasPlaying && now > 4200 && now - lastResizeAt > 3500) {
        // The interface stays at native resolution. On Low let the GPU
        // approach a similar pixel budget on 1080p and 720p monitors.
        const lean = pref.quality === 0 && g?.bus.district
        const target = lean ? 30 : pref.quality === 0 ? 52 : 34
        const floor = lean ? clamp(302 / innerHeight, 0.28, 0.46) : 0.5
        const drop = lean && fps < 19 ? 0.13 : 0.06
        const next = clamp(
          scale + (fps < target * 0.82 ? -drop : fps > target * 1.18 ? 0.03 : 0),
          Math.min(floor, pref.scale),
          pref.scale,
        )
        if (Math.abs(next - scale) > 0.025) {
          pendingScale = next
          lastResizeAt = now
        }
      }
      const stats = [
        document.body.dataset.renderer?.toUpperCase() +
          '   ' +
          fps +
          ' FPS   ' +
          frameTime.toFixed(1) +
          ' ms   ' +
          Math.round(scale * 100) +
          '%',
        info.render.drawCalls + ' draws   ' + info.render.triangles + ' tris',
        info.memory.textures + ' tex   ' + Object.keys(g?.players || {}).length + ' crew',
        net.latency + ' ms RTT   ' + net.delay + ' ms buffer   ' + net.tickMs.toFixed(2) + ' ms tick',
      ].join('\n')
      by('stats').textContent = pref.perf ? stats : ''
      document.body.dataset.fps = String(fps)
    }
    if (!document.body.dataset.ready) {
      ready()
      document.body.dataset.ready = 'true'
      lastTime = now
      frames = frameTime = 0
    }
  })
}
boot().catch((e) => {
  ready()
  console.error(e)
  by('ui').textContent =
    tr(
      'Could not load the graphics renderer or vehicle. ',
      'Nepavyko įkelti grafikos variklio arba modelio. ',
    ) + e.message
})
