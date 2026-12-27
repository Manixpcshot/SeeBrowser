import { defineConfig } from "vite";

// Vite is used for two things:
//   1. `npm run tauri dev`  → the chrome UI of the desktop app (Tauri webview)
//   2. `npm run dev`        → the same UI in a normal browser ("web demo":
//      tabs become iframes, storage becomes localStorage) so the design can be
//      reviewed and the app can be hosted as a live demo.
export default defineConfig({
  clearScreen: false,
  server: {
    host: "0.0.0.0",
    port: 5173,
    strictPort: true,
    allowedHosts: true,
    watch: { ignored: ["**/src-tauri/**"] },
  },
  preview: { host: "0.0.0.0", port: 4173 },
  envPrefix: ["VITE_", "TAURI_ENV_*"],
  build: {
    target: "es2021",
    minify: "esbuild",
    sourcemap: false,
    // Fonts are referenced from CSS; keep them as files (no inlining) so the
    // browser only downloads the unicode subsets it actually needs.
    assetsInlineLimit: 4096,
  },
});
