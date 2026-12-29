import { Lead, PageMain, PageTitle, PostRow, Section, SiteFooter } from "@blog/ui";
import { postListPath, postPath } from "../paths.ts";
import { groupByYear } from "../posts/group-by-year.ts";
import type { PostMeta } from "../posts/index.ts";
import { PageMeta } from "./page-meta.tsx";
import { COPYRIGHT, SITE_NAME } from "./site.ts";

type Props = {
  posts: readonly PostMeta[];
};

export function PostListPage({ posts }: Props) {
  return (
    <>
      <PageMeta
        title="すべての記事"
        description={`${SITE_NAME}の記事の一覧です。`}
        path={postListPath}
      />
      <PageMain>
        <PageTitle>すべての記事</PageTitle>
        {posts.length === 0 && <Lead>まだ記事がありません</Lead>}
        {groupByYear(posts).map((group) => (
          <Section key={group.year} heading={group.year}>
            {group.posts.map((post) => (
              <PostRow
                key={post.slug}
                href={postPath(post.slug)}
                date={post.date}
                title={post.title}
                dateStyle="monthDay"
              />
            ))}
          </Section>
        ))}
      </PageMain>
      <SiteFooter>{COPYRIGHT}</SiteFooter>
    </>
  );
}
