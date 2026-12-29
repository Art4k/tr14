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

export function showGuide(issue: Issue) {
  const panel = document.getElementById('departure')!
  const guide = document.getElementById('gpu-guide')!
  const title = guide.querySelector('h1')!
  const list = guide.querySelector('ol')!
  const retry = guide.querySelector<HTMLButtonElement>('.retry')!
  const app = browser()
  const scheme = app === 'Chrome' || app === 'Edge' || app === 'Brave' ? app.toLowerCase() : ''

  function render() {
    title.querySelector('span')!.textContent = issue === 'lost' ? 'Restore' : 'Enable'
    guide.querySelector('p')!.textContent = {
      insecure: 'This connection is not secure. Your browser blocks WebGPU here.',
      unavailable: 'The game needs WebGPU. Your browser has it disabled or does not support it.',
      adapter: 'Your browser could not access a graphics processor for WebGPU.',
      device: 'Your browser found a graphics processor but could not start WebGPU.',
      lost: 'The game lost its connection to the graphics processor. Try again to reconnect.',
    }[issue]
    retry.querySelector('span')!.textContent = 'Try again'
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
          copy.textContent = 'Copy'
          copy.onclick = async () => {
            try {
              await navigator.clipboard.writeText(address)
              copy.textContent = 'Copied'
            } catch {
              window.getSelection()?.selectAllChildren(code)
              copy.textContent = 'Copy manually'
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
        'Use the HTTPS link',
        'Ask the host for the secure game link and open it directly in a new tab.',
      )
      step(
        'Hosting on this computer?',
        'If you started the game locally, open',
        'http://localhost' + (location.port ? ':' + location.port : ''),
      )
      step(
        'Joining over a network?',
        'Other devices need HTTPS, even on the same Wi-Fi. A plain HTTP address on your LAN will not work.',
      )
      return
    }

    const apple = app === 'Safari' || app === 'iOS'
    const mobile = app === 'Android' || app === 'iOS'
    if (issue === 'lost' || issue === 'device') {
      step(
        'Free up graphics memory',
        'Close other games and unused tabs. If retrying fails, restart your device and check for system updates.',
      )
    } else if (apple) {
      step(
        'Update Safari',
        'Use Software Update in system settings. Safari 26 or newer supports WebGPU on compatible devices.',
      )
    } else if (mobile) {
      step(
        'Update Android and Chrome',
        'Check for system updates in Settings and update Chrome in Google Play.',
      )
    } else {
      step(
        'Update your browser',
        'Install the latest browser and system updates. On a PC, update your graphics driver too.',
      )
    }

    if (mobile || apple) {
      step(
        'Open the game directly',
        apple
          ? 'Restart your device and open the game link in Safari, outside other apps.'
          : 'Restart your device and open the link in Chrome, outside other apps.',
      )
    } else if (app === 'Firefox') {
      step(
        'Check Firefox performance settings',
        'In Settings → General → Performance, clear “Use recommended performance settings”. Enable hardware acceleration if available, then restart Firefox.',
      )
    } else {
      step(
        'Turn on graphics acceleration',
        scheme
          ? 'Paste this address into a new ' +
              app +
              ' tab. Turn on “Use graphics acceleration when available” and relaunch.'
          : 'Search browser settings for “acceleration”. Enable it if available and restart the browser.',
        scheme && scheme + '://settings/system',
      )
    }
    step(
      'Still unavailable?',
      scheme
        ? 'Check WebGPU under Graphics Feature Status at ' +
            scheme +
            '://gpu. If it stays disabled, try another browser or computer.'
        : 'Try another WebGPU browser or computer. Some devices and managed browsers block GPU access.',
    )
  }

  panel.removeAttribute('role')
  panel.removeAttribute('aria-live')
  panel.querySelector('section')!.hidden = true
  panel.classList.add('setup')
  retry.onclick = () => location.reload()
  render()
  panel.hidden = false
  guide.hidden = false
  document.body.dataset.gpuIssue = issue
  title.focus({ preventScroll: true })
}
