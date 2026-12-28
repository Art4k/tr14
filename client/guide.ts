import './guide.css'

type Issue = 'lost' | 'device' | 'insecure' | 'unavailable' | 'adapter'

// Only the wording depends on the browser. Startup always tests the actual API.
function browser() {
  const ua = navigator.userAgent
  if (/iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1))
    return 'iOS'
  if (/Android/.test(ua)) return 'Android'
  if (/Firefox\//.test(ua)) return 'Firefox'
  if (/Edg\//.test(ua)) return 'Edge'
  if (/OPR\//.test(ua)) return 'Opera'
  if ('brave' in navigator) return 'Brave'
  if (/Chrome\//.test(ua)) return 'Chrome'
  if (/Safari\//.test(ua)) return 'Safari'
  return ''
}

function prefersLithuanian() {
  if (history.state?.guideLanguage) return history.state.guideLanguage === 'lt'
  try {
    return JSON.parse(localStorage.settings || '{}').lt ?? navigator.language.startsWith('lt')
  } catch {
    return navigator.language.startsWith('lt')
  }
}

export function showGuide(issue: Issue) {
  const panel = document.getElementById('departure')!
  const guide = document.getElementById('gpu-guide')!
  const title = guide.querySelector('h1')!
  const list = guide.querySelector('ol')!
  const retry = guide.querySelector<HTMLButtonElement>('.retry')!
  const languages = guide.querySelectorAll<HTMLButtonElement>('nav button')
  const app = browser()
  const scheme = app === 'Chrome' || app === 'Edge' || app === 'Brave' ? app.toLowerCase() : ''

  function render(lt: boolean) {
    const tr = (en: string, local: string) => (lt ? local : en)
    document.documentElement.lang = tr('en', 'lt')
    guide.querySelector('nav')!.ariaLabel = tr('Language', 'Kalba')
    for (const button of languages)
      button.setAttribute('aria-pressed', String(button.lang === document.documentElement.lang))
    title.querySelector('span')!.textContent =
      issue === 'lost' ? tr('Restore', 'Atkurkite') : tr('Enable', 'Įjunkite')
    guide.querySelector('p')!.textContent = {
      insecure: tr(
        'This connection is not secure. Your browser blocks WebGPU here.',
        'Ryšys nesaugus. Šiuo adresu naršyklė blokuoja „WebGPU“.',
      ),
      unavailable: tr(
        'The game needs WebGPU. Your browser has it disabled or does not support it.',
        'Žaidimui reikia „WebGPU“. Naršyklėje ši funkcija išjungta arba nepalaikoma.',
      ),
      adapter: tr(
        'Your browser could not access a graphics processor for WebGPU.',
        'Naršyklei nepavyko gauti prieigos prie „WebGPU“ tinkamo grafikos procesoriaus.',
      ),
      device: tr(
        'Your browser found a graphics processor but could not start WebGPU.',
        'Naršyklė rado grafikos procesorių, bet nepavyko paleisti „WebGPU“.',
      ),
      lost: tr(
        'The game lost its connection to the graphics processor. Try again to reconnect.',
        'Žaidimas prarado ryšį su grafikos procesoriumi. Bandykite prisijungti iš naujo.',
      ),
    }[issue]
    retry.querySelector('span')!.textContent = tr('Try again', 'Bandyti dar kartą')
    list.replaceChildren()
    function step(heading: string, details: string, address?: string) {
      const item = document.createElement('li')
      const label = document.createElement('h2')
      label.textContent = heading
      item.append(label, details)
      if (address) {
        const code = document.createElement('code')
        code.textContent = address
        const row = document.createElement('div')
        row.append(code)
        if (navigator.clipboard?.writeText) {
          const copy = document.createElement('button')
          copy.type = 'button'
          copy.setAttribute('aria-live', 'polite')
          copy.textContent = tr('Copy', 'Kopijuoti')
          copy.onclick = async () => {
            try {
              await navigator.clipboard.writeText(address)
              copy.textContent = tr('Copied', 'Nukopijuota')
            } catch {
              window.getSelection()?.selectAllChildren(code)
              copy.textContent = tr('Copy manually', 'Kopijuokite patys')
            }
          }
          row.append(copy)
        }
        item.append(row)
      }
      list.append(item)
    }

    if (issue === 'insecure') {
      step(
        tr('Use the HTTPS link', 'Naudokite HTTPS nuorodą'),
        tr(
          'Ask the host for the secure game link and open it directly in a new tab.',
          'Paprašykite žaidimo šeimininko saugios nuorodos ir atverkite ją naujoje kortelėje.',
        ),
      )
      step(
        tr('Hosting on this computer?', 'Serveris šiame kompiuteryje?'),
        tr('If you started the game locally, open', 'Jei žaidimą paleidote vietoje, atverkite'),
        'http://localhost' + (location.port ? ':' + location.port : ''),
      )
      step(
        tr('Joining over a network?', 'Jungiatės per tinklą?'),
        tr(
          'Other devices need HTTPS, even on the same Wi-Fi. A plain HTTP address on your LAN will not work.',
          'Kitiems įrenginiams reikia HTTPS net tame pačiame belaidžiame tinkle. Vietinis HTTP adresas netiks.',
        ),
      )
      return
    }

    const apple = app === 'Safari' || app === 'iOS'
    const mobile = app === 'Android' || app === 'iOS'
    if (issue === 'lost' || issue === 'device') {
      step(
        tr('Free up graphics memory', 'Atlaisvinkite vaizdo atminties'),
        tr(
          'Close other games and unused tabs. If retrying fails, restart your device and check for system updates.',
          'Uždarykite kitus žaidimus ir nenaudojamas korteles. Jei tai nepadeda, paleiskite įrenginį iš naujo ir patikrinkite, ar yra sistemos naujinimų.',
        ),
      )
    } else if (apple) {
      step(
        tr('Update Safari', 'Atnaujinkite „Safari“'),
        tr(
          'Use Software Update in system settings. Safari 26 or newer supports WebGPU on compatible devices.',
          'Sistemos nuostatose atnaujinkite programinę įrangą. Tinkamuose įrenginiuose „WebGPU“ palaiko „Safari 26“ ir naujesnės versijos.',
        ),
      )
    } else if (mobile) {
      step(
        tr('Update Android and Chrome', 'Atnaujinkite „Android“ ir „Chrome“'),
        tr(
          'Check for system updates in Settings and update Chrome in Google Play.',
          'Nuostatose patikrinkite, ar yra sistemos naujinimų, ir atnaujinkite „Chrome“ per „Google Play“.',
        ),
      )
    } else {
      step(
        tr('Update your browser', 'Atnaujinkite naršyklę'),
        tr(
          'Install the latest browser and system updates. On a PC, update your graphics driver too.',
          'Įdiekite naršyklės ir sistemos naujinimus. Kompiuteryje atnaujinkite ir vaizdo plokštės tvarkyklę.',
        ),
      )
    }

    if (mobile || apple) {
      step(
        tr('Open the game directly', 'Atverkite žaidimą tiesiogiai'),
        apple
          ? tr(
              'Restart your device and open the game link in Safari, outside other apps.',
              'Paleiskite įrenginį iš naujo ir atverkite nuorodą pačioje „Safari“ naršyklėje.',
            )
          : tr(
              'Restart your device and open the link in Chrome, outside other apps.',
              'Paleiskite įrenginį iš naujo ir atverkite nuorodą pačioje „Chrome“ naršyklėje.',
            ),
      )
    } else if (app === 'Firefox') {
      step(
        tr('Check Firefox performance settings', 'Patikrinkite „Firefox“ našumo nuostatas'),
        tr(
          'In Settings → General → Performance, clear “Use recommended performance settings”. Enable hardware acceleration if available, then restart Firefox.',
          'Nuostatose pasirinkite „Bendrosios“ → „Našumas“. Išjunkite rekomenduojamas nuostatas, įjunkite aparatinį spartinimą, jei galima, ir paleiskite „Firefox“ iš naujo.',
        ),
      )
    } else {
      step(
        tr('Turn on graphics acceleration', 'Įjunkite aparatinį spartinimą'),
        scheme
          ? tr(
              'Paste this address into a new ' +
                app +
                ' tab. Turn on “Use graphics acceleration when available” and relaunch.',
              'Įklijuokite šį adresą naujoje „' +
                app +
                '“ kortelėje. Įjunkite aparatinį spartinimą ir paleiskite naršyklę iš naujo.',
            )
          : tr(
              'Search browser settings for “acceleration”. Enable it if available and restart the browser.',
              'Naršyklės nuostatose ieškokite „spartinimas“. Jei galima, jį įjunkite ir paleiskite naršyklę iš naujo.',
            ),
        scheme && scheme + '://settings/system',
      )
    }
    step(
      tr('Still unavailable?', 'Vis dar neveikia?'),
      scheme
        ? tr(
            'Check WebGPU under Graphics Feature Status at ' +
              scheme +
              '://gpu. If it stays disabled, try another browser or computer.',
            'Atverkite ' +
              scheme +
              '://gpu ir patikrinkite „WebGPU“ būseną. Jei funkcija išjungta, bandykite kitą naršyklę ar kompiuterį.',
          )
        : tr(
            'Try another WebGPU browser or computer. Some devices and managed browsers block GPU access.',
            'Bandykite kitą „WebGPU“ palaikančią naršyklę ar kompiuterį. Prieigą gali riboti įrenginys arba administratorius.',
          ),
    )
  }

  panel.removeAttribute('role')
  panel.removeAttribute('aria-live')
  panel.querySelector('section')!.hidden = true
  panel.classList.add('setup')
  for (const button of languages) {
    button.onclick = () => {
      history.replaceState({ ...history.state, guideLanguage: button.lang }, '')
      render(button.lang === 'lt')
    }
  }
  retry.onclick = () => location.reload()
  render(prefersLithuanian())
  guide.hidden = false
  document.body.dataset.gpuIssue = issue
  title.focus({ preventScroll: true })
}
