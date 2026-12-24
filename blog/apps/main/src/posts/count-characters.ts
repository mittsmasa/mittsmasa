const BARE_URL_LINK = /<a [^>]*>(?:https?:\/\/|www\.)[^<]*<\/a>/g;
const COMMENT_OR_TAG = /<!--[\s\S]*?-->|<[^>]*>/g;
const ENTITY = /&(?:#\d+|#x[\da-f]+|[a-z][a-z\d]*);/gi;

export function countCharacters(html: string): number {
  const text = html
    .replace(BARE_URL_LINK, "")
    .replace(COMMENT_OR_TAG, "")
    .replace(ENTITY, "*")
    .replace(/\s/g, "");
  return Array.from(new Intl.Segmenter("ja").segment(text)).length;
}
