/** Read every API page using the same permissions and filters as the list view. */
export async function fetchAllPages<T>(
  fetchPage: (page: number) => Promise<{ data: T[]; meta: { totalPages: number } }>,
): Promise<T[]> {
  const rows: T[] = [];
  for (let page = 1; ; page++) {
    const result = await fetchPage(page);
    rows.push(...result.data);
    if (page >= result.meta.totalPages) return rows;
  }
}
