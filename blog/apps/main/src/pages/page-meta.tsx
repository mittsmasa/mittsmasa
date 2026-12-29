import { SITE_NAME, toAbsoluteUrl } from "./site.ts";

type Props = {
  title: string;
  description: string;
  path: string;
  image?: string;
  publishedOn?: string;
};

export function PageMeta({ title, description, path, image, publishedOn }: Props) {
  const url = toAbsoluteUrl(path);
  return (
    <>
      <title>{title === SITE_NAME ? SITE_NAME : `${title} | ${SITE_NAME}`}</title>
      <link rel="canonical" href={url} />
      <meta property="og:site_name" content={SITE_NAME} />
      <meta property="og:locale" content="ja_JP" />
      <meta property="og:type" content={publishedOn ? "article" : "website"} />
      <meta property="og:title" content={title} />
      <meta property="og:url" content={url} />
      <meta name="twitter:card" content={image ? "summary_large_image" : "summary"} />
      {description && <meta name="description" content={description} />}
      {description && <meta property="og:description" content={description} />}
      {image && <meta property="og:image" content={toAbsoluteUrl(image)} />}
      {publishedOn && <meta property="article:published_time" content={publishedOn} />}
    </>
  );
}
