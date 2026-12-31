import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createTabStore } from './tabStore';
import {
  restoreTabsOnStartup,
  saveOpenTabsToSettings,
  createStartupRestoreCoordinator,
  DocumentLoader,
} from './tabRestore';
import { SettingsStore, InMemorySettingsAdapter } from '../preferences/settingsStore';
import { AppSettings, DEFAULT_APP_SETTINGS } from '../preferences/types';

describe('Tab Restoration Logic (US-026.3)', () => {
  beforeEach(() => {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.clear();
    }
  });

  it('restores all persisted tabs in order when restoreOpenTabs is true', async () => {
    const tabStore = createTabStore();
    const initialSettings: AppSettings = {
      ...DEFAULT_APP_SETTINGS,
      restoreOpenTabs: true,
      openTabs: ['/docs/intro.md', '/docs/architecture.md', '/docs/summary.md'],
    };
    const settingsStore = new SettingsStore(new InMemorySettingsAdapter(initialSettings));
    await settingsStore.load();

    const mockLoader: DocumentLoader = vi.fn().mockImplementation(async (path: string) => {
      const parts = path.split('/');
      return {
        filePath: path,
        filename: parts[parts.length - 1],
        dir: parts.slice(0, -1).join('/'),
        content: `# Content for ${path}`,
      };
    });

    const result = await restoreTabsOnStartup({
      tabStore,
      settingsStore,
      docLoader: mockLoader,
    });

    expect(result.restoredCount).toBe(3);
    expect(result.restoredPaths).toEqual([
      '/docs/intro.md',
      '/docs/architecture.md',
      '/docs/summary.md',
    ]);
    expect(result.failedPaths).toHaveLength(0);

    const tabs = tabStore.getState().tabs;
    expect(tabs).toHaveLength(3);
    expect(tabs[0].filePath).toBe('/docs/intro.md');
    expect(tabs[0].status).toBe('ready');
    expect(tabs[1].filePath).toBe('/docs/architecture.md');
    expect(tabs[2].filePath).toBe('/docs/summary.md');
  });

  it('does not restore tabs when restoreOpenTabs is false', async () => {
    const tabStore = createTabStore();
    const initialSettings: AppSettings = {
      ...DEFAULT_APP_SETTINGS,
      restoreOpenTabs: false,
      openTabs: ['/docs/intro.md', '/docs/architecture.md'],
    };
    const settingsStore = new SettingsStore(new InMemorySettingsAdapter(initialSettings));
    await settingsStore.load();

    const mockLoader: DocumentLoader = vi.fn();

    const result = await restoreTabsOnStartup({
      tabStore,
      settingsStore,
      docLoader: mockLoader,
    });

    expect(result.restoredCount).toBe(0);
    expect(result.restoredPaths).toHaveLength(0);
    expect(mockLoader).not.toHaveBeenCalled();
    expect(tabStore.getState().tabs).toHaveLength(0);
  });

  it('handles missing or corrupted documents by setting missing status without crashing', async () => {
    const tabStore = createTabStore();
    const initialSettings: AppSettings = {
      ...DEFAULT_APP_SETTINGS,
      restoreOpenTabs: true,
      openTabs: ['/docs/valid.md', '/docs/deleted.md', '/docs/another-valid.md'],
    };
    const settingsStore = new SettingsStore(new InMemorySettingsAdapter(initialSettings));
    await settingsStore.load();

    const mockLoader: DocumentLoader = vi.fn().mockImplementation(async (path: string) => {
      if (path === '/docs/deleted.md') {
        throw new Error('File not found: /docs/deleted.md');
      }
      return {
        filePath: path,
        filename: path.split('/').pop() || 'doc.md',
        content: '# Valid Document',
      };
    });

    const result = await restoreTabsOnStartup({
      tabStore,
      settingsStore,
      docLoader: mockLoader,
    });

    expect(result.restoredCount).toBe(3);
    expect(result.restoredPaths).toEqual(['/docs/valid.md', '/docs/another-valid.md']);
    expect(result.failedPaths).toEqual(['/docs/deleted.md']);

    const tabs = tabStore.getState().tabs;
    expect(tabs).toHaveLength(3);
    expect(tabs[0].status).toBe('ready');
    expect(tabs[1].filePath).toBe('/docs/deleted.md');
    expect(tabs[1].status).toBe('missing');
    expect(tabs[1].errorMessage).toContain('File not found on disk');
    expect(tabs[2].status).toBe('ready');
  });

  it('saves active open tab paths to settingsStore', async () => {
    const tabStore = createTabStore();
    const settingsStore = new SettingsStore(new InMemorySettingsAdapter());
    await settingsStore.load();

    tabStore.openTab({
      filePath: '/notes/todo.md',
      filename: 'todo.md',
      content: 'Task 1',
    });
    tabStore.openTab({
      filePath: '/notes/meeting.md',
      filename: 'meeting.md',
      content: 'Agenda',
    });

    await saveOpenTabsToSettings(tabStore, settingsStore);

    const saved = settingsStore.getSettings();
    expect(saved.openTabs).toEqual(['/notes/todo.md', '/notes/meeting.md']);

    // Close one tab and resave
    const activeTab = tabStore.getActiveTab();
    if (activeTab) {
      tabStore.closeTab(activeTab.id);
    }
    await saveOpenTabsToSettings(tabStore, settingsStore);
    const updated = settingsStore.getSettings();
    expect(updated.openTabs).toEqual(['/notes/todo.md']);
  });

  it('preserves focus on an existing active tab when restoreTabsOnStartup executes', async () => {
    const tabStore = createTabStore();
    // A document was already opened (e.g. from OS/CLI or user action)
    const initialTab = tabStore.openTab({
      filePath: '/docs/cli-file.md',
      filename: 'cli-file.md',
      content: '# Initial Active Doc',
    });
    expect(tabStore.getState().activeTabId).toBe(initialTab.id);

    const initialSettings: AppSettings = {
      ...DEFAULT_APP_SETTINGS,
      restoreOpenTabs: true,
      openTabs: ['/docs/old-1.md', '/docs/old-2.md'],
    };
    const settingsStore = new SettingsStore(new InMemorySettingsAdapter(initialSettings));
    await settingsStore.load();

    const mockLoader: DocumentLoader = vi.fn().mockImplementation(async (path: string) => ({
      filePath: path,
      filename: path.split('/').pop() || 'doc.md',
      content: `# Content for ${path}`,
    }));

    await restoreTabsOnStartup({
      tabStore,
      settingsStore,
      docLoader: mockLoader,
    });

    // The initial tab remains the active tab, not overridden by the last restored tab
    expect(tabStore.getState().activeTabId).toBe(initialTab.id);
  });

  it('restores tabs without setting any of them active (activeTabId remains null / Home state)', async () => {
    const tabStore = createTabStore();
    expect(tabStore.getState().activeTabId).toBeNull();

    const activeTabHistory: Array<string | null> = [];
    tabStore.subscribe(() => {
      activeTabHistory.push(tabStore.getState().activeTabId);
    });

    const initialSettings: AppSettings = {
      ...DEFAULT_APP_SETTINGS,
      restoreOpenTabs: true,
      openTabs: ['/docs/first.md', '/docs/second.md', '/docs/third.md'],
    };
    const settingsStore = new SettingsStore(new InMemorySettingsAdapter(initialSettings));
    await settingsStore.load();

    const mockLoader: DocumentLoader = vi.fn().mockImplementation(async (path: string) => ({
      filePath: path,
      filename: path.split('/').pop() || 'doc.md',
      content: `# Content for ${path}`,
    }));

    const result = await restoreTabsOnStartup({
      tabStore,
      settingsStore,
      docLoader: mockLoader,
    });

    expect(result.restoredCount).toBe(3);
    expect(tabStore.getState().tabs).toHaveLength(3);
    // activeTabId must have remained null across all notifications, preventing tab flickering
    expect(tabStore.getState().activeTabId).toBeNull();
    expect(activeTabHistory.every((id) => id === null)).toBe(true);
    expect(tabStore.getActiveTab()).toBeNull();
  });

  it('restores the previously active tab (not the last item in the array) on restart (P3.1.7)', async () => {
    const tabStore1 = createTabStore();
    const adapter = new InMemorySettingsAdapter();
    const settingsStore1 = new SettingsStore(adapter);
    await settingsStore1.load();

    const tab1 = tabStore1.openTab({ filePath: '/docs/first.md', filename: 'first.md', content: '# 1' });
    tabStore1.openTab({ filePath: '/docs/second.md', filename: 'second.md', content: '# 2' });
    tabStore1.openTab({ filePath: '/docs/third.md', filename: 'third.md', content: '# 3' });
    // User switches back to first tab before closing
    tabStore1.switchTab(tab1.id);

    await saveOpenTabsToSettings(tabStore1, settingsStore1);
    expect(settingsStore1.getSettings().lastActiveTab).toBe('/docs/first.md');

    // Simulated restart with fresh TabStore & SettingsStore backed by same adapter
    const tabStore2 = createTabStore();
    const settingsStore2 = new SettingsStore(adapter);
    await settingsStore2.load();

    const mockLoader: DocumentLoader = vi.fn().mockImplementation(async (path: string) => ({
      filePath: path,
      filename: path.split('/').pop() || 'doc.md',
      content: `# Restored ${path}`,
    }));

    const result = await restoreTabsOnStartup({
      tabStore: tabStore2,
      settingsStore: settingsStore2,
      docLoader: mockLoader,
    });

    expect(result.restoredActiveFilePath).toBe('/docs/first.md');
    expect(tabStore2.getState().tabs.map((t) => t.filePath)).toEqual([
      '/docs/first.md',
      '/docs/second.md',
      '/docs/third.md',
    ]);
    expect(tabStore2.getActiveTab()?.filePath).toBe('/docs/first.md');
  });

  it('preserves lastActiveTab when navigating temporarily to Home (activeTabId === null) (P3.1.7)', async () => {
    const tabStore = createTabStore();
    const adapter = new InMemorySettingsAdapter();
    const settingsStore = new SettingsStore(adapter);
    await settingsStore.load();

    tabStore.openTab({ filePath: '/docs/alpha.md', filename: 'alpha.md', content: '# A' });
    const beta = tabStore.openTab({ filePath: '/docs/beta.md', filename: 'beta.md', content: '# B' });
    tabStore.switchTab(beta.id);
    await saveOpenTabsToSettings(tabStore, settingsStore);
    expect(settingsStore.getSettings().lastActiveTab).toBe('/docs/beta.md');

    // User presses Back to Home; tabs remain open
    tabStore.switchTab(null);
    await saveOpenTabsToSettings(tabStore, settingsStore);
    expect(settingsStore.getSettings().lastActiveTab).toBe('/docs/beta.md');
    expect(settingsStore.getSettings().openTabs).toEqual(['/docs/alpha.md', '/docs/beta.md']);
  });

  it('falls back to the first available tab when lastActiveTab is missing on startup (P3.1.7)', async () => {
    const tabStore = createTabStore();
    const initialSettings: AppSettings = {
      ...DEFAULT_APP_SETTINGS,
      restoreOpenTabs: true,
      openTabs: ['/docs/deleted.md', '/docs/available.md'],
      lastActiveTab: '/docs/deleted.md',
    };
    const settingsStore = new SettingsStore(new InMemorySettingsAdapter(initialSettings));
    await settingsStore.load();

    const mockLoader: DocumentLoader = vi.fn().mockImplementation(async (path: string) => {
      if (path === '/docs/deleted.md') throw new Error('missing');
      return { filePath: path, filename: 'available.md', content: '# OK' };
    });

    const result = await restoreTabsOnStartup({
      tabStore,
      settingsStore,
      docLoader: mockLoader,
    });

    expect(result.restoredActiveFilePath).toBe('/docs/available.md');
    expect(tabStore.getActiveTab()?.filePath).toBe('/docs/available.md');
    // Persisted tab list retains the missing entry rather than corrupting it
    expect(tabStore.getState().tabs).toHaveLength(2);
    expect(tabStore.getState().tabs[0].status).toBe('missing');
  });

  it('handles non-string/invalid lastActiveTab safely without crashing (P3.1.8)', async () => {
    const tabStore = createTabStore();
    const initialSettings: AppSettings = {
      ...DEFAULT_APP_SETTINGS,
      restoreOpenTabs: true,
      openTabs: ['/docs/a.md'],
      lastActiveTab: 12345 as unknown as string,
    };
    const settingsStore = new SettingsStore(new InMemorySettingsAdapter(initialSettings));
    await settingsStore.load();

    const mockLoader: DocumentLoader = vi.fn().mockImplementation(async (path: string) => ({
      filePath: path,
      filename: 'a.md',
      content: '# A',
    }));

    const result = await restoreTabsOnStartup({
      tabStore,
      settingsStore,
      docLoader: mockLoader,
    });

    expect(result.restoredCount).toBe(1);
    expect(result.restoredActiveFilePath).toBeNull();
    expect(tabStore.getState().activeTabId).toBeNull();
  });

  it('restores Home safely when no open tabs are persisted (P3.1.8)', async () => {
    const tabStore = createTabStore();
    const initialSettings: AppSettings = {
      ...DEFAULT_APP_SETTINGS,
      restoreOpenTabs: true,
      openTabs: [],
      lastActiveTab: '/docs/stale.md',
    };
    const settingsStore = new SettingsStore(new InMemorySettingsAdapter(initialSettings));
    await settingsStore.load();

    const result = await restoreTabsOnStartup({
      tabStore,
      settingsStore,
      docLoader: vi.fn(),
    });

    expect(result.restoredCount).toBe(0);
    expect(result.restoredActiveFilePath).toBeNull();
    expect(tabStore.getState().activeTabId).toBeNull();
    expect(tabStore.getState().tabs).toHaveLength(0);
  });

  it('does not crash when settings persistence throws during save or load (P3.1.8)', async () => {
    const tabStore = createTabStore();
    const failingAdapter = {
      getSettings: vi.fn().mockRejectedValue(new Error('disk read failure')),
      saveSettings: vi.fn().mockRejectedValue(new Error('disk write failure')),
      resetSettings: vi.fn().mockRejectedValue(new Error('disk reset failure')),
    };
    const settingsStore = new SettingsStore(failingAdapter);
    await expect(settingsStore.load()).resolves.toBeDefined();

    tabStore.openTab({ filePath: '/docs/safe.md', filename: 'safe.md', content: '# Safe' });
    await expect(saveOpenTabsToSettings(tabStore, settingsStore)).resolves.toBeUndefined();
  });

  it('keeps the middle lastActiveTab active when 3+ tabs load asynchronously out of order (P3.2)', async () => {
    const tabStore = createTabStore();
    const adapter = new InMemorySettingsAdapter({
      ...DEFAULT_APP_SETTINGS,
      restoreOpenTabs: true,
      openTabs: ['/docs/first.md', '/docs/middle.md', '/docs/last.md'],
      lastActiveTab: '/docs/middle.md',
    });
    const settingsStore = new SettingsStore(adapter);
    await settingsStore.load();

    // Out-of-order deferred loaders: last resolves first, middle second, first last
    const deferred: Record<string, (v: { filePath: string; filename: string; content: string }) => void> = {};
    const mockLoader: DocumentLoader = vi.fn().mockImplementation(
      (filePath: string) =>
        new Promise((resolve) => {
          deferred[filePath] = resolve;
        })
    );

    const coordinator = createStartupRestoreCoordinator();
    expect(coordinator.getState()).toBe('not-started');
    coordinator.markRestoring();
    expect(coordinator.getState()).toBe('restoring');

    const restorePromise = restoreTabsOnStartup({
      tabStore,
      settingsStore,
      docLoader: mockLoader,
      shouldActivate: () => !coordinator.hasExternalActivation(),
    });

    // Resolve last tab FIRST (must NOT become active or jump to index 0)
    deferred['/docs/last.md']({
      filePath: '/docs/last.md',
      filename: 'last.md',
      content: '# Last',
    });
    await Promise.resolve();
    expect(tabStore.getState().activeTabId).toBeNull();

    // Resolve middle tab SECOND
    deferred['/docs/middle.md']({
      filePath: '/docs/middle.md',
      filename: 'middle.md',
      content: '# Middle',
    });
    await Promise.resolve();

    // Resolve first tab LAST
    deferred['/docs/first.md']({
      filePath: '/docs/first.md',
      filename: 'first.md',
      content: '# First',
    });

    const result = await restorePromise;
    coordinator.markRestored();
    expect(coordinator.isComplete()).toBe(true);
    expect(coordinator.getState()).toBe('restored');

    // Tab order strictly matches persisted order despite out-of-order resolution
    expect(tabStore.getState().tabs.map((t) => t.filePath)).toEqual([
      '/docs/first.md',
      '/docs/middle.md',
      '/docs/last.md',
    ]);
    // Middle tab is active (NOT the last tab in the array)
    expect(result.restoredActiveFilePath).toBe('/docs/middle.md');
    expect(tabStore.getActiveTab()?.filePath).toBe('/docs/middle.md');

    // Navigating Home and back preserves lastActiveTab
    const middleId = tabStore.getActiveTab()!.id;
    tabStore.switchTab(null);
    await saveOpenTabsToSettings(tabStore, settingsStore);
    expect(settingsStore.getSettings().lastActiveTab).toBe('/docs/middle.md');
    tabStore.switchTab(middleId);
    expect(tabStore.getActiveTab()?.filePath).toBe('/docs/middle.md');
  });

  it('prevents restoration fallback from overwriting an externally activated tab (P3.2)', async () => {
    const tabStore = createTabStore();
    const adapter = new InMemorySettingsAdapter({
      ...DEFAULT_APP_SETTINGS,
      restoreOpenTabs: true,
      openTabs: ['/docs/first.md', '/docs/middle.md', '/docs/last.md'],
      lastActiveTab: '/docs/middle.md',
    });
    const settingsStore = new SettingsStore(adapter);
    await settingsStore.load();

    const coordinator = createStartupRestoreCoordinator();
    coordinator.markRestoring();

    const externalTab = tabStore.openTab({
      filePath: '/docs/launch-arg.md',
      filename: 'launch-arg.md',
      content: '# CLI',
    });
    coordinator.markExternalActivation();

    await restoreTabsOnStartup({
      tabStore,
      settingsStore,
      shouldActivate: () => !coordinator.hasExternalActivation(),
      docLoader: async (p) => ({
        filePath: p,
        filename: p.split('/').pop() || 'doc.md',
        content: `# ${p}`,
      }),
    });

    expect(tabStore.getState().activeTabId).toBe(externalTab.id);
    expect(tabStore.getActiveTab()?.filePath).toBe('/docs/launch-arg.md');
  });

  it('persists reordered tabs and preserves active tab identity and order after closing (P3.2)', async () => {
    const tabStore1 = createTabStore();
    const adapter = new InMemorySettingsAdapter();
    const settingsStore1 = new SettingsStore(adapter);
    await settingsStore1.load();

    tabStore1.openTab({ filePath: '/docs/a.md', filename: 'a.md', content: '# A' });
    const tabB = tabStore1.openTab({ filePath: '/docs/b.md', filename: 'b.md', content: '# B' });
    tabStore1.openTab({ filePath: '/docs/c.md', filename: 'c.md', content: '# C' });
    tabStore1.switchTab(tabB.id);

    // Move C (index 2) to index 0 -> [C, A, B]
    expect(tabStore1.reorderTab(2, 0)).toBe(true);
    expect(tabStore1.getState().tabs.map((t) => t.filePath)).toEqual([
      '/docs/c.md',
      '/docs/a.md',
      '/docs/b.md',
    ]);
    // Active tab identity preserved
    expect(tabStore1.getActiveTab()?.id).toBe(tabB.id);
    expect(tabStore1.getActiveTab()?.filePath).toBe('/docs/b.md');

    await saveOpenTabsToSettings(tabStore1, settingsStore1);
    expect(settingsStore1.getSettings().openTabs).toEqual([
      '/docs/c.md',
      '/docs/a.md',
      '/docs/b.md',
    ]);
    expect(settingsStore1.getSettings().lastActiveTab).toBe('/docs/b.md');

    // Restart and verify reordered sequence + active tab restored
    const tabStore2 = createTabStore();
    const settingsStore2 = new SettingsStore(adapter);
    await settingsStore2.load();
    await restoreTabsOnStartup({
      tabStore: tabStore2,
      settingsStore: settingsStore2,
      docLoader: async (p) => ({
        filePath: p,
        filename: p.split('/').pop() || 'doc.md',
        content: `# ${p}`,
      }),
    });
    expect(tabStore2.getState().tabs.map((t) => t.filePath)).toEqual([
      '/docs/c.md',
      '/docs/a.md',
      '/docs/b.md',
    ]);
    expect(tabStore2.getActiveTab()?.filePath).toBe('/docs/b.md');

    // Closing middle tab (A) preserves relative order [C, B]
    const tabAId = tabStore2.getState().tabs[1].id;
    tabStore2.closeTab(tabAId);
    expect(tabStore2.getState().tabs.map((t) => t.filePath)).toEqual([
      '/docs/c.md',
      '/docs/b.md',
    ]);
    expect(tabStore2.getActiveTab()?.filePath).toBe('/docs/b.md');
  });
});
