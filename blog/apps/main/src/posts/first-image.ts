import { marked } from "marked";

export function toFirstImage(body: string): string | undefined {
  let first: string | undefined;
  void marked.walkTokens(marked.lexer(body), (token) => {
    if (token.type === "image" && first === undefined) {
      first = token.href;
    }
  });
  return first;
}
