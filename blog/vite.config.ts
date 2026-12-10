import { defineConfig } from "vite-plus";

const ANALYTICS = "@blog/analytics";

const analyticsEntryMessage =
  "@blog/analytics は apps/main/src/analytics.ts（client）と apps/main/worker/（server）からだけ読む";

type RestrictedImports = [
  "error",
  {
    paths?: { name: string; message: string }[];
    patterns?: { regex: string; message: string }[];
  },
];

function onlyAnalyticsEntry(entry: "client" | "server"): RestrictedImports {
  const other = entry === "client" ? "server" : "client";
  return [
    "error",
    {
      paths: [
        { name: ANALYTICS, message: analyticsEntryMessage },
        { name: `${ANALYTICS}/${other}`, message: analyticsEntryMessage },
      ],
    },
  ];
}

const noAnalyticsImports: RestrictedImports = [
  "error",
  { patterns: [{ regex: "^@blog/analytics(/|$)", message: analyticsEntryMessage }] },
];

export default defineConfig({
  staged: {
    "*": "vp check --fix",
  },
  test: {
    projects: ["apps/*", "packages/*", "lint-plugins"],
  },
  lint: {
    plugins: ["eslint", "typescript", "unicorn", "oxc"],
    jsPlugins: ["./lint-plugins/no-comments.ts", "./lint-plugins/panda.ts"],
    options: {
      typeAware: true,
      typeCheck: true,
    },
    rules: {
      "unicorn/filename-case": ["error", { case: "kebabCase" }],
      "blog/no-comments": "error",
      "panda/no-escape-hatch": "error",
    },
    overrides: [
      {
        files: ["apps/**", "packages/ui/**"],
        plugins: ["react"],
      },
      {
        files: ["**/*.test.{ts,tsx}"],
        plugins: ["vitest"],
      },
      {
        files: ["apps/main/**"],
        rules: { "eslint/no-restricted-imports": noAnalyticsImports },
      },
      {
        files: ["apps/main/src/analytics.ts"],
        rules: { "eslint/no-restricted-imports": onlyAnalyticsEntry("client") },
      },
      {
        files: ["apps/main/worker/**"],
        rules: { "eslint/no-restricted-imports": onlyAnalyticsEntry("server") },
      },
    ],
  },
});
