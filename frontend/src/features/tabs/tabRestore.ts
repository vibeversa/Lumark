import { TabStore } from './tabStore';
import { arePathsEqual } from './tabUtils';
import { SettingsStore, settingsStore as defaultSettingsStore } from '../preferences/settingsStore';

export type StartupRestoreState = 'not-started' | 'restoring' | 'restored' | 'failed';

export interface StartupRestoreCoordinator {
  getState: () => StartupRestoreState;
  isComplete: () => boolean;
  isActive: () => boolean;
  hasExternalActivation: () => boolean;
  markRestoring: () => void;
  markExternalActivation: () => void;
  markRestored: () => void;
  markFailed: () => void;
}

/**
 * Single authoritative lifecycle coordinator for startup tab restoration.
 * Prevents fallback logic or delayed async callbacks from overriding the
 * restored active tab after restoration completes or an external open occurs.
 */
export function createStartupRestoreCoordinator(): StartupRestoreCoordinator {
  let state: StartupRestoreState = 'not-started';
  let externalActivation = false;

  return {
    getState: () => state,
    isComplete: () => state === 'restored' || state === 'failed',
    isActive: () => state === 'restoring',
    hasExternalActivation: () => externalActivation,
    markRestoring: () => {
      if (state === 'not-started') {
        state = 'restoring';
      }
    },
    markExternalActivation: () => {
      externalActivation = true;
    },
    markRestored: () => {
      state = 'restored';
    },
    markFailed: () => {
      state = 'failed';
    },
  };
}

export interface DocumentLoader {
  (path: string): Promise<{
    filePath: string;
    filename: string;
    dir?: string;
    content: string;
  }>;
}

export interface RestoreTabsOptions {
  tabStore: TabStore;
  settingsStore?: SettingsStore;
  docLoader: DocumentLoader;
  /**
   * Optional guard checked before activating the restored target/fallback tab.
   * When it returns false, tabs are still appended in order without altering activeTabId.
   */
  shouldActivate?: () => boolean;
}

export interface RestoreTabsResult {
  restoredCount: number;
  restoredPaths: string[];
  failedPaths: string[];
  restoredActiveFilePath?: string | null;
}

/**
 * Persists the current list of opened tab file paths and last active document identity
 * to user preferences. Ignores untitled, empty, or temporary tabs.
 *
 * Navigating to Home temporarily (activeTabId === null while tabs remain open)
 * does NOT overwrite the persisted lastActiveTab identity.
 */
export async function saveOpenTabsToSettings(
  tabStore: TabStore,
  settingsStore: SettingsStore = defaultSettingsStore
): Promise<void> {
  const state = tabStore.getState();
  const paths = state.tabs
    .map((t) => t.filePath)
    .filter((p) => p && !p.startsWith('untitled:') && p.trim().length > 0);

  const activeTab = tabStore.getActiveTab();
  const prevLastActive = settingsStore.getSettings().lastActiveTab;

  let nextLastActive: string | undefined;
  if (
    activeTab &&
    activeTab.filePath &&
    !activeTab.filePath.startsWith('untitled:') &&
    activeTab.filePath.trim().length > 0
  ) {
    nextLastActive = activeTab.filePath;
  } else if (paths.length === 0) {
    nextLastActive = undefined;
  } else if (prevLastActive && paths.some((p) => arePathsEqual(p, prevLastActive))) {
    // Preserve last active document when temporarily viewing Home (activeTabId === null)
    nextLastActive = prevLastActive;
  } else {
    nextLastActive = undefined;
  }

  await settingsStore.updateSettings({
    openTabs: paths,
    lastActiveTab: nextLastActive,
  });
}

/**
 * Reopens previously open tabs on startup if `restoreOpenTabs` is enabled in preferences.
 * Missing files are restored with status 'missing' without crashing.
 *
 * After restoring tabs (preserving order), restores the previously active tab
 * independently of tab ordering if that document is available ('ready').
 * If unavailable, falls back to the first available restored tab (or Home/null)
 * without corrupting the stored tab state.
 */
export async function restoreTabsOnStartup(
  options: RestoreTabsOptions
): Promise<RestoreTabsResult> {
  const settingsStore = options.settingsStore || defaultSettingsStore;
  const settings = settingsStore.getSettings();

  if (!settings.restoreOpenTabs) {
    return { restoredCount: 0, restoredPaths: [], failedPaths: [], restoredActiveFilePath: null };
  }

  const paths = (settings.openTabs || []).filter((filePath) => Boolean(filePath && filePath.trim()));
  if (paths.length === 0) {
    return { restoredCount: 0, restoredPaths: [], failedPaths: [], restoredActiveFilePath: null };
  }

  // Load all persisted documents concurrently so slow files don't block fast ones,
  // then insert them in strict saved order with setActive=false so out-of-order
  // async completions can never alter tab order or overwrite activeTabId.
  const settled = await Promise.all(
    paths.map(async (filePath) => {
      try {
        const doc = await options.docLoader(filePath);
        return { ok: true as const, filePath, doc };
      } catch (err) {
        return { ok: false as const, filePath, err };
      }
    })
  );

  const restoredPaths: string[] = [];
  const failedPaths: string[] = [];

  for (const outcome of settled) {
    if (outcome.ok) {
      const { doc, filePath } = outcome;
      options.tabStore.openTab({
        filePath: doc.filePath,
        filename: doc.filename,
        parentDir: doc.dir,
        content: doc.content,
        status: 'ready',
      }, false);
      restoredPaths.push(filePath);
    } else {
      const { filePath, err } = outcome;
      console.warn(`Failed to restore tab for ${filePath} on startup:`, err);
      const parts = filePath.replace(/\\/g, '/').split('/').filter(Boolean);
      const filename = parts.length > 0 ? parts[parts.length - 1] : 'document.md';
      options.tabStore.openTab({
        filePath,
        filename,
        content: '',
        status: 'missing',
        errorMessage: 'File not found on disk or could not be opened.',
      }, false);
      failedPaths.push(filePath);
    }
  }

  let restoredActiveFilePath: string | null = null;
  const allowActivation =
    (options.shouldActivate ? options.shouldActivate() : true) &&
    options.tabStore.getState().activeTabId === null;

  if (allowActivation) {
    const tabs = options.tabStore.getState().tabs;
    const desiredActivePath =
      typeof settings.lastActiveTab === 'string' ? settings.lastActiveTab.trim() : '';

    if (desiredActivePath) {
      const targetTab = tabs.find(
        (t) => t.status === 'ready' && arePathsEqual(t.filePath, desiredActivePath)
      );
      if (targetTab) {
        options.tabStore.switchTab(targetTab.id);
        restoredActiveFilePath = targetTab.filePath;
      } else {
        const fallbackTab = tabs.find((t) => t.status === 'ready');
        if (fallbackTab) {
          options.tabStore.switchTab(fallbackTab.id);
          restoredActiveFilePath = fallbackTab.filePath;
        }
      }
    }
  }

  return {
    restoredCount: restoredPaths.length + failedPaths.length,
    restoredPaths,
    failedPaths,
    restoredActiveFilePath,
  };
}
