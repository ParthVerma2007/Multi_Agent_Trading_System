import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const apiTarget = env.VITE_DEV_API_TARGET || 'http://127.0.0.1:8765'
  const proxiedRoutes = [
    '/skills',
    '/api',
    '/health',
    '/stream',
    '/auth',
    '/fyers',
    '/zerodha',
    '/groww',
    '/upstox',
    '/angelone',
  ]

  return {
    plugins: [react(), tailwindcss()],
    server: {
      port: 5173,
      proxy: Object.fromEntries(
        proxiedRoutes.map((route) => [route, { target: apiTarget, changeOrigin: true }]),
      ),
    },
  }
})
