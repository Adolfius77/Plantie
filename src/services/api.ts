import {defineConfig} from 'vite'
import react from '@vitejs/plugin-react'

import {viteSingleFile} from 'vite-plugin-singlefile'

const esp32 = process.env.ESP32 ?? "192.168.1.50"

export default defineConfig({
  plugins: [react(), viteSingleFile()],
  server: { proxy: { '/api': { target: `http://${esp32}`, changeOrigin: true } } },
})