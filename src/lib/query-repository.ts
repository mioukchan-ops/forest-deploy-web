/** Browser GET repository. Coalesce screen/notification reads; never cache writes or authentication. */
type Entry = { promise: Promise<unknown>; controller: AbortController; expires: number };
type Options = { fresh?: boolean; signal?: AbortSignal };
const entries = new Map<string, Entry>();
const reusable = new Set(["/api/projects", "/api/batch", "/api/backups", "/api/deploy/status"]);
// Administrator verification (up to 10s) precedes the development SSH read (up to 15s).
const remoteStatusPaths = new Set(["/api/service-overview", "/api/databases", "/api/servers"]);

export class QueryError extends Error {
  readonly status: number;
  constructor(status: number) { super(status === 401 ? "다시 로그인해 주세요." : `조회 실패 (HTTP ${status})`); this.status = status; }
}

export function clearQueries(): void {
  for (const entry of entries.values()) entry.controller.abort();
  entries.clear();
}

/** A caller leaving a screen must not cancel the notification reader sharing its request. */
function observe<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  return new Promise((resolve, reject) => {
    const abort = () => reject(signal.reason);
    if (signal.aborted) { abort(); return; }
    signal.addEventListener("abort", abort, { once: true });
    promise.then(resolve, reject).finally(() => signal.removeEventListener("abort", abort));
  });
}

export function query<T>(url: string, { fresh = false, signal }: Options = {}): Promise<T> {
  if (signal?.aborted) return Promise.reject(signal.reason);
  if (!url.startsWith("/api/")) return Promise.reject(Error("INVALID_QUERY_PATH"));
  const current = entries.get(url);
  if (current && (current.expires === Infinity || (!fresh && current.expires > Date.now())))
    return observe(current.promise as Promise<T>, signal);
  const controller = new AbortController();
  const entry: Entry = { controller, expires: Infinity, promise: Promise.resolve() };
  entries.set(url, entry);
  entry.promise = (async () => {
    try {
      const response = await fetch(url, { cache: "no-store", signal: AbortSignal.any([controller.signal, AbortSignal.timeout(remoteStatusPaths.has(url.split("?")[0]) ? 30_000 : 10_000)]) });
      if (!response.ok) {
        if (response.status === 401 || response.status === 403) clearQueries();
        throw new QueryError(response.status);
      }
      const data: unknown = await response.json();
      // One-second reuse covers staggered screen/profile mounting; manual refresh bypasses it.
      entry.expires = reusable.has(url) ? Date.now() + 1_000 : 0;
      return data;
    } catch (error) {
      if (entries.get(url) === entry) entries.delete(url);
      throw error;
    } finally {
      if (entry.expires === 0 && entries.get(url) === entry) entries.delete(url);
    }
  })();
  return observe(entry.promise as Promise<T>, signal);
}
