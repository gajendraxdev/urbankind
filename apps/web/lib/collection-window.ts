export type CollectionPage<T> = { items: T[]; total: number; nextCursor: number | null };

/** Refresh through the previous cursor boundary, retaining older loaded records when new ones arrive. */
export async function readCollectionWindow<T>(
  load: (cursor: number | null) => Promise<CollectionPage<T>>,
  boundary: number | null,
  keyOf: (item: T) => string | number,
  first?: CollectionPage<T>,
): Promise<CollectionPage<T>> {
  let page = first ?? (await load(null));
  const items = [...page.items];
  while (page.nextCursor !== null && (boundary === null || page.nextCursor > boundary)) {
    const cursor = page.nextCursor;
    page = await load(cursor);
    if (page.nextCursor !== null && page.nextCursor >= cursor)
      throw new Error("Could not refresh this list. Please try again.");
    items.push(...page.items);
  }
  const seen = new Set<string | number>();
  return {
    ...page,
    total: first?.total ?? page.total,
    items: items.filter((item) => {
      const key = keyOf(item);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }),
  };
}
