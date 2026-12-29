import { loading, paint, ready } from './loading.ts'
import { publishTelemetry } from './telemetry.ts'
import type { Departure } from './menu.ts'
import { setQuality } from './preferences.ts'
import { modelOf } from '../shared/fleet.ts'
import type { WebGPURenderer } from 'three/webgpu'
import { Link, Voice } from './net.ts'
import { Sound } from './audio.ts'
import { useDistrict } from '../shared/baltGeo.ts'
import { UI, by } from './ui.ts'
import { districtMode, pref } from './text.ts'
import { clamp } from '../shared/route.ts'
import { context, driving, districtSpawn, fresh, newPlayer } from '../shared/game.ts'
import type { Input } from '../shared/vehicle.ts'

let surveyTask: Promise<void> | null = null
function readSurvey() {
  if (surveyTask) return surveyTask
  surveyTask = (async () => {
    const worker = new Worker(new URL('./surveyWorker.ts', import.meta.url), { type: 'module' })
    try {
      const { map, dem } = await new Promise<{
        map: Parameters<typeof useDistrict>[0]
        dem: Parameters<typeof useDistrict>[1]
      }>((resolve, reject) => {
        worker.onmessage = (event) => {
          if (event.data?.ok) resolve({ map: event.data.map, dem: event.data.dem })
          else reject(Error(event.data?.error || 'Survey worker failed'))
        }
        worker.onerror = (e) => reject(e.error || Error(e.message))
        worker.postMessage({ baseUrl: location.href })
      })
      useDistrict(map, dem)
    } finally {
      worker.terminate()
    }
  })()
  return surveyTask
}

export async function boot(renderer: WebGPURenderer, inspect: boolean, intent?: Departure) {
  if (inspect) {
    await (await import('./inspect.ts')).inspect(renderer)
    ready()
    return
  }
  const params = new URLSearchParams(location.search)
  if (params.has('ultra')) setQuality(3)
  const net = new Link(),
    audio = new Sound(),
    voice = new Voice(net)
  const ui = new UI(net, audio, voice)
  const inspecting = !intent
  if (inspecting) by('ui').style.display = 'none'
  else {
    audio.volume = pref.volume
    audio.begin()
  }
  // Reclaim the player's seat before heavy world construction so we know the
  // active route before fetching the Baltupiai survey or route-specific GLBs.
  if (intent && intent.type !== 'create') {
    loading(14, 'Contacting dispatch', () => ui.cmd('quit'))
    await ui.connect(intent)
  }
  const fleetModel = net.current?.bus.model ?? pref.model
  const district = inspecting
    ? params.has('balt')
      ? true
      : params.has('world')
        ? false
        : districtMode()
    : (net.current?.bus.district ?? districtMode())
  if (district) {
    loading(12, 'Reading the street survey')
    await paint()
    await readSurvey()
  }
  loading(25, 'Loading streets and vehicles')
  await paint()
  const [{ makeScene }, { Playing }] = await Promise.all([import('./scene.ts'), import('./play.ts')])
  let assets = 0
  const v = await makeScene(renderer, fleetModel, district, () => {
    loading(25 + 13 * ++assets, 'Loading streets and vehicles')
  })
  const game = new Playing(v)
  v.size(pref.scale)
  loading(72, 'Preparing the route')
  await paint()
  game.reset()
  // Warm up street, cab and mirror pipelines behind the loading screen.
  if (intent) {
    const preview = fresh()
    const player = (preview.players.preview = newPlayer('preview', '', 0))
    preview.bus.model = fleetModel
    if (district) {
      districtSpawn(preview)
      districtSpawn(preview, player)
    }
    preview.phase = 'play'
    loading(84, 'Compiling shaders')
    await paint()
    await game.warmup(preview, player.id)
  }
  loading(91, 'Lighting the streets')
  await paint()
  if (intent?.type === 'create') {
    loading(95, 'Contacting dispatch', () => ui.cmd('quit'))
    await ui.connect(intent)
  }
  if (intent && net.current?.phase !== 'lobby') loading(98, 'Preparing departure')
  const held = new Set<string>(),
    down = (k: string) => +held.has(k)
  let input = 0,
    fps = 0,
    lastTime = 0,
    frames = 0,
    scale = pref.scale,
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
    BracketLeft: 'signalLeft',
    BracketRight: 'signalRight',
    Backslash: 'hazard',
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
    'signalLeft',
    'signalRight',
    'hazard',
  ])
  function press(k: string) {
    if (k === 'KeyE') ui.interact()
    const act = actions[k]
    if (act) {
      const g = net.current,
        p = g?.players[net.id]
      if (driverOnly.has(act) && g && p && !driving(g, p)) {
        if (p.inside || (act === 'doors' && ['closed', 'enter', 'open'].includes(context(g, p))))
          ui.notify('Only the driver can use vehicle controls')
      } else if (act === 'exit' && g && p && p.inside && !driving(g, p) && !g.bus.doors) {
        ui.notify('Doors closed · driver must open [O]')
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
    if (ui.panel === 'puzzle' && /^Digit[1-4]$/.test(k)) {
      net.act('digit', Number(k.at(-1)))
      return
    }
    if (ui.panel) {
      if (
        (k === 'Escape' && !['lobby', 'won', 'lost', 'connecting'].includes(ui.panel)) ||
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
    const rawStick = axis(0)
    const steerStick = Math.sign(rawStick) * (0.45 * Math.abs(rawStick) + 0.55 * Math.abs(rawStick) ** 2.2)
    return {
      forward: clamp(down('KeyW') - down('KeyS') - axis(1), -1, 1),
      right: clamp(down('KeyD') - down('KeyA') + steerStick, -1, 1),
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
  await v.renderer.setAnimationLoop((now) => {
    // Lobby state is rendered by socket messages alone.
    const lobby = net.current?.phase === 'lobby'
    if (lobby && !by('ui').inert) return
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
    // Never draw the wrong vehicle while joining or reconnecting.
    v.bus.active.root.visible = !switching || !g || g.phase === 'lobby'
    if (g && g.phase !== 'lobby' && g.players[net.id]) {
      if (!wasPlaying || switching || by('ui').inert) {
        if (!entering) {
          entering = true
          if (!by('ui').inert) {
            loading(98, 'Preparing departure')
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
        frames = 0
        lastTime = now
      }
      publishTelemetry(model.bus)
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
        game.reset()
        wasPlaying = false
        wasDriver = false
      }
      if (inspecting) v.inspectionView(now / 1000)
    }
    frames++
    if (now - lastTime > 1200) {
      fps = Math.round((frames * 1000) / (now - lastTime))
      lastTime = now
      frames = 0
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
    }
    if (!document.body.dataset.ready && (inspecting || lobby || wasPlaying)) {
      ready()
      document.body.dataset.ready = 'true'
      lastTime = now
      frames = 0
    }
  })
}
