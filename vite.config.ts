import { brotliCompressSync, constants } from 'node:zlib'
import { readFileSync, writeFileSync } from 'node:fs'
import { defineConfig } from 'vite'

export default defineConfig({
  // GLTFLoader and other addons import the bare specifier. Resolve it to
  // the same build as the node renderer in both dev and production.
  resolve: { alias: [{ find: /^three$/, replacement: 'three/webgpu' }] },
  plugins: [
    {
      name: 'district-compression',
      apply: 'build',
      writeBundle({ dir }) {
        for (const file of ['map', 'height']) {
          const path = dir + '/baltupiai/' + file + '.json'
          writeFileSync(
            path + '.br',
            brotliCompressSync(readFileSync(path), { params: { [constants.BROTLI_PARAM_QUALITY]: 6 } }),
          )
        }
      },
    },
  ],
  build: {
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
