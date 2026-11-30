import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

// La página se compila a ../dist, que es lo que sirve Sistema_principal.py
export default defineConfig({
  plugins: [react(), viteSingleFile()],
  build: { outDir: '../dist', emptyOutDir: false },
  server: { proxy: { '/api': 'http://127.0.0.1:8000' } },
})
