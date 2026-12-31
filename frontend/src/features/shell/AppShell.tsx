import React, { useEffect, useState, useRef } from 'react';
import { Window } from '@wailsio/runtime';
import { TabStore, tabStore as defaultStore } from '../tabs/tabStore';
import { useTabStore, useActiveTab, useTabActions } from '../tabs/useTabStore';
import { TabBar } from '../tabs/TabBar';
import { TabSwitcherSheet } from '../tabs/TabSwitcherSheet';
import { AndroidAboutSheet } from './AndroidAboutSheet';
import { AndroidHomeView } from './AndroidHomeView';
import { EmptyState, RecentFileItem } from './EmptyState';
import { DropZone } from './DropZone';
import { TabItem } from '../tabs/types';
import { TabErrorBoundary } from '../errors';
import { useTheme } from '../viewport/themeStore';
import { Icon } from '../../components/Icon';
import { AppLogo } from '../../components/AppLogo';
import { isAndroidRuntime } from '../../utils/platform';
import { registerBackHandler, setRootExitAllowedCheck } from '../../utils/androidBack';
import { useKeyboardShortcuts } from './useKeyboardShortcuts';
import './shell.css';

export interface AppShellProps {
  store?: TabStore;
  onOpenFile?: () => void;
  onPrint?: () => void;
  onOpenSettings?: () => void;
  onNavigateHome?: () => void;
  onFileDrop?: (files: File[]) => void;
  onSelectRecentFile?: (filePath: string) => void;
  onRemoveRecentFile?: (filePath: string) => void;
  onClearRecentFiles?: () => void;
  recentFiles?: RecentFileItem[];
  isRestoring?: boolean;
  renderDocument?: (activeTab: TabItem) => React.ReactNode;
  className?: string;
}

interface ActiveTabContentProps {
  tab: TabItem;
  renderDocument?: (activeTab: TabItem) => React.ReactNode;
}

const ActiveTabContent = React.memo<ActiveTabContentProps>(({ tab, renderDocument }) => {
  if (renderDocument) {
    return <>{renderDocument(tab)}</>;
  }

  return (
    <div
      className="document-container"
      role="region"
      aria-label={`Document: ${tab.displayTitle}`}
      id={`tabpanel-${tab.id}`}
    >
      {tab.status === 'missing' && (
        <div className="document-error-notice" role="alert">
          <strong>Missing File:</strong> {tab.errorMessage || 'This file could not be found on disk.'}
        </div>
      )}
      {tab.status === 'error' && (
        <div className="document-error-notice" role="alert">
          <strong>Error:</strong> {tab.errorMessage || 'Failed to read document.'}
        </div>
      )}

      <div className="document-header">
        <h1 className="document-title">{tab.displayTitle}</h1>
        <div className="document-meta">
          <span>{tab.filePath}</span>
          {tab.fileSizeBytes !== undefined && (
            <span> • {(tab.fileSizeBytes / 1024).toFixed(1)} KB</span>
          )}
        </div>
      </div>

      <div className="document-body">
        <pre>{tab.content || 'Empty document'}</pre>
      </div>
    </div>
  );
});
ActiveTabContent.displayName = 'ActiveTabContent';

