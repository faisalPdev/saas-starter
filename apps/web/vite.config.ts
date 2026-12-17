import { fileURLToPath, URL } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// During development the API runs in `wrangler dev` (workerd) on :8787 and Vite
// proxies /api to it, so the browser sees a single origin, like production.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  // One .env at the repository root. Only VITE_* variables reach the browser bundle.
  envDir: fileURLToPath(new URL("../..", import.meta.url)),
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  server: {
    port: 5173,
    strictPort: true,
    proxy: { "/api": { target: "http://127.0.0.1:8787", changeOrigin: false } },
  },
  preview: { port: 4173, strictPort: true },
  build: {
    sourcemap: true,
    target: "es2023",
    rolldownOptions: {
      output: {
        // Long-lived vendor chunks: app deploys do not invalidate the browser cache for these.
        codeSplitting: {
          groups: [
            { name: "react", test: /node_modules[\\/](react|react-dom|scheduler|react-router)[\\/]/, priority: 3 },
            { name: "supabase-auth", test: /node_modules[\\/]@supabase[\\/]/, priority: 2 },
            { name: "vendor", test: /node_modules[\\/]/, priority: 1 },
          ],
        },
      },
    },
  },
});
