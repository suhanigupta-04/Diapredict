import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    // Code-split the charting library so the initial bundle stays small.
    rollupOptions: {
      output: {
        manualChunks: {
          charts: ["recharts"],
        },
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      // Keep API calls same-origin in development and avoid CORS friction.
      "/api": "http://127.0.0.1:8000",
    },
  },
});
