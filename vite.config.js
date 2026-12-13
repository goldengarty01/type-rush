import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  base: './', // relative asset paths, so it works under any GitHub Pages path
  plugins: [react()],
  server: {
    host: true, // reachable from other devices on the same Wi-Fi
    proxy: {
      '/socket.io': { target: 'http://localhost:3001', ws: true },
    },
  },
})
