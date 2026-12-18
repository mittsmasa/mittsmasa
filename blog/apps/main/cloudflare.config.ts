import { bindings, defineConfig } from "cf/config";

export default defineConfig(({ mode }) => ({
  worker: {
    name: "mittsmasa-blog",
    compatibilityDate: "2026-11-23",
    entrypoint: "./worker/index.ts",
    assets: {
      htmlHandling: "auto-trailing-slash",
      notFoundHandling: mode === "development" ? "single-page-application" : "none",
      runWorkerFirst: ["/images/*", "/api/*"],
    },
    env: {
      DB: bindings.d1({
        name: "mittsmasa-blog",
        id: "2dd6414c-6f52-43ee-85f9-65d678913705",
      }),
      IMAGES: bindings.r2({
        name: "mittsmasa-blog-images",
      }),
      EVENTS_RATE_LIMITER: bindings.rateLimit({
        namespace: "1001",
        simple: {
          limit: 60,
          period: 60,
        },
      }),
      ASSETS: bindings.assets(),
    },
  },
}));
