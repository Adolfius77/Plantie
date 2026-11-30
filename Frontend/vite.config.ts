import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

// IP del ESP32 para probar con `npm run dev`.
// En PowerShell  $env:ESP32="192.168.1.50"; npm run dev
const esp32 = process.env.ESP32 ?? '192.168.1.50'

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
  // Un solo index.html con todo adentro, listo para LittleFS (data_dir = Frontend/dist)
  plugins: [react(), viteSingleFile()],
  server: {
    proxy: { '/api': { target: `http://${esp32}`, changeOrigin: true } },
  },
})
