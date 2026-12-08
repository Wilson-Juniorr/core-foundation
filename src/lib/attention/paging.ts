/** A API devolve no máximo 1000 linhas por consulta; quem precisa de todas lê em páginas. */
export const PAGE_SIZE = 1000;

export async function fetchAllPages<T>(
  loadPage: (from: number, to: number) => Promise<T[]>,
  pageSize = PAGE_SIZE,
  maxPages = 200,
): Promise<T[]> {
  const rows: T[] = [];
  for (let page = 0; page < maxPages; page += 1) {
    const batch = await loadPage(page * pageSize, page * pageSize + pageSize - 1);
    rows.push(...batch);
    if (batch.length < pageSize) break;
  }
  return rows;
}

export function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let index = 0; index < items.length; index += size)
    out.push(items.slice(index, index + size));
  return out;
}
