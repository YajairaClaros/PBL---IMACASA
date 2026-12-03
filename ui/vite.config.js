import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// En desarrollo (npm run dev) las llamadas a la API se reenvían al contenedor en el puerto 8000
const API = process.env.API_LOCAL ?? "http://localhost:8000";
const proxy = Object.fromEntries(["/info", "/predict", "/feedback", "/samples", "/health"].map((r) => [r, API]));

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { port: 3000, host: true, proxy },
  preview: { port: 3000, host: true, proxy },
  build: { chunkSizeWarningLimit: 1200 },
});
