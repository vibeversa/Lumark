import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Events, WML, Window } from "@wailsio/runtime";
import { SpikeDocumentService } from "../bindings/markdown-viewer";
import * as DialogService from "../bindings/markdown-viewer/internal/dialogs/service";
import { MarkdownViewer } from './MarkdownViewer';
import { AppShell } from './features/shell/AppShell';
import { loadDroppedFiles } from './features/shell/batchLoader';
import { tabStore } from './features/tabs/tabStore';
import { getDocumentIdentityKey } from './features/tabs/tabUtils';
import type { TabItem } from './features/tabs/types';

import { triggerPrint } from './features/viewport/printController';
import { SettingsModal, settingsStore, WailsSettingsAdapter } from './features/preferences';
import { recentsStore, useRecentFiles, WailsRecentsAdapter, isWailsRuntimeAvailable } from './features/recents';
import { restoreTabsOnStartup, saveOpenTabsToSettings, handleFileChanged, syncTabWatches, WailsWatcherAdapter } from './features/tabs';
import { ErrorBoundary } from './features/errors';
import { ToastContainer, defaultToastStore } from './features/notifications';
import { isAndroidRuntime } from './utils/platform';

interface DocumentTabRendererProps {
  tab: TabItem;
  onOpenDocument: (targetPath: string) => void;
  onPrint: () => void;
}

const DocumentTabRenderer = React.memo<DocumentTabRendererProps>(({ tab, onOpenDocument, onPrint }) => {
  const documentProp = useMemo(
    () => ({
      filePath: tab.filePath,
      filename: tab.filename,
      dir: tab.parentDir,
      content: tab.content,
    }),
    [tab.filePath, tab.filename, tab.parentDir, tab.content]
  );

  return (
    <>
      {tab.status === 'missing' && (
        <div
          className="document-error-notice"
          role="alert"
          data-testid="missing-file-banner"
          style={{
            margin: '16px auto 0',
            maxWidth: '920px',
            width: 'min(920px, 100%)',
            boxSizing: 'border-box',
          }}
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
            <line x1="12" y1="9" x2="12" y2="13" />
            <line x1="12" y1="17" x2="12.01" y2="17" />
          </svg>
          <span>
            <strong>File missing on disk:</strong> {tab.errorMessage || 'This file has been deleted or moved.'}
          </span>
        </div>
      )}
      <MarkdownViewer
        tabId={tab.id}
        document={documentProp}
        dominanceBidi={true}
        onOpenDocument={onOpenDocument}
        onPrint={onPrint}
      />
    </>
  );
});
DocumentTabRenderer.displayName = 'DocumentTabRenderer';

