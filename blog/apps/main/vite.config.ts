import { cloudflare } from "@cloudflare/vite-plugin";
import pandacss from "@pandacss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite-plus";
import { imagesDevProxy } from "./build/images-dev-proxy.ts";
import { postsPlugin } from "./build/posts-plugin.ts";
import { prerenderPlugin } from "./build/prerender-plugin.ts";

const PRODUCTION_ORIGIN = "https://mittsmasa-blog.mitts-3be.workers.dev";

export default defineConfig({
  plugins: [
    imagesDevProxy(PRODUCTION_ORIGIN),
    pandacss({ transform: true, codegen: false }),
    react(),
    postsPlugin(),
    cloudflare(),
    prerenderPlugin(),
  ],
  build: {
    assetsInlineLimit: (filePath) => (/\.woff2?$/.test(filePath) ? false : undefined),
  },
});
