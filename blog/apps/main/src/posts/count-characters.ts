const URL_IN_LINK_TEXT = /(<a [^>]*>)(?:https?:\/\/|www\.)[\x21-\x3b\x3d-\x7e]*/g;
const COMMENT_OR_TAG = /<!--[\s\S]*?-->|<[^>]*>/g;
const ENTITY = /&(?:#\d+|#x[\da-f]+|[a-z][a-z\d]*);/gi;

export function countCharacters(html: string): number {
  const text = html
    .replace(URL_IN_LINK_TEXT, "$1")
    .replace(COMMENT_OR_TAG, "")
    .replace(ENTITY, "*")
    .replace(/\s/g, "");
  return Array.from(new Intl.Segmenter("ja").segment(text)).length;
}
