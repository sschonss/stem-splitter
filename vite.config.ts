import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  base: "/stem-splitter/",
  plugins: [react()],
  define: {
    "import.meta.env.VITE_LOCAL_MODELS": JSON.stringify(process.env.VITE_LOCAL_MODELS ?? ""),
  },
  optimizeDeps: { exclude: ["onnxruntime-web"] },
  build: {
    rollupOptions: {
      output: {
        assetFileNames: (info) => {
          const name = info.names?.[0] ?? "";
          if (name.endsWith(".wasm") || name.endsWith(".mjs")) return "assets/[name][extname]";
          return "assets/[name]-[hash][extname]";
        },
      },
    },
  },
  server: {
    headers: {
      "Cross-Origin-Opener-Policy": "same-origin",
      "Cross-Origin-Embedder-Policy": "require-corp",
    },
  },
  preview: {
    headers: {
      "Cross-Origin-Opener-Policy": "same-origin",
      "Cross-Origin-Embedder-Policy": "require-corp",
    },
  },
});