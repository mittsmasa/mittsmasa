import type { PostMetaSource } from "./post.ts";

export const draftMetaSources = import.meta.glob<PostMetaSource>(
  "../../../../content/drafts/*.md",
  { query: "?meta", import: "default", eager: true },
);

export const draftBodyLoaders = import.meta.glob<string>("../../../../content/drafts/*.md", {
  query: "?body",
  import: "default",
});
