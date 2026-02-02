/*
[INPUT]  ：Vite Plugin API
[OUTPUT] ：Build Configuration for Electron + React
[POS]    ：构建配置中心，定义开发服务器与打包规则
*/
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  base: "./",
  build: {
    outDir: "dist",
    emptyOutDir: true,
  },
  server: {
    port: 3000,
    strictPort: true,
  },
  resolve: {
    dedupe: ["react", "react-dom"],
  },
});