export function App() {
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const { recentFiles, addRecentFile, removeRecentFile, clearRecentFiles } = useRecentFiles(recentsStore);

  const handleOpenFileRef = useRef<() => Promise<void>>();
  const inFlightLoadsRef = useRef<Map<string, Promise<void>>>(new Map());

  const loadDocumentPath = useCallback((path: string, silent = false, sourceUri?: string) => {
    const trimmedPath = path.trim();
    const identityKey = getDocumentIdentityKey({ filePath: trimmedPath, sourceUri });
    const existingLoad = inFlightLoadsRef.current.get(identityKey);
    if (existingLoad) {
      return;
    }

    const loadPromise = SpikeDocumentService.LoadFile(trimmedPath)
      .then((d) => {
        const tab = tabStore.openTab({
          filePath: d.filePath,
          sourceUri,
          filename: d.filename,
          parentDir: d.dir,
          content: d.content,
          status: 'ready',
        });
        if (tab && tab.id) {
          tabStore.switchTab(tab.id);
        }
        addRecentFile(d.filePath);
        if (!silent && !isAndroidRuntime()) {
          defaultToastStore.showSuccess(`Loaded ${d.filename}`);
        }
      })
      .catch((err) => {
        console.error('Failed to load document:', err);
        const parts = trimmedPath.replace(/\\/g, '/').split('/').filter(Boolean);
        const filename = parts.length > 0 ? parts[parts.length - 1] : 'document.md';
        const tab = tabStore.openTab({
          filePath: trimmedPath,
          sourceUri,
          filename,
          content: '',
          status: 'error',
          errorMessage: String(err),
        });
        if (tab && tab.id) {
          tabStore.switchTab(tab.id);
        }
        defaultToastStore.showError(err, () => handleOpenFileRef.current?.());
      })
      .finally(() => {
        inFlightLoadsRef.current.delete(identityKey);
      });

    inFlightLoadsRef.current.set(identityKey, loadPromise);
  }, [addRecentFile]);

  const handlePrint = useCallback(() => {
    triggerPrint({
      onError: (err) => defaultToastStore.showError(err),
    });
  }, []);

  useEffect(() => {
    // Globally disable browser default right-click menu
    const handleGlobalContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };
    window.addEventListener('contextmenu', handleGlobalContextMenu);

    // 0. Sequential startup: load recents & preferences, restore tabs, then load initial CLI document
    let startupResolve: () => void;
    const startupPromise = new Promise<void>((resolve) => {
      startupResolve = resolve;
    });

    const initializeStartup = async () => {
      // Wire frontend stores to persistent Go services when running inside Wails
      if (isWailsRuntimeAvailable()) {
        recentsStore.setAdapter(new WailsRecentsAdapter());
        settingsStore.setAdapter(new WailsSettingsAdapter());
      }

      try {
        await recentsStore.load();
      } catch (err) {
        console.warn('Failed to load recent files on startup:', err);
      }

      try {
        await settingsStore.load();
        // Step 1: Restore previously open tabs in order and reactivate last active tab if available
        await restoreTabsOnStartup({
          tabStore,
          settingsStore,
          docLoader: async (p) => {
            const doc = await SpikeDocumentService.LoadFile(p);
            return {
              filePath: doc.filePath,
              filename: doc.filename,
              dir: doc.dir,
              content: doc.content,
            };
          },
        });
      } catch (err) {
        console.warn('Failed to load persisted settings or restore tabs on startup:', err);
      }

      // Steps 2 & 3: Check for initial document loaded via OS / CLI argument, append to END of tab list, and set active
      try {
        const current = await SpikeDocumentService.GetCurrentDocument();
        if (current && (current.filePath || current.content)) {
          const tab = tabStore.openTab({
            filePath: current.filePath,
            filename: current.filename,
            parentDir: current.dir,
            content: current.content,
            status: 'ready',
          }, true);
          if (tab && tab.id) {
            tabStore.switchTab(tab.id);
          }
          addRecentFile(current.filePath);
        }
      } catch (err) {
        console.warn('GetCurrentDocument returned empty or failed:', err);
      } finally {
        startupResolve();
      }
    };

    initializeStartup();

    // Automatically persist open tab paths whenever tabs change (after startup restoration is complete)
    let isStartupComplete = false;
    startupPromise.then(() => {
      isStartupComplete = true;
    });

    let saveTabsTimer: ReturnType<typeof setTimeout> | undefined;
    let lastFlushedTabsKey: string | null = null;
    const computeTabsSaveKey = () => {
      const state = tabStore.getState();
      const paths = state.tabs
        .map((t) => t.filePath)
        .filter((p) => p && !p.startsWith('untitled:') && p.trim().length > 0);
      const activePath = tabStore.getActiveTab()?.filePath ?? '';
      return JSON.stringify({ paths, activePath });
    };
    const flushTabSave = () => {
      if (!isStartupComplete) return;
      clearTimeout(saveTabsTimer);
      saveTabsTimer = undefined;
      const key = computeTabsSaveKey();
      if (key === lastFlushedTabsKey) return;
      lastFlushedTabsKey = key;
      saveOpenTabsToSettings(tabStore, settingsStore).catch((err) => {
        lastFlushedTabsKey = null;
        console.warn('Failed to save open tabs to settings:', err);
      });
    };

    const unsubscribeTabs = tabStore.subscribe(() => {
      if (!isStartupComplete) return;
      lastFlushedTabsKey = null;
      clearTimeout(saveTabsTimer);
      saveTabsTimer = setTimeout(() => {
        saveTabsTimer = undefined;
        flushTabSave();
      }, 200);
    });

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushTabSave();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', flushTabSave);
    window.addEventListener('beforeunload', flushTabSave);

    // Automatically synchronize OS file watches with currently open tabs
    const watcherAdapter = new WailsWatcherAdapter();
    let watchedPaths = new Set<string>();
    const unsubscribeWatcher = tabStore.subscribe(() => {
      watchedPaths = syncTabWatches(tabStore, watcherAdapter, watchedPaths);
    });

    // Synchronize window and document title with active tab file name
    const syncWindowTitle = () => {
      const activeTab = tabStore.getActiveTab();
      const title = activeTab
        ? `${activeTab.filename || activeTab.displayTitle} — Lumark`
        : 'Lumark';

      if (typeof document !== 'undefined' && document.title !== title) {
        document.title = title;
      }
      try {
        Window?.SetTitle?.(title)?.catch(() => {});
      } catch {
        // Ignore outside desktop runtime
      }
    };

    syncWindowTitle();
    const unsubscribeTitle = tabStore.subscribe(syncWindowTitle);

    // 2. Listen for document open events from secondary instances or OS file associations
    Events.On('document:open', async (eventData: any) => {
      await startupPromise;
      const data = eventData?.data;
      if (data) {
        const tab = tabStore.openTab({
          filePath: data.filePath,
          filename: data.filename,
          parentDir: data.dir,
          content: data.content,
          status: 'ready',
        }, true);
        if (tab && tab.id) {
          tabStore.switchTab(tab.id);
        }
        addRecentFile(data.filePath);
        if (!isAndroidRuntime()) {
          defaultToastStore.showSuccess(`Loaded ${data.filename}`);
        }
      }
    });

    Events.On('file:open', async (pathData: any) => {
      await startupPromise;
      const p = typeof pathData === 'string' ? pathData : pathData?.data;
      if (typeof p === 'string' && p.trim()) {
        loadDocumentPath(p.trim());
      }
    });

    Events.On('android:open-document', async (eventData: any) => {
      await startupPromise;
      const data = eventData?.data;
      if (data && typeof data.path === 'string' && data.path.trim()) {
        const sourceUri = typeof data.uri === 'string' && data.uri.trim() ? data.uri.trim() : undefined;
        loadDocumentPath(data.path.trim(), false, sourceUri);
      }
    });

    Events.On('android:open-document-error', async (eventData: any) => {
      await startupPromise;
      const message = eventData?.data?.error || 'Failed to open document';
      defaultToastStore.showError(new Error(message), () => handleOpenFileRef.current?.());
    });

    // 3. Listen for debounced external file modifications / deletions
    Events.On('file:changed', (eventData: any) => {
      const data = eventData?.data;
      if (data && typeof data.path === 'string') {
        handleFileChanged(
          {
            path: data.path,
            type: data.type || 'modified',
          },
          {
            tabStore,
            loadDocument: async (filePath) => {
              const doc = await SpikeDocumentService.LoadFile(filePath);
              return {
                content: doc.content,
                filename: doc.filename,
                dir: doc.dir,
              };
            },
            onReloadSuccess: (_id, filename) => {
              defaultToastStore.showInfo(`Reloaded ${filename} (disk change)`);
            },
            onFileMissing: (_id, filename) => {
              defaultToastStore.showWarning(`File missing: ${filename}`);
            },
          }
        );
      }
    });

    WML.Reload();

    return () => {
      window.removeEventListener('contextmenu', handleGlobalContextMenu);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', flushTabSave);
      window.removeEventListener('beforeunload', flushTabSave);
      clearTimeout(saveTabsTimer);
      unsubscribeTabs();
      unsubscribeWatcher();
      unsubscribeTitle();
    };
  }, []);

  const handleOpenFile = useCallback(async () => {
    try {
      const paths = await DialogService.OpenFiles();
      if (paths && paths.length > 0) {
        const validPaths = paths.filter((p) => p && p.trim());
        if (validPaths.length === 1) {
          loadDocumentPath(validPaths[0]);
        } else if (validPaths.length > 1) {
          for (const p of validPaths) {
            loadDocumentPath(p, true);
          }
          if (!isAndroidRuntime()) {
            defaultToastStore.showSuccess(`Loaded ${validPaths.length} documents`);
          }
        }
      }
    } catch (err) {
      console.error('Failed to open file dialog:', err);
      defaultToastStore.showError(err);
    }
  }, [loadDocumentPath]);
  handleOpenFileRef.current = handleOpenFile;

  const handleOpenDocument = useCallback(
    (targetPath: string) => {
      loadDocumentPath(targetPath);
    },
    [loadDocumentPath]
  );

  const renderDocument = useCallback(
    (tab: TabItem) => (
      <DocumentTabRenderer
        tab={tab}
        onOpenDocument={handleOpenDocument}
        onPrint={handlePrint}
      />
    ),
    [handleOpenDocument, handlePrint]
  );

  const handleFileDrop = async (files: File[]) => {
    await loadDroppedFiles(files, {
      store: tabStore,
      notifyWarning: (msg) => defaultToastStore.showWarning(msg),
      notifySuccess: (msg) => defaultToastStore.showSuccess(msg),
    });
  };

  return (
    <ErrorBoundary>
      <AppShell
        store={tabStore}
        onOpenFile={handleOpenFile}
        onPrint={handlePrint}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onNavigateHome={() => tabStore.switchTab(null)}
        onFileDrop={handleFileDrop}
        onSelectRecentFile={handleOpenDocument}
        onRemoveRecentFile={removeRecentFile}
        onClearRecentFiles={clearRecentFiles}
        recentFiles={recentFiles}
        renderDocument={renderDocument}
      />

      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
      />

      {/* Accessible Toast Notification System */}
      <ToastContainer store={defaultToastStore} />
    </ErrorBoundary>
  );
}

export default App;
