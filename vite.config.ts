import { defineConfig } from 'vite'

export default defineConfig({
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
              test: /node_modules\/three\/build\/three\.module\.js/,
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
