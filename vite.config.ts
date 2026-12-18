import { defineConfig } from 'vite'

export default defineConfig({
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          slides: ['pptxgenjs'],
          validation: ['zod'],
          react: ['react', 'react-dom/client', 'react/jsx-runtime'],
        },
      },
    },
  },
})
