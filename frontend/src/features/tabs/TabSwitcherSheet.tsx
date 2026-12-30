import React from 'react';
import { TabItem } from './types';
import { Icon } from '../../components/Icon';
import { useExpandableSheet } from '../../utils/useExpandableSheet';
import './tabs.css';

export interface TabSwitcherSheetProps {
  isOpen: boolean;
  tabs: TabItem[];
  activeTabId: string | null;
  onSelectTab: (tabId: string) => void;
  onCloseTab: (tabId: string) => void;
  onCloseAllTabs: () => void;
  onOpenFile?: () => void;
  onClose: () => void;
}

/**
 * Android-only Claude-inspired Tab Switcher bottom sheet.
 * Displays all open documents with full filenames, active indicator,
 * per-tab close button, Close All action, and Open File CTA.
 */
export const TabSwitcherSheet: React.FC<TabSwitcherSheetProps> = ({
  isOpen,
  tabs,
  activeTabId,
  onSelectTab,
  onCloseTab,
  onCloseAllTabs,
  onOpenFile,
  onClose,
}) => {
  const sheet = useExpandableSheet({ isOpen, onDismiss: onClose });

  if (!isOpen) return null;

  return (
    <div
      className="tab-switcher-backdrop"
      onClick={onClose}
      role="presentation"
      data-testid="tab-switcher-backdrop"
    >
      <div
        className={`tab-switcher-sheet ${sheet.isExpanded ? 'is-expanded' : ''}`}
        style={sheet.sheetStyle}
        role="dialog"
        aria-modal="true"
        aria-label="Open documents"
        onClick={(e) => e.stopPropagation()}
        data-testid="tab-switcher-sheet"
        data-expanded={sheet.isExpanded ? 'true' : 'false'}
      >
        <div
          className="tab-switcher-drag-header"
          {...sheet.handleProps}
          onDoubleClick={sheet.toggleExpanded}
          data-testid="tab-switcher-drag-handle"
        >
          <div className="tab-switcher-drag-zone">
            <div className="tab-switcher-handle" aria-hidden="true" />
          </div>

          <div className="tab-switcher-header">
            <div className="tab-switcher-title-group">
              <h2 className="tab-switcher-title">
                Open documents
                <span className="tab-switcher-count" data-testid="tab-switcher-count">
                  {tabs.length}
                </span>
              </h2>
            </div>

            <div className="tab-switcher-header-actions">
              {tabs.length > 0 && (
                <button
                  type="button"
                  className="tab-switcher-close-all-btn"
                  onClick={() => {
                    onCloseAllTabs();
                    onClose();
                  }}
                  data-testid="tab-switcher-close-all"
                >
                  Close all
                </button>
              )}
              <button
                type="button"
                className="tab-switcher-dismiss-btn"
                onClick={onClose}
                aria-label="Close open documents"
                data-testid="tab-switcher-dismiss"
              >
                <Icon name="close" size={18} />
              </button>
            </div>
          </div>
        </div>

        <div className="tab-switcher-list" role="list" data-testid="tab-switcher-list">
          {tabs.length === 0 ? (
            <div className="tab-switcher-empty" data-testid="tab-switcher-empty">
              No open documents
            </div>
          ) : (
            tabs.map((tab) => {
              const isActive = tab.id === activeTabId;
              const title = tab.filename || tab.displayTitle;
              return (
                <div
                  key={tab.id}
                  className={`tab-switcher-row ${isActive ? 'is-active' : ''}`}
                  role="listitem"
                  data-testid={`tab-switcher-row-${tab.id}`}
                  data-active={isActive ? 'true' : 'false'}
                >
                  <button
                    type="button"
                    className="tab-switcher-row-main"
                    onClick={() => {
                      onSelectTab(tab.id);
                      onClose();
                    }}
                    aria-current={isActive ? 'true' : undefined}
                    data-testid={`tab-switcher-select-${tab.id}`}
                  >
                    <span className="tab-switcher-row-icon" aria-hidden="true">
                      <Icon name="file" size={16} />
                    </span>
                    <span className="tab-switcher-row-text">
                      <span className="tab-switcher-row-title" dir="auto">
                        {title}
                      </span>
                      {(tab.status === 'missing' || tab.status === 'error') && (
                        <span className={`tab-status-badge badge-${tab.status}`}>
                          {tab.status === 'missing' ? 'Missing' : 'Error'}
                        </span>
                      )}
                    </span>
                  </button>

                  <button
                    type="button"
                    className="tab-switcher-row-close"
                    onClick={(e) => {
                      e.stopPropagation();
                      onCloseTab(tab.id);
                    }}
                    aria-label={`Close ${title}`}
                    data-testid={`tab-switcher-close-${tab.id}`}
                  >
                    <Icon name="close" size={16} />
                  </button>
                </div>
              );
            })
          )}
        </div>

        <div className="tab-switcher-footer">
          <button
            type="button"
            className="tab-switcher-open-btn"
            onClick={() => {
              onClose();
              onOpenFile?.();
            }}
            data-testid="tab-switcher-open-file"
          >
            <Icon name="folder-open" size={16} strokeWidth={2} />
            <span>Open File</span>
          </button>
        </div>
      </div>
    </div>
  );
};
