import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Dev: Vite serves the app and proxies /api to the FastAPI backend on :8000.
// Prod: `vite build` → dist/, served by FastAPI (same-origin, so /api just works).
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: '127.0.0.1',   // bind IPv4 so http://127.0.0.1:5173 and localhost both connect
    port: 5173,
    proxy: {
      // PAWMED_API points dev at another backend (e.g. a test website on :8100).
      '/api': { target: process.env.PAWMED_API || 'http://127.0.0.1:8000', changeOrigin: true },
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    // Split vendor libraries into separate chunks to keep the main bundle under 500 kB.
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return
          if (/node_modules\/(react|react-dom|react-router|scheduler)\//.test(id)) return 'react'
          if (/node_modules\/(date-fns|date-fns-jalali)\//.test(id)) return 'date'
          if (/node_modules\/lucide-react\//.test(id)) return 'icons'
          return 'vendor'
        },
      },
    },
  },
})
