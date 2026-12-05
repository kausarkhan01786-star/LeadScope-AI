import { crx } from '@crxjs/vite-plugin'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    crx({
      manifest: {
        manifest_version: 3,
        name: 'LeadScope AI',
        version: '0.1.0',
        description: 'AI-Powered Client Intelligence',
        permissions: ['activeTab', 'scripting', 'storage'],
        action: {
          default_popup: 'src/popup/index.html',
          default_title: 'LeadScope AI',
        },
        options_page: 'src/dashboard/index.html',
        background: {
          service_worker: 'src/background/index.ts',
          type: 'module',
        },
      },
    }),
  ],
  build: {
    rollupOptions: {
      input: {
        content: fileURLToPath(new URL('./src/content/index.ts', import.meta.url)),
      },
      output: {
        entryFileNames: (chunk) =>
          chunk.name === 'content' ? 'content.js' : 'assets/[name]-[hash].js',
      },
    },
  },
})
