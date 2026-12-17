// The downloadable single-file build runs from disk (file://): no service worker there.
export function registerSW(_opts?: unknown): () => void {
  return () => {};
}
