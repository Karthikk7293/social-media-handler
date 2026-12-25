/**
 * A small in-memory cache keyed by workspace, then by account, so one
 * workspace's entries can never be read or cleared through another's. It
 * holds at most `maxEntries` entries, dropping the least recently written.
 * Pure: safe for server code and node:test (the inbox service keeps one per
 * server instance).
 */
export class WorkspaceCache<T> {
  private readonly entries = new Map<string, { workspaceId: string; at: number; value: T }>();
  private readonly maxEntries: number;

  constructor(maxEntries: number) {
    this.maxEntries = Math.max(1, maxEntries);
  }

  private static key(workspaceId: string, key: string): string {
    // Workspace ids never contain a newline, so keys can't run into each other.
    return `${workspaceId}\n${key}`;
  }

  /** The value and when it was stored (ms), or undefined. */
  get(workspaceId: string, key: string): { at: number; value: T } | undefined {
    const entry = this.entries.get(WorkspaceCache.key(workspaceId, key));
    return entry && entry.workspaceId === workspaceId ? { at: entry.at, value: entry.value } : undefined;
  }

  set(workspaceId: string, key: string, value: T, at: number = Date.now()): void {
    const k = WorkspaceCache.key(workspaceId, key);
    this.entries.delete(k);
    this.entries.set(k, { workspaceId, at, value });
    while (this.entries.size > this.maxEntries) {
      const oldest = this.entries.keys().next().value;
      if (oldest === undefined) break;
      this.entries.delete(oldest);
    }
  }

  delete(workspaceId: string, key: string): void {
    this.entries.delete(WorkspaceCache.key(workspaceId, key));
  }

  /** Drops the workspace's entries, except those `keep` returns true for. Other workspaces are untouched. */
  clearWorkspace(workspaceId: string, keep?: (key: string, entry: { at: number; value: T }) => boolean): void {
    const prefix = WorkspaceCache.key(workspaceId, "");
    for (const [k, entry] of this.entries) {
      if (entry.workspaceId !== workspaceId) continue;
      if (keep?.(k.slice(prefix.length), { at: entry.at, value: entry.value })) continue;
      this.entries.delete(k);
    }
  }

  get size(): number {
    return this.entries.size;
  }
}
