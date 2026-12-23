/** Read every page of a list. A list that is cut short is a wrong list, so the read fails instead. */

import { Problem } from "./client.ts";

/** 500 rows a page, so this reads 10 000 rows at most. */
export const MAX_PAGES = 20;

/** One page: its rows, the cursor of the next page, and the whole answer for what else it carries. */
export interface Page<Item, Whole> {
  items: Item[];
  next: string | null | undefined;
  whole: Whole;
}

/** Follow the cursor until the last page. The first answer is returned with all the rows. */
export async function allPages<Item, Whole>(
  fetchPage: (cursor: string | undefined) => Promise<Page<Item, Whole>>,
): Promise<{ items: Item[]; first: Whole }> {
  const seen = new Set<string>();
  const items: Item[] = [];
  let cursor: string | undefined;
  let first: Whole | undefined;
  for (let count = 0; count < MAX_PAGES; count += 1) {
    const page = await fetchPage(cursor);
    first ??= page.whole;
    items.push(...page.items);
    if (!page.next) {
      return { items, first };
    }
    if (seen.has(page.next)) {
      throw new Problem(0, "cursor_repeats", "A lista não acaba. Tenta outra vez mais tarde.");
    }
    seen.add(page.next);
    cursor = page.next;
  }
  throw new Problem(0, "too_many_pages", "A lista é maior do que a aplicação consegue mostrar.");
}
