/** Return an address from outside only when it is a web page. Everything else is left out. */
export function safeHref(raw: string | null | undefined): string | null {
  const parsed = URL.canParse(raw?.trim() ?? "") ? new URL(raw!.trim()) : null;
  return parsed && ["http:", "https:"].includes(parsed.protocol) ? parsed.href : null;
}
