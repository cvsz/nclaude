import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'
import fs from 'fs'

// Plugin to copy i18n locale files to public folder
function copyI18nLocales() {
  return {
    name: 'copy-i18n-locales',
    writeBundle() {
      const srcDir = path.resolve(__dirname, 'src/i18n/locales')
      const destDir = path.resolve(__dirname, 'dist/i18n/locales')
      
      if (!fs.existsSync(destDir)) {
        fs.mkdirSync(destDir, { recursive: true })
      }
      
      const files = fs.readdirSync(srcDir)
      for (const file of files) {
        if (file.endsWith('.json')) {
          fs.copyFileSync(
            path.join(srcDir, file),
            path.join(destDir, file)
          )
        }
      }
    },
  }
}

export default defineConfig({
  plugins: [react(), copyI18nLocales()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: true,
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom'],
          charts: ['recharts'],
          icons: ['lucide-react'],
        },
      },
    },
  },
  server: {
    port: 3000,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8080',
        changeOrigin: true,
      },
      '/ws': {
        target: 'ws://127.0.0.1:8080',
        ws: true,
      },
    },
  },
})