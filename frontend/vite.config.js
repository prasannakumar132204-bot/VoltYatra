import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Local development API. Keep in sync with start-backend.bat (port 8001).
export default defineConfig({
  plugins: [react()],
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
    proxy: {
      "/api": {
        target: "http://127.0.0.1:8001",
        changeOrigin: true,
      },
    },
  },
});
