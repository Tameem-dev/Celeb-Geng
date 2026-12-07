import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// In development the frontend runs on :5173 and proxies API + uploads to the backend on :4000.
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      "/api": "http://localhost:4000",
      "/uploads": "http://localhost:4000",
    },
  },
});
