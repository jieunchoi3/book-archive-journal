type Page<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>

/** The server sends at most 1000 rows at a time, so ask until there are no more. */
export async function everyRow<T>(page: (from: number, to: number) => Page<T>): Promise<T[]> {
  const size = 1000
  const out: T[] = []
  for (;;) {
    const { data, error } = await page(out.length, out.length + size - 1)
    if (error) throw error
    out.push(...(data ?? []))
    if ((data ?? []).length < size) return out
  }
}
