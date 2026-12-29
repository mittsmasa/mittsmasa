import { Article, ArticleFooter, PostPager, TextLink } from "@blog/ui";
import { type MouseEvent, use, useRef } from "react";
import { analytics } from "../analytics.ts";
import { postListPath, postPath } from "../paths.ts";
import { countCharacters } from "../posts/count-characters.ts";
import type { PostMeta } from "../posts/index.ts";
import { outboundLink } from "./outbound-link.ts";
import { PageMeta } from "./page-meta.tsx";
import { useReadToEnd } from "./use-read-to-end.ts";

type Props = {
  post: PostMeta;
  body: Promise<string>;
  newer?: PostMeta;
  older?: PostMeta;
};

function pagerLink(post: PostMeta | undefined) {
  return post && { href: postPath(post.slug), title: post.title };
}

function trackOutboundClick(event: MouseEvent<HTMLElement>): void {
  const { target } = event;
  if (!(target instanceof Element)) return;
  const anchor = target.closest("a");
  if (!anchor) return;
  const link = outboundLink(anchor.href, window.location.href);
  if (link) analytics.track("click", { outbound: true, ...link });
}

function trackReadToEnd(): void {
  analytics.track("scroll", { percent_scrolled: 100 });
}

export function PostPage({ post, body, newer, older }: Props) {
  const html = use(body);
  const articleEnd = useRef<HTMLDivElement>(null);
  useReadToEnd(articleEnd, post.slug, trackReadToEnd);
  return (
    <>
      <PageMeta
        title={post.title}
        description={post.excerpt}
        path={postPath(post.slug)}
        image={post.image}
        publishedOn={post.date}
      />
      <main onClick={trackOutboundClick}>
        <Article
          date={post.date}
          title={post.title}
          characterCount={countCharacters(html)}
          trustedHtml={html}
          backLink={<TextLink href={postListPath}>すべての記事へ</TextLink>}
        />
        <div ref={articleEnd} />
      </main>
      <ArticleFooter>
        <PostPager newer={pagerLink(newer)} older={pagerLink(older)} />
        <TextLink href={postListPath}>すべての記事へ</TextLink>
      </ArticleFooter>
    </>
  );
}
