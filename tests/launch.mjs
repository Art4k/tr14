import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
const brave = '/opt/brave-origin-bin/brave'
export const launch = () =>
  chromium.launch(
    existsSync(brave) && !process.env.SOFTWARE
      ? {
          executablePath: brave,
          args: [
            '--enable-gpu',
            '--use-angle=gl',
            '--ignore-gpu-blocklist',
            '--disable-extensions',
            '--disable-background-networking',
          ],
        }
      : { args: ['--enable-unsafe-swiftshader'] },
  )
