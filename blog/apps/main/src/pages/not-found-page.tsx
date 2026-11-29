import { Lead, PageMain, PageTitle, TextLink } from "@blog/ui";
import { postListPath, topPath } from "../paths.ts";
import { SITE_NAME } from "./site.ts";

export function NotFoundPage() {
  return (
    <>
      <title>{`ページが見つかりません | ${SITE_NAME}`}</title>
      <PageMain>
        <PageTitle>ページが見つかりません</PageTitle>
        <Lead>記事が移動したか、URL が間違っている可能性があります。</Lead>
        <div>
          <TextLink href={postListPath}>すべての記事</TextLink>
          <TextLink href={topPath}>トップへ</TextLink>
        </div>
      </PageMain>
    </>
  );
}
