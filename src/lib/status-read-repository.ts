/** Authorized operational reads only. Keep the existing three-second overview freshness bound. */
type Key = "overview" | "databases:dev" | "databases:prod" | "files:dev";
type Entry = { promise: Promise<unknown>; expires: number };
const entries = new Map<Key, Entry>();

export function invalidateStatusReads(...keys: Key[]): void {
  for (const key of keys) entries.delete(key);
}

export function readStatusSnapshot<T>(key: Key, load: () => Promise<T>, reusable: (value: T) => boolean): Promise<T> {
  const current = entries.get(key);
  if (current && current.expires > Date.now()) return current.promise as Promise<T>;
  const entry: Entry = { promise: Promise.resolve(), expires: Infinity };
  entries.set(key, entry);
  entry.promise = Promise.resolve().then(load).then(value => {
    if (entries.get(key) === entry) {
      if (reusable(value)) entry.expires = Date.now() + 3000;
      else entries.delete(key);
    }
    return value;
  }, error => {
    if (entries.get(key) === entry) entries.delete(key);
    throw error;
  });
  return entry.promise as Promise<T>;
}
