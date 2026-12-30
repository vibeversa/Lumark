import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const { mockCallByName, mockIsAndroid } = vi.hoisted(() => ({
  mockCallByName: vi.fn().mockResolvedValue(undefined),
  mockIsAndroid: vi.fn().mockReturnValue(false),
}));

vi.mock('@wailsio/runtime', () => ({
  Call: {
    ByName: mockCallByName,
  },
  System: {
    IsAndroid: mockIsAndroid,
  },
}));

import { WailsWatcherAdapter, isAndroidRuntime, syncTabWatches } from './tabWatcher';
import { TabStore } from './tabStore';

describe('WailsWatcherAdapter Android guard', () => {
  const originalWindow = globalThis.window as unknown as Record<string, unknown>;

  beforeEach(() => {
    vi.clearAllMocks();
    mockIsAndroid.mockReturnValue(false);
    delete originalWindow._wails;
    delete originalWindow.wails;
  });

  afterEach(() => {
    delete originalWindow._wails;
    delete originalWindow.wails;
  });

  it('detects desktop runtime as non-Android', () => {
    expect(isAndroidRuntime()).toBe(false);
  });

  it('detects Android via System.IsAndroid()', () => {
    mockIsAndroid.mockReturnValue(true);
    expect(isAndroidRuntime()).toBe(true);
  });

  it('detects Android via window._wails.environment.OS', () => {
    originalWindow._wails = { environment: { OS: 'android' } };
    expect(isAndroidRuntime()).toBe(true);
  });

  it('detects Android via window.wails.invokeAsync bridge', () => {
    originalWindow.wails = { invokeAsync: () => {} };
    expect(isAndroidRuntime()).toBe(true);
  });

  it('invokes WatchFile and UnwatchFile on desktop platforms', async () => {
    const adapter = new WailsWatcherAdapter();
    await adapter.watchFile('/docs/readme.md');
    await adapter.unwatchFile('/docs/readme.md');

    expect(mockCallByName).toHaveBeenCalledTimes(2);
    expect(mockCallByName).toHaveBeenNthCalledWith(
      1,
      'markdown-viewer/internal/watcher.Service.WatchFile',
      '/docs/readme.md'
    );
    expect(mockCallByName).toHaveBeenNthCalledWith(
      2,
      'markdown-viewer/internal/watcher.Service.UnwatchFile',
      '/docs/readme.md'
    );
  });

  it('skips WatchFile and UnwatchFile on Android', async () => {
    originalWindow.wails = { invokeAsync: () => {} };
    const adapter = new WailsWatcherAdapter();
    await adapter.watchFile('/data/user/0/com.lumark.app/cache/intent-docs/abc/note.md');
    await adapter.unwatchFile('/data/user/0/com.lumark.app/cache/intent-docs/abc/note.md');

    expect(mockCallByName).not.toHaveBeenCalled();
  });

  it('skips RPC calls during syncTabWatches open and close on Android', async () => {
    mockIsAndroid.mockReturnValue(true);
    const store = new TabStore();
    const adapter = new WailsWatcherAdapter();

    store.openTab({ filePath: '/cache/a.md', filename: 'a.md', content: '# A', status: 'ready' });
    let watched = syncTabWatches(store, adapter, new Set());
    expect(watched.has('/cache/a.md')).toBe(true);

    const active = store.getActiveTab();
    if (active) store.closeTab(active.id);
    watched = syncTabWatches(store, adapter, watched);
    expect(watched.size).toBe(0);

    expect(mockCallByName).not.toHaveBeenCalled();
  });
});
