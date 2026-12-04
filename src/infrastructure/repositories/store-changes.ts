// Capture values before mutators can change objects in place.
export const captureRows = <T extends { id: string }>(rows: readonly T[]) =>
  new Map(rows.map(row => [row.id, JSON.stringify(row)]))

export function changedRows<T extends { id: string }>(before: ReadonlyMap<string, string>, after: readonly T[]) {
  const ids = new Set(after.map(row => row.id))
  return { changed: after.filter(row => before.get(row.id) !== JSON.stringify(row)),
    removed: [...before.keys()].filter(id => !ids.has(id)) }
}
