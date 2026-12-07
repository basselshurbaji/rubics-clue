import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // cubing.js spawns module workers (scrambles/search) that break when Vite pre-bundles it.
  optimizeDeps: { exclude: ['cubing'] },
  worker: { format: 'es' },
})