export const AppShell: React.FC<AppShellProps> = ({
  store = defaultStore,
  onOpenFile,
  onPrint,
  onOpenSettings,
  onNavigateHome,
  onFileDrop,
  onSelectRecentFile,
  onRemoveRecentFile,
  onClearRecentFiles,
  recentFiles = [],
  isRestoring = false,
  renderDocument,
  className = '',
}) => {
  const state = useTabStore(store);
  const activeTab = useActiveTab(store);
  const actions = useTabActions(store);
  const { theme, resolvedTheme, toggleTheme } = useTheme();
  const isAndroid = isAndroidRuntime();
  const [isFocusMode, setIsFocusMode] = useState(false);
  const [showFocusHint, setShowFocusHint] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isRecentsSubmenuOpen, setIsRecentsSubmenuOpen] = useState(false);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isTabSwitcherOpen, setIsTabSwitcherOpen] = useState(false);
  const [isAboutOpen, setIsAboutOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const isMenuOpenRef = useRef(isMenuOpen);
  isMenuOpenRef.current = isMenuOpen;
  const isRecentsSubmenuOpenRef = useRef(isRecentsSubmenuOpen);
  isRecentsSubmenuOpenRef.current = isRecentsSubmenuOpen;
  const focusHintTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleNavigateHome = () => {
    if (onNavigateHome) {
      onNavigateHome();
    } else {
      actions.switchTab(null);
    }
  };

  const exitFocusMode = () => {
    document.body.classList.remove('focus-mode');
    setIsFocusMode(false);
    window.dispatchEvent(new CustomEvent('focus-mode-change', { detail: false }));
  };

  useEffect(() => {
    const handleFocusChange = (e: Event) => {
      const custom = e as CustomEvent<boolean>;
      const active = custom.detail ?? document.body.classList.contains('focus-mode');
      setIsFocusMode(active);
      if (isAndroid) {
        if (focusHintTimerRef.current) {
          clearTimeout(focusHintTimerRef.current);
          focusHintTimerRef.current = null;
        }
        if (active) {
          setShowFocusHint(true);
          focusHintTimerRef.current = setTimeout(() => {
            setShowFocusHint(false);
          }, 2500);
        } else {
          setShowFocusHint(false);
        }
      }
    };
    window.addEventListener('focus-mode-change', handleFocusChange);
    return () => {
      window.removeEventListener('focus-mode-change', handleFocusChange);
      if (focusHintTimerRef.current) {
        clearTimeout(focusHintTimerRef.current);
      }
    };
  }, [isAndroid]);

  // Close 3-dot dropdown menu on outside click or Escape
  useEffect(() => {
    if (!isMenuOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsMenuOpen(false);
        setIsRecentsSubmenuOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsMenuOpen(false);
        setIsRecentsSubmenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMenuOpen]);

  // Android Back handlers: About > Tab Switcher > Drawer > Focus Mode > Navigate Home (keeping tabs & state)
  useEffect(() => {
    if (!isAndroid || !isAboutOpen) return;
    return registerBackHandler(() => {
      setIsAboutOpen(false);
      return true;
    }, 210);
  }, [isAndroid, isAboutOpen]);

  useEffect(() => {
    if (!isAndroid || !isTabSwitcherOpen) return;
    return registerBackHandler(() => {
      setIsTabSwitcherOpen(false);
      return true;
    }, 180);
  }, [isAndroid, isTabSwitcherOpen]);

  useEffect(() => {
    if (!isAndroid || !isDrawerOpen) return;
    return registerBackHandler(() => {
      setIsDrawerOpen(false);
      return true;
    }, 170);
  }, [isAndroid, isDrawerOpen]);

  useEffect(() => {
    if (!isAndroid || !isFocusMode) return;
    return registerBackHandler(() => {
      exitFocusMode();
      return true;
    }, 150);
  }, [isAndroid, isFocusMode]);

  useEffect(() => {
    if (!isAndroid) return;
    return registerBackHandler(() => {
      if (state.activeTabId !== null) {
        handleNavigateHome();
        return true;
      }
      return false;
    }, 10);
  }, [isAndroid, state.activeTabId, onNavigateHome]);

  // Only allow native Android root Back exit when on Home with no overlays active.
  useEffect(() => {
    if (!isAndroid) return;
    setRootExitAllowedCheck(() => {
      const isFocus =
        typeof document !== 'undefined' && document.body.classList.contains('focus-mode');
      return (
        state.activeTabId === null &&
        !isAboutOpen &&
        !isTabSwitcherOpen &&
        !isDrawerOpen &&
        !isFocus
      );
    });
    return () => setRootExitAllowedCheck(null);
  }, [isAndroid, state.activeTabId, isAboutOpen, isTabSwitcherOpen, isDrawerOpen]);

  const openDrawerExclusive = () => {
    setIsTabSwitcherOpen(false);
    setIsAboutOpen(false);
    setIsDrawerOpen(true);
    window.dispatchEvent(new CustomEvent('lumark:close-doc-overlays'));
  };

  const openTabSwitcherExclusive = () => {
    setIsDrawerOpen(false);
    setIsAboutOpen(false);
    setIsTabSwitcherOpen(true);
    window.dispatchEvent(new CustomEvent('lumark:close-doc-overlays'));
  };

  // Global shortcuts using robust useKeyboardShortcuts hook
  useKeyboardShortcuts([
    {
      key: 'w',
      ctrlOrMeta: true,
      allowInEditable: true,
      description: 'Close active tab',
      handler: () => {
        if (state.activeTabId) {
          actions.closeTab(state.activeTabId);
        }
      },
    },
    {
      key: 't',
      ctrlOrMeta: true,
      shift: false,
      allowInEditable: true,
      description: 'New tab / Open file in new tab',
      handler: () => {
        onOpenFile?.();
      },
    },
    {
      key: 'n',
      ctrlOrMeta: true,
      shift: false,
      allowInEditable: true,
      description: 'New tab / Open file (alias)',
      handler: () => {
        onOpenFile?.();
      },
    },
    {
      key: 'o',
      ctrlOrMeta: true,
      shift: false,
      allowInEditable: true,
      description: 'Open file dialog',
      handler: () => {
        onOpenFile?.();
      },
    },
    {
      key: 'p',
      ctrlOrMeta: true,
      shift: false,
      allowInEditable: true,
      description: 'Print document',
      handler: () => {
        onPrint?.();
      },
    },
    {
      key: 's',
      ctrlOrMeta: true,
      allowInEditable: true,
      description: 'Save document (prevent browser save-as dialog)',
      handler: () => {
        // Prevent default browser "Save Page As" in desktop app
      },
    },
    {
      key: 'h',
      ctrlOrMeta: true,
      // shift not specified to allow both Ctrl+H and Ctrl+Shift+H
      allowInEditable: false,
      description: 'Navigate to Home / Empty State',
      handler: () => {
        handleNavigateHome();
      },
    },
    {
      key: 'r',
      ctrlOrMeta: true,
      shift: false,
      allowInEditable: false,
      description: 'Toggle Recent Files menu',
      handler: () => {
        if (isMenuOpenRef.current && isRecentsSubmenuOpenRef.current) {
          setIsMenuOpen(false);
          setIsRecentsSubmenuOpen(false);
        } else {
          setIsMenuOpen(true);
          setIsRecentsSubmenuOpen(true);
        }
      },
    },
    {
      key: [',', 'Comma'],
      ctrlOrMeta: true,
      shift: false,
      allowInEditable: false,
      description: 'Open Settings modal',
      handler: () => {
        onOpenSettings?.();
      },
    },
    {
      key: 'Escape',
      allowInEditable: false,
      description: 'Exit focus mode',
      handler: () => {
        if (document.body.classList.contains('focus-mode')) {
          exitFocusMode();
        }
      },
    },
  ]);

  const hasTabs = state.tabs.length > 0;

  const handleMinimizeWindow = () => {
    try {
      Window.Minimise?.();
    } catch (err) {
      console.warn('Failed to minimize window:', err);
    }
  };

  const handleMaximizeWindow = () => {
    try {
      Window.ToggleMaximise?.();
    } catch (err) {
      console.warn('Failed to toggle maximize window:', err);
    }
  };

  const handleCloseWindow = () => {
    try {
      Window.Close?.();
    } catch (err) {
      console.warn('Failed to close window:', err);
    }
  };

  const readingTime = React.useMemo(() => {
    if (!activeTab || !activeTab.content) return '';
    const words = activeTab.content.trim().split(/\s+/).filter(Boolean).length;
    if (words === 0) return '';
    const minutes = Math.max(1, Math.ceil(words / 200));
    return `${minutes} min read`;
  }, [activeTab]);

  return (
    <DropZone
      onFilesDropped={(files) => onFileDrop?.(files)}
      className={`app-shell-root app-window ${activeTab ? 'is-reading' : 'is-home'} ${className}`.trim()}
      testId="app-shell-root"
    >
      {/* Floating Exit Button for Focus Mode (desktop only; Android uses system Back) */}
      {!isAndroid && (
        <button
          type="button"
          className="focus-exit-btn"
          id="exitFocusBtn"
          title="Exit Focus Mode (Esc)"
          onClick={exitFocusMode}
          aria-label="Exit Focus Mode"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3" />
          </svg>
          <span>Exit Focus</span>
          <kbd>Esc</kbd>
        </button>
      )}

      {isAndroid && showFocusHint && (
        <div className="android-focus-hint" role="status" aria-live="polite" data-testid="android-focus-hint">
          Press Back to leave full screen
        </div>
      )}

      {/* Top Bar Header */}
      {isAndroid ? (
        <>
          <header className="top-bar app-header app-chrome android-header android-compact-bar" role="banner">
            <div className="android-header-row-main">
              <button
                type="button"
                className="ghost-btn header-btn header-icon-btn android-menu-btn"
                onClick={openDrawerExclusive}
                aria-label="Open navigation menu"
                aria-expanded={isDrawerOpen}
                aria-controls="android-nav-drawer"
                data-testid="android-menu-btn"
              >
                <Icon name="menu" size={20} strokeWidth={2} />
              </button>

              {activeTab ? (
                <button
                  type="button"
                  className="android-header-title-btn is-reading"
                  onClick={() => window.dispatchEvent(new CustomEvent('lumark:toggle-toolbar'))}
                  aria-label={`Document: ${activeTab.filename || activeTab.displayTitle}. Tap for reading tools.`}
                  data-testid="app-brand-btn"
                >
                  <span className="android-header-title" dir="auto">
                    {activeTab.filename || activeTab.displayTitle}
                  </span>
                </button>
              ) : (
                <div className="android-header-spacer" aria-hidden="true" />
              )}

              <div className="android-header-actions">
                <button
                  type="button"
                  className="ghost-btn header-btn header-icon-btn android-tab-count-btn"
                  onClick={openTabSwitcherExclusive}
                  aria-label={`Open documents (${state.tabs.length})`}
                  aria-haspopup="dialog"
                  aria-expanded={isTabSwitcherOpen}
                  data-testid="android-tab-switcher-btn"
                >
                  <span className="android-tab-count-badge" data-testid="android-tab-count-badge">
                    {state.tabs.length}
                  </span>
                </button>

                <button
                  type="button"
                  className="ghost-btn header-btn header-icon-btn"
                  onClick={() =>
                    window.dispatchEvent(
                      new CustomEvent(activeTab ? 'lumark:toggle-search' : 'lumark:toggle-home-search')
                    )
                  }
                  aria-label={activeTab ? 'Search in document' : 'Search recent files'}
                  data-testid="android-search-btn"
                >
                  <Icon name="search" size={18} strokeWidth={2} />
                </button>

                <button
                  type="button"
                  className="ghost-btn header-btn header-icon-btn theme-toggle-btn"
                  id="topThemeBtn"
                  onClick={toggleTheme}
                  aria-label={`Theme: ${theme === 'system' ? `Auto (${resolvedTheme === 'dark' ? 'Dark' : 'Light'})` : resolvedTheme === 'dark' ? 'Dark' : 'Light'}. Tap to toggle.`}
                  data-testid="top-theme-toggle"
                  data-theme-mode={theme}
                  data-resolved-theme={resolvedTheme}
                >
                  <Icon name={resolvedTheme === 'dark' ? 'moon' : 'sun'} size={18} />
                </button>
              </div>
            </div>
          </header>

          <TabSwitcherSheet
            isOpen={isTabSwitcherOpen}
            tabs={state.tabs}
            activeTabId={state.activeTabId}
            onSelectTab={actions.switchTab}
            onCloseTab={actions.closeTab}
            onCloseAllTabs={actions.closeAllTabs}
            onReorderTab={actions.reorderTab}
            onOpenFile={onOpenFile}
            onClose={() => setIsTabSwitcherOpen(false)}
          />

          {isDrawerOpen && (
            <div
              className="android-drawer-backdrop"
              onClick={() => setIsDrawerOpen(false)}
              role="presentation"
              data-testid="android-drawer-backdrop"
            >
              <aside
                id="android-nav-drawer"
                className="android-drawer"
                role="dialog"
                aria-modal="true"
                aria-label="Navigation menu"
                onClick={(e) => e.stopPropagation()}
                data-testid="android-nav-drawer"
              >
                <div className="android-drawer-header">
                  <div className="android-drawer-brand">
                    <span className="brand-badge android-brand-badge" aria-hidden="true">
                      <AppLogo size={16} />
                    </span>
                    <span className="android-drawer-title">Lumark</span>
                  </div>
                  <button
                    type="button"
                    className="ghost-btn header-icon-btn android-drawer-close"
                    onClick={() => setIsDrawerOpen(false)}
                    aria-label="Close navigation menu"
                    data-testid="android-drawer-close"
                  >
                    <Icon name="close" size={18} />
                  </button>
                </div>

                <nav className="android-drawer-nav" aria-label="Main navigation">
                  <button
                    type="button"
                    className={`android-drawer-item ${!activeTab ? 'active' : ''}`}
                    onClick={() => {
                      setIsDrawerOpen(false);
                      handleNavigateHome();
                    }}
                    data-testid="drawer-item-home"
                  >
                    <Icon name="home" size={18} />
                    <span>Home</span>
                  </button>

                  <button
                    type="button"
                    className="android-drawer-item"
                    onClick={() => {
                      setIsDrawerOpen(false);
                      onOpenSettings?.();
                    }}
                    data-testid="drawer-item-settings"
                  >
                    <Icon name="settings" size={18} />
                    <span>Settings</span>
                  </button>

                  <button
                    type="button"
                    className="android-drawer-item"
                    onClick={() => {
                      setIsDrawerOpen(false);
                      setIsAboutOpen(true);
                    }}
                    data-testid="drawer-item-about"
                  >
                    <Icon name="info" size={18} />
                    <span>About</span>
                  </button>
                </nav>

                <div className="android-drawer-action-footer">
                  <button
                    type="button"
                    className="android-drawer-open-btn"
                    onClick={() => {
                      setIsDrawerOpen(false);
                      onOpenFile?.();
                    }}
                    aria-label="Open File"
                    data-testid="drawer-item-open-file"
                  >
                    <Icon name="folder-open" size={18} strokeWidth={2} />
                    <span>Open File</span>
                  </button>
                </div>

                <div className="android-drawer-footer">
                  <span>Version 0.1.0</span>
                </div>
              </aside>
            </div>
          )}

          <AndroidAboutSheet
            isOpen={isAboutOpen}
            onClose={() => setIsAboutOpen(false)}
          />
        </>
      ) : (
      <header className="top-bar app-header app-chrome" role="banner">
        <div className="top-bar-left">
          <button
            type="button"
            className="app-brand-btn"
            id="appBrand"
            onClick={handleNavigateHome}
            aria-label="Home"
            title="Home (Ctrl + H)"
            data-testid="app-brand-btn"
          >
            <div className="brand-badge">
              <AppLogo size={18} />
            </div>
          </button>

          {/* Render TabBar inside top-bar-left when tabs exist */}
          {hasTabs && (
            <TabBar
              tabs={state.tabs}
              activeTabId={state.activeTabId}
              onSelectTab={actions.switchTab}
              onCloseTab={actions.closeTab}
              onCloseAllTabs={actions.closeAllTabs}
              onCloseOtherTabs={actions.closeOtherTabs}
              onOpenFile={onOpenFile}
            />
          )}
        </div>

        <div className="top-bar-right header-actions">
          <button
            type="button"
            className="ghost-btn header-btn header-icon-btn theme-toggle-btn"
            id="topThemeBtn"
            onClick={toggleTheme}
            aria-label={`Theme: ${theme === 'system' ? `Auto (${resolvedTheme === 'dark' ? 'Dark' : 'Light'})` : resolvedTheme === 'dark' ? 'Dark' : 'Light'}. Click to toggle.`}
            title={`Theme: ${theme === 'system' ? `Auto (${resolvedTheme === 'dark' ? 'Dark' : 'Light'})` : resolvedTheme === 'dark' ? 'Dark' : 'Light'} (Click to toggle)`}
            data-testid="top-theme-toggle"
            data-theme-mode={theme}
            data-resolved-theme={resolvedTheme}
          >
            <Icon name={resolvedTheme === 'dark' ? 'moon' : 'sun'} size={18} />
          </button>

          <div className="header-menu-container" ref={menuRef}>
            <button
              type="button"
              className={`ghost-btn header-btn header-icon-btn ${isMenuOpen ? 'active' : ''}`}
              id="topMenuBtn"
              onClick={() => setIsMenuOpen((prev) => !prev)}
              aria-label="More actions"
              title="More actions"
              aria-haspopup="true"
              aria-expanded={isMenuOpen}
              data-testid="header-menu-btn"
            >
              <Icon name="more-horizontal" size={18} strokeWidth={2} />
            </button>

            {isMenuOpen && (
              <div
                className="header-dropdown-menu"
                role="menu"
                aria-label="Application menu"
                data-testid="header-dropdown-menu"
              >
                <button
                  type="button"
                  className="menu-item"
                  role="menuitem"
                  onClick={() => {
                    setIsMenuOpen(false);
                    onOpenFile?.();
                  }}
                  data-testid="menu-item-open"
                >
                  <div className="menu-item-left">
                    <Icon name="folder-open" size={14} />
                    <span>Open File</span>
                  </div>
                  <span className="menu-shortcut">Ctrl + O</span>
                </button>

                <button
                  type="button"
                  className="menu-item"
                  role="menuitem"
                  onClick={() => {
                    setIsMenuOpen(false);
                    handleNavigateHome();
                  }}
                  data-testid="menu-item-home"
                >
                  <div className="menu-item-left">
                    <Icon name="home" size={14} />
                    <span>Home</span>
                  </div>
                  <span className="menu-shortcut">Ctrl + H</span>
                </button>

                <button
                  type="button"
                  className="menu-item"
                  role="menuitem"
                  onClick={() => {
                    setIsMenuOpen(false);
                    onPrint?.();
                  }}
                  data-testid="menu-item-print"
                >
                  <div className="menu-item-left">
                    <Icon name="printer" size={14} />
                    <span>Print</span>
                  </div>
                  <span className="menu-shortcut">Ctrl + P</span>
                </button>

                <div className="menu-divider" role="separator" />

                <div
                  className="menu-item-wrapper"
                  onMouseEnter={() => {
                    if (!isAndroidRuntime()) {
                      setIsRecentsSubmenuOpen(true);
                    }
                  }}
                  onMouseLeave={() => {
                    if (!isAndroidRuntime()) {
                      setIsRecentsSubmenuOpen(false);
                    }
                  }}
                >
                  <button
                    type="button"
                    className={`menu-item ${isRecentsSubmenuOpen ? 'active' : ''}`}
                    role="menuitem"
                    aria-haspopup="true"
                    aria-expanded={isRecentsSubmenuOpen}
                    onClick={() => setIsRecentsSubmenuOpen((prev) => !prev)}
                    data-testid="menu-item-recents"
                  >
                    <div className="menu-item-left">
                      <Icon name="clock" size={14} />
                      <span>Recent Files</span>
                    </div>
                    <span className="menu-shortcut">Ctrl + R</span>
                  </button>

                  {isRecentsSubmenuOpen && (
                    <div
                      className="menu-submenu recents-submenu"
                      role="menu"
                      data-testid="recents-submenu"
                    >
                      <div className="submenu-header">
                        <span>Recent Files</span>
                        {recentFiles.length > 0 && (
                          <button
                            type="button"
                            className="submenu-action-btn"
                            onClick={(e) => {
                              e.stopPropagation();
                              onClearRecentFiles?.();
                            }}
                            data-testid="submenu-clear-recents"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                      {recentFiles.length === 0 ? (
                        <div className="submenu-empty">No recent documents</div>
                      ) : (
                        <div className="submenu-list">
                          {recentFiles.map((file) => (
                            <button
                              key={file.filePath}
                              type="button"
                              className="submenu-item"
                              role="menuitem"
                              onClick={() => {
                                setIsMenuOpen(false);
                                setIsRecentsSubmenuOpen(false);
                                onSelectRecentFile?.(file.filePath);
                              }}
                              data-testid={`menu-recent-${file.filename}`}
                              title={file.filePath}
                            >
                              <div className="submenu-item-text">
                                <span className="submenu-item-title">{file.filename}</span>
                                <span className="submenu-item-sub">{file.filePath}</span>
                              </div>
                              {file.exists === false && (
                                <span className="submenu-badge-missing">Missing</span>
                              )}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  className="menu-item"
                  role="menuitem"
                  onClick={() => {
                    setIsMenuOpen(false);
                    onOpenSettings?.();
                  }}
                  data-testid="menu-item-preferences"
                >
                  <div className="menu-item-left">
                    <Icon name="settings" size={14} />
                    <span>Preferences</span>
                  </div>
                  <span className="menu-shortcut">Ctrl + ,</span>
                </button>
              </div>
            )}
          </div>

          <div className="window-controls-divider" aria-hidden="true" />

          <div
            className="window-controls"
            data-testid="window-controls"
            role="group"
            aria-label="Window Controls"
          >
            <button
              type="button"
              className="window-control-btn window-minimize-btn"
              id="windowMinimizeBtn"
              onClick={handleMinimizeWindow}
              aria-label="Minimize Window"
              title="Minimize Window"
              data-testid="window-minimize-btn"
            >
              <Icon name="minus" size={13} strokeWidth={2.2} />
            </button>

            <button
              type="button"
              className="window-control-btn window-maximize-btn"
              id="windowMaximizeBtn"
              onClick={handleMaximizeWindow}
              aria-label="Maximize / Restore Window"
              title="Maximize / Restore Window"
              data-testid="window-maximize-btn"
            >
              <Icon name="maximize" size={12} strokeWidth={2} />
            </button>

            <button
              type="button"
              className="window-control-btn window-close-btn"
              id="windowCloseBtn"
              onClick={handleCloseWindow}
              aria-label="Close Window"
              title="Close Window"
              data-testid="window-close-btn"
            >
              <Icon name="close" size={13} strokeWidth={2.2} />
            </button>
          </div>
        </div>
      </header>
      )}

      {/* Main Viewport Container */}
      <main className="app-viewport main-stage" role="main">
        {!hasTabs || !activeTab ? (
          isRestoring && isAndroid ? (
            <div
              className="android-startup-surface"
              aria-busy="true"
              aria-label="Restoring session"
              data-testid="android-startup-surface"
            />
          ) : isAndroid ? (
            <AndroidHomeView
              onOpenFile={onOpenFile}
              onSelectRecentFile={onSelectRecentFile}
              onRemoveRecentFile={onRemoveRecentFile}
              onClearRecentFiles={onClearRecentFiles}
              recentFiles={recentFiles}
            />
          ) : (
            <EmptyState
              onOpenFile={onOpenFile}
              onFileDrop={onFileDrop}
              onSelectRecentFile={onSelectRecentFile}
              onRemoveRecentFile={onRemoveRecentFile}
              onClearRecentFiles={onClearRecentFiles}
              recentFiles={recentFiles}
            />
          )
        ) : (
          <TabErrorBoundary
            tabId={activeTab.id}
            tabTitle={activeTab.displayTitle}
            onCloseTab={() => actions.closeTab(activeTab.id)}
          >
            <ActiveTabContent tab={activeTab} renderDocument={renderDocument} />
          </TabErrorBoundary>
        )}
      </main>

      {/* Status Bar (hidden on Android Home and while reading to maximize viewport space) */}
      {!isAndroid && (
        <footer className="status-bar app-status-bar app-chrome" role="status">
          <div className="status-left">
            <span>
              {activeTab
                ? isAndroid
                  ? activeTab.filename || activeTab.displayTitle
                  : activeTab.filePath
                : 'Ready'}
            </span>
          </div>
          <div className="status-center" />
          <div className="status-right">
            {readingTime && <span className="status-reading-time">{readingTime}</span>}
          </div>
        </footer>
      )}
    </DropZone>
  );
};
