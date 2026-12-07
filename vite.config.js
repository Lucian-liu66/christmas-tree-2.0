import { defineConfig } from 'vite'

// base './' 让构建产物在 GitHub Pages 项目站点
// (https://<user>.github.io/<repo>/) 下的相对路径资源也能正常加载。
export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: false,
    chunkSizeWarningLimit: 1200
  },
  server: {
    port: 5173,
    host: true
  },
  preview: {
    port: 4173,
    host: true
  }
})
