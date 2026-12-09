export function withoutQuery(value: string): string | null {
  if (value === "") return null;
  try {
    const url = new URL(value);
    return `${url.origin}${url.pathname}`;
  } catch {
    return null;
  }
}
