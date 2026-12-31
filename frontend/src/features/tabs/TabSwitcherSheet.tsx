import React, { useCallback, useEffect, useRef, useState } from 'react';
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
  onReorderTab?: (fromIndex: number, toIndex: number) => void;
  onOpenFile?: () => void;
  onClose: () => void;
}

const LONG_PRESS_DELAY_MS = 350;
const SCROLL_CANCEL_THRESHOLD_PX = 10;

/**
 * Android-only Claude-inspired Tab Switcher bottom sheet.
 * Displays all open documents with full filenames, active indicator,
 * per-tab close button, Close All action, long-press drag-and-drop reordering,
 * and Open File CTA.
 */
export const TabSwitcherSheet: React.FC<TabSwitcherSheetProps> = ({
  isOpen,
  tabs,
  activeTabId,
  onSelectTab,
  onCloseTab,
  onCloseAllTabs,
  onReorderTab,
  onOpenFile,
  onClose,
}) => {
  const sheet = useExpandableSheet({ isOpen, onDismiss: onClose });
  const listRef = useRef<HTMLDivElement | null>(null);
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const touchOriginRef = useRef<{ index: number; startX: number; startY: number } | null>(null);
  const suppressClickRef = useRef(false);

  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null);

  const clearLongPressTimer = useCallback(() => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  }, []);

  const resetDragState = useCallback(() => {
    clearLongPressTimer();
    touchOriginRef.current = null;
    setDragIndex(null);
    setDropIndex(null);
  }, [clearLongPressTimer]);

  useEffect(() => {
    if (!isOpen) {
      resetDragState();
      suppressClickRef.current = false;
    }
    return () => {
      clearLongPressTimer();
    };
  }, [isOpen, resetDragState, clearLongPressTimer]);

  const computeDropIndex = useCallback((clientY: number, fallbackIndex: number): number => {
    const container = listRef.current;
    if (!container) return fallbackIndex;
    const rows = Array.from(container.querySelectorAll<HTMLElement>('.tab-switcher-row'));
    if (rows.length === 0) return fallbackIndex;

    for (let i = 0; i < rows.length; i += 1) {
      const rect = rows[i].getBoundingClientRect();
      const midY = rect.top + rect.height / 2;
      if (clientY < midY) {
        return i;
      }
    }
    return rows.length - 1;
  }, []);

  const handleRowTouchStart = useCallback(
    (index: number, e: React.TouchEvent<HTMLButtonElement>) => {
      if (!onReorderTab || tabs.length < 2) return;
      const touch = e.touches[0];
      if (!touch) return;

      clearLongPressTimer();
      suppressClickRef.current = false;
      touchOriginRef.current = {
        index,
        startX: touch.clientX,
        startY: touch.clientY,
      };

      longPressTimerRef.current = setTimeout(() => {
        longPressTimerRef.current = null;
        if (!touchOriginRef.current) return;
        suppressClickRef.current = true;
        setDragIndex(index);
        setDropIndex(index);
      }, LONG_PRESS_DELAY_MS);
    },
    [onReorderTab, tabs.length, clearLongPressTimer]
  );

  const handleRowTouchMove = useCallback(
    (e: React.TouchEvent<HTMLButtonElement>) => {
      const touch = e.touches[0];
      if (!touch) return;

      if (dragIndex !== null) {
        // Active reorder drag: prevent scroll and update target drop indicator.
        if (e.cancelable) e.preventDefault();
        const nextDrop = computeDropIndex(touch.clientY, dragIndex);
        setDropIndex(nextDrop);
        return;
      }

      const origin = touchOriginRef.current;
      if (!origin) return;
      const deltaX = Math.abs(touch.clientX - origin.startX);
      const deltaY = Math.abs(touch.clientY - origin.startY);
      if (deltaX > SCROLL_CANCEL_THRESHOLD_PX || deltaY > SCROLL_CANCEL_THRESHOLD_PX) {
        // Ordinary scroll movement cancels pending long-press drag.
        clearLongPressTimer();
        touchOriginRef.current = null;
      }
    },
    [dragIndex, computeDropIndex, clearLongPressTimer]
  );

  const handleRowTouchEnd = useCallback(() => {
    clearLongPressTimer();
    const fromIdx = dragIndex;
    const toIdx = dropIndex;

    if (fromIdx !== null && toIdx !== null && fromIdx !== toIdx && onReorderTab) {
      onReorderTab(fromIdx, toIdx);
    }

    touchOriginRef.current = null;
    setDragIndex(null);
    setDropIndex(null);

    if (suppressClickRef.current) {
      setTimeout(() => {
        suppressClickRef.current = false;
      }, 0);
    }
  }, [clearLongPressTimer, dragIndex, dropIndex, onReorderTab]);

  const handleRowKeyDown = useCallback(
    (index: number, e: React.KeyboardEvent<HTMLButtonElement>) => {
      if (!onReorderTab || !e.altKey || tabs.length < 2) return;
      if (e.key === 'ArrowUp' && index > 0) {
        e.preventDefault();
        onReorderTab(index, index - 1);
      } else if (e.key === 'ArrowDown' && index < tabs.length - 1) {
        e.preventDefault();
        onReorderTab(index, index + 1);
      }
    },
    [onReorderTab, tabs.length]
  );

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

        <div
          ref={listRef}
          className={`tab-switcher-list ${dragIndex !== null ? 'is-reordering' : ''}`}
          role="list"
          data-testid="tab-switcher-list"
        >
          {tabs.length === 0 ? (
            <div className="tab-switcher-empty" data-testid="tab-switcher-empty">
              No open documents
            </div>
          ) : (
            tabs.map((tab, index) => {
              const isActive = tab.id === activeTabId;
              const isDragging = dragIndex === index;
              const isDropBefore =
                dragIndex !== null && dropIndex === index && index < dragIndex;
              const isDropAfter =
                dragIndex !== null && dropIndex === index && index > dragIndex;
              const title = tab.filename || tab.displayTitle;
              return (
                <div
                  key={tab.id}
                  className={[
                    'tab-switcher-row',
                    isActive ? 'is-active' : '',
                    isDragging ? 'is-dragging' : '',
                    isDropBefore ? 'is-drop-before' : '',
                    isDropAfter ? 'is-drop-after' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  role="listitem"
                  data-testid={`tab-switcher-row-${tab.id}`}
                  data-active={isActive ? 'true' : 'false'}
                  data-dragging={isDragging ? 'true' : 'false'}
                  data-index={index}
                >
                  <button
                    type="button"
                    className="tab-switcher-row-main"
                    onClick={() => {
                      if (suppressClickRef.current || dragIndex !== null) {
                        suppressClickRef.current = false;
                        return;
                      }
                      onSelectTab(tab.id);
                      onClose();
                    }}
                    onTouchStart={(e) => handleRowTouchStart(index, e)}
                    onTouchMove={handleRowTouchMove}
                    onTouchEnd={handleRowTouchEnd}
                    onTouchCancel={resetDragState}
                    onKeyDown={(e) => handleRowKeyDown(index, e)}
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
