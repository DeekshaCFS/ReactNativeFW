// Stable React keys for read-only lists that have no id of their own, so rows are not
// keyed by their array position. Objects get a per-object id; primitives are keyed by
// value plus an occurrence count (so repeated values still get unique keys).
const objectIds = new WeakMap<object, number>();
let nextObjectId = 1;

const baseKey = (item: unknown): string => {
  if (item !== null && typeof item === 'object') {
    let id = objectIds.get(item);
    if (id === undefined) {
      id = nextObjectId++;
      objectIds.set(item, id);
    }
    return `o${id}`;
  }
  return `${typeof item}:${String(item)}`;
};

export const withKeys = <T>(items: readonly T[] | null | undefined): Array<{ item: T; key: string }> => {
  const seen = new Map<string, number>();
  return (items ?? []).map(item => {
    const base = baseKey(item);
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return { item, key: `${base}#${count}` };
  });
};

// For EDITABLE lists whose rows contain text inputs. Rows are replaced with new objects on
// every edit (`{...row, field: value}`), so identity-based keys would change on each keystroke,
// remount the row and dismiss the keyboard. Position keys stay stable while typing; inputs are
// controlled, so removing a row does not leak state between rows.
export const withPositionKeys = <T>(items: readonly T[] | null | undefined): Array<{ item: T; key: string }> =>
  (items ?? []).map((item, position) => ({ item, key: `row-${position}` }));
