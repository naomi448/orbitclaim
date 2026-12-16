import { defineConfig } from "vite";

// Relative base so the built app works from any static path
// (GitHub Pages project site, Cloudflare Pages, plain file server).
export default defineConfig({ base: "./" });
