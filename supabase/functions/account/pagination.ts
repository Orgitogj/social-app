type PageResult = { data: Record<string, unknown>[] | null; error: unknown };

export async function collectPages(fetchPage: (cursor: string | null) => PromiseLike<PageResult>, cursorField: string) {
  const items: Record<string, unknown>[] = [];
  let cursor: string | null = null;
  while (true) {
    const { data, error } = await fetchPage(cursor);
    if (error || !data) throw new Error('Account export query failed');
    items.push(...data);
    if (data.length === 0) return items;
    const next = data.at(-1)?.[cursorField];
    if (typeof next !== 'string' || (cursor !== null && next <= cursor)) throw new Error('Account export cursor invalid');
    cursor = next;
  }
}
