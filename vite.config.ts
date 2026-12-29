import { brotliCompressSync, constants } from 'node:zlib'
import { readFileSync, writeFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import { encodeSurvey } from './shared/baltBin.ts'

let devSurveyBin: Uint8Array | null = null
function buildSurveyBin(rootDir: string) {
  const map = JSON.parse(readFileSync(rootDir + '/baltupiai/map.json', 'utf8'))
  const dem = JSON.parse(readFileSync(rootDir + '/baltupiai/height.json', 'utf8'))
  return encodeSurvey(map, dem)
}

export default defineConfig({
  // GLTFLoader and other addons import the bare specifier. Resolve it to
  // the same build as the node renderer in both dev and production.
  resolve: { alias: [{ find: /^three$/, replacement: 'three/webgpu' }] },
  plugins: [
    {
      name: 'district-compression',
      configureServer(server) {
        server.middlewares.use('/baltupiai/survey.bin', (_req, res) => {
          devSurveyBin ??= buildSurveyBin('public')
          res.setHeader('Content-Type', 'application/octet-stream')
          res.end(devSurveyBin)
        })
      },
      writeBundle({ dir }) {
        for (const file of ['map', 'height']) {
          const path = dir + '/baltupiai/' + file + '.json'
          writeFileSync(
            path + '.br',
            brotliCompressSync(readFileSync(path), { params: { [constants.BROTLI_PARAM_QUALITY]: 6 } }),
          )
        }
        const packed = buildSurveyBin(dir!)
        const binPath = dir + '/baltupiai/survey.bin'
        writeFileSync(binPath, packed)
        writeFileSync(
          binPath + '.br',
          brotliCompressSync(packed, { params: { [constants.BROTLI_PARAM_QUALITY]: 6 } }),
        )
      },
    },
  ],
  build: {
    // three.webgpu.js is a single 566 kB upstream ESM bundle.
    chunkSizeWarningLimit: 600,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'three-core',
              test: /node_modules\/three\/build\/three\.core\.js/,
              priority: 30,
            },
            {
              name: 'three-render',
              test: /node_modules\/three\/build\/three\.(webgpu|tsl)\.js/,
              priority: 25,
            },
            {
              name: 'three-addons',
              test: /node_modules\/three\/examples\/jsm\//,
              priority: 20,
            },
          ],
        },
      },
    },
  },
})
