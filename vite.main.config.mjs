import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    rollupOptions: {
      // This tells Vite: "Don't try to bundle these, Node will handle them at runtime"
      external: ['lancedb', '@lancedb/lancedb'], 
    },
  },
  resolve: {
    // This ensures Electron can find the native binaries
    browserField: false,
    mainFields: ['module', 'jsnext:main', 'jsnext'],
  },
});