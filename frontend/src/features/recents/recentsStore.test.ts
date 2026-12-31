import { describe, it, expect, vi } from 'vitest';
import { RecentsStore, RecentsBackendAdapter, InMemoryRecentsAdapter, DEFAULT_MAX_RECENT_FILES } from './recentsStore';
import { RecentFileItem } from './types';

function createPersistentMockAdapter(): RecentsBackendAdapter & { snapshot: () => RecentFileItem[] } {
  let backing: RecentFileItem[] = [];
  return {
    snapshot: () => [...backing],
    async getRecentFiles() {
      return [...backing];
    },
    async addRecentFile(filePath: string) {
      const filename = filePath.split('/').pop() || 'document.md';
      const entry: RecentFileItem = {
        filePath,
        filename,
        lastOpenedAt: new Date().toISOString(),
        exists: true,
      };
      backing = [entry, ...backing.filter((x) => x.filePath !== filePath)];
      return entry;
    },
    async removeRecentFile(filePath: string) {
      backing = backing.filter((x) => x.filePath !== filePath);
    },
    async clearRecentFiles() {
      backing = [];
    },
  };
}

describe('RecentsStore persistence (P3.1.7)', () => {
  it('persists recent files across store reloads using the configured adapter', async () => {
    const adapter = createPersistentMockAdapter();

    // First app session
    const store1 = new RecentsStore(adapter);
    await store1.load();
    await store1.addRecentFile('/data/user/0/com.lumark.app/files/docs/a/guide.md');
    await store1.addRecentFile('/data/user/0/com.lumark.app/files/docs/b/notes.md');

    // Simulated restart: brand new RecentsStore wired to same persistent backend
    const store2 = new RecentsStore(adapter);
    expect(store2.getRecentFiles()).toHaveLength(0);
    await store2.load();

    const loaded = store2.getRecentFiles();
    expect(loaded).toHaveLength(2);
    expect(loaded[0].filename).toBe('notes.md');
    expect(loaded[1].filename).toBe('guide.md');
  });

  it('filters out invalid entries without crashing and preserves valid/unavailable ones', async () => {
    const adapter: RecentsBackendAdapter = {
      async getRecentFiles() {
        return [
          { filePath: '', filename: 'empty.md', exists: false },
          { filePath: '   ', filename: 'spaces.md', exists: false },
          { filePath: '/docs/missing.md', filename: '', exists: false },
          { filePath: '/docs/valid.md', filename: 'valid.md', exists: true },
        ];
      },
      async addRecentFile(filePath) {
        return { filePath, filename: 'x.md', exists: true };
      },
      async removeRecentFile() {},
      async clearRecentFiles() {},
    };

    const store = new RecentsStore(adapter);
    await store.load();

    const items = store.getRecentFiles();
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({
      filePath: '/docs/missing.md',
      filename: 'missing.md',
      exists: false,
    });
    expect(items[1]).toMatchObject({
      filePath: '/docs/valid.md',
      filename: 'valid.md',
      exists: true,
    });
  });

  it('keeps working gracefully when adapter load fails', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const adapter: RecentsBackendAdapter = {
      async getRecentFiles() {
        throw new Error('storage read error');
      },
      async addRecentFile(filePath) {
        throw new Error('storage write error');
      },
      async removeRecentFile() {},
      async clearRecentFiles() {},
    };

    const store = new RecentsStore(adapter);
    const loaded = await store.load();
    expect(loaded).toEqual([]);
    expect(store.isReady()).toBe(true);
    warnSpy.mockRestore();
  });

  it('retains the newest 50 recent files by default and deduplicates entries (P3.2)', async () => {
    expect(DEFAULT_MAX_RECENT_FILES).toBe(50);
    const adapter = new InMemoryRecentsAdapter();
    const store = new RecentsStore(adapter);
    await store.load();

    for (let i = 0; i < 55; i += 1) {
      await store.addRecentFile(`/docs/file-${String(i).padStart(2, '0')}.md`);
    }

    const items = store.getRecentFiles();
    expect(items).toHaveLength(50);
    expect(items[0].filename).toBe('file-54.md');
    expect(items[49].filename).toBe('file-05.md');

    // Re-adding an existing entry moves it to front without duplicating
    await store.addRecentFile('/docs/file-10.md');
    const deduped = store.getRecentFiles();
    expect(deduped).toHaveLength(50);
    expect(deduped[0].filename).toBe('file-10.md');
    expect(deduped.filter((x) => x.filename === 'file-10.md')).toHaveLength(1);
  });
});
