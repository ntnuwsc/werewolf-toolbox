import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

// 全部打包成一個 HTML 檔。原始碼的入口是 app.html，成品放在根目錄的 index.html（GitHub Pages 直接顯示）
export default defineConfig({
  root: '.',
  plugins: [react(), viteSingleFile()],
  build: { outDir: 'dist', rollupOptions: { input: 'app.html' } }
})
