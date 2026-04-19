import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const piHost = process.env.PI_HOST || 'http://raspberrypi.local:8001'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:8000',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
      '/pi': {
        target: piHost,
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/pi/, ''),
      },
    },
  },
})
