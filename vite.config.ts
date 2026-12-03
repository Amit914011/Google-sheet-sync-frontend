
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, loadEnv } from 'vite'
import path from 'path'

export default defineConfig(({ mode, command }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  const devBackendUrl = env.VITE_DEV_BACKEND_URL?.trim()
  const productionApiBaseUrl = env.VITE_API_BASE_URL?.trim()
  if (command === 'serve' && !devBackendUrl && !process.env.VITEST) {
    throw new Error('VITE_DEV_BACKEND_URL is required for the Vite development proxy')
  }
  if (command === 'build' && mode === 'production' && !productionApiBaseUrl) {
    throw new Error('VITE_API_BASE_URL is required for production builds')
  }

  return {
  plugins: [
    react(),
    tailwindcss(),
  ],
  ...(devBackendUrl ? {
    server: {
      proxy: {
        '/api': {
          target: devBackendUrl,
          changeOrigin: true,
        },
      },
    },
  } : {}),
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  }
})
