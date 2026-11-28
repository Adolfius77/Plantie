import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  devtools: {
    // Remove this `apply` property to enable devtools for build as well
    apply: 'serve',
  },
  css: {
    preprocessorOptions: {
      scss: {
        // Permite `@import 'sscss/sscss'` desde node_modules
        loadPaths: [fileURLToPath(new URL('./node_modules', import.meta.url))],
        // SSCSS 0.1.x usa @import y funciones globales de Sass (map-get, etc.)
        // Silenciamos solo los avisos de la dependencia para no ensuciar la salida.
        quietDeps: true,
        silenceDeprecations: ['import', 'global-builtin', 'slash-div'],
      },
    },
  },
  plugins: [react()],
})
