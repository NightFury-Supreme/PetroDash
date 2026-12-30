export interface FetchDedupEntry {
  promise: Promise<Response>;
}

declare global {
  interface Window {
    __fetchDedup?: Map<string, FetchDedupEntry>;
  }
}
