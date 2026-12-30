import React from 'react';
import { AppLogo } from '../../components/AppLogo';
import { Icon } from '../../components/Icon';
import { RecentFileItem } from './EmptyState';
import './empty-state.css';

export interface AndroidHomeViewProps {
  onOpenFile?: () => void;
  onSelectRecentFile?: (filePath: string) => void;
  onRemoveRecentFile?: (filePath: string) => void;
  onClearRecentFiles?: () => void;
  recentFiles?: RecentFileItem[];
  className?: string;
}

/**
 * Formats an optional last-opened timestamp into a concise, human-readable label.
 * Returns null when no valid timestamp is provided.
 */
function formatLastOpened(value?: string | number): string | null {
  if (value === undefined || value === null || value === '') return null;
  const date = typeof value === 'number' ? new Date(value) : new Date(value);
  if (Number.isNaN(date.getTime())) return null;

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfDate = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const diffDays = Math.round((startOfToday - startOfDate) / (24 * 60 * 60 * 1000));

  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  if (diffDays > 1 && diffDays < 7) return `${diffDays} days ago`;

  const sameYear = date.getFullYear() === now.getFullYear();
  try {
    return date.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      ...(sameYear ? {} : { year: 'numeric' }),
    });
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

/**
 * Minimal, Android-only Home screen (P3.1.4).
 * Displays only: centered Lumark icon and brand name, scrollable Recent Files list,
 * and a prominent bottom-anchored Open File action (respecting safe-area insets).
 */
export const AndroidHomeView: React.FC<AndroidHomeViewProps> = ({
  onOpenFile,
  onSelectRecentFile,
  onRemoveRecentFile,
  onClearRecentFiles,
  recentFiles = [],
  className = '',
}) => {
  return (
    <div
      className={`android-home-container ${className}`.trim()}
      role="region"
      aria-label="Home - no document open"
      data-testid="home-view"
    >
      {/* A. Fixed Centered Brand Header */}
      <header className="android-home-brand" data-testid="android-home-brand">
        <span className="brand-badge android-home-logo" aria-hidden="true">
          <AppLogo size={34} />
        </span>
        <h1 className="android-home-brand-name">Lumark</h1>
      </header>

      {/* B. Recent Files Section (only this list scrolls) */}
      <section
        className="android-home-recents"
        aria-labelledby="androidRecentHeading"
        data-testid="android-home-recents"
      >
        <div className="android-home-recents-header">
          <h2 className="android-home-recents-title" id="androidRecentHeading">
            Recent Files
          </h2>
          {recentFiles.length > 0 && onClearRecentFiles && (
            <button
              type="button"
              className="android-home-clear-btn"
              onClick={onClearRecentFiles}
              data-testid="empty-clear-recents-btn"
              aria-label="Clear all recent files"
            >
              Clear All
            </button>
          )}
        </div>

        <div className="android-home-recents-scroll" data-testid="android-home-scroll">
          {recentFiles.length > 0 ? (
            <ul className="android-home-recents-list" role="list">
              {recentFiles.map((file) => {
                const lastOpenedLabel = formatLastOpened(file.lastOpenedAt ?? file.lastOpened);
                const isMissing = file.exists === false;

                return (
                  <li
                    key={file.filePath}
                    className={`android-home-recent-item ${isMissing ? 'is-missing' : ''}`}
                    role="button"
                    tabIndex={0}
                    onClick={() => onSelectRecentFile?.(file.filePath)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectRecentFile?.(file.filePath);
                      }
                    }}
                    aria-label={`Open recent file: ${file.filename}`}
                    data-testid={`empty-recent-item-${file.filename}`}
                  >
                    <div className="android-home-recent-text">
                      <span className="android-home-recent-name" dir="auto">
                        {file.filename}
                      </span>
                      {(lastOpenedLabel || isMissing) && (
                        <div className="android-home-recent-meta">
                          {isMissing && (
                            <span
                              className="android-home-missing-badge"
                              data-testid="empty-missing-badge"
                            >
                              Missing on disk
                            </span>
                          )}
                          {lastOpenedLabel && (
                            <span className="android-home-recent-date">{lastOpenedLabel}</span>
                          )}
                        </div>
                      )}
                    </div>

                    {onRemoveRecentFile && (
                      <button
                        type="button"
                        className="android-home-recent-remove"
                        onClick={(e) => {
                          e.stopPropagation();
                          onRemoveRecentFile(file.filePath);
                        }}
                        aria-label={`Remove ${file.filename} from recents`}
                        data-testid={`empty-remove-recent-${file.filename}`}
                      >
                        <Icon name="close" size={16} strokeWidth={2} />
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="android-home-no-recents" data-testid="android-no-recents">
              No recent files
            </p>
          )}
        </div>
      </section>

      {/* C. Bottom-Anchored Primary Open File Action */}
      <div className="android-home-footer" data-testid="android-home-footer">
        <button
          type="button"
          className="android-home-open-btn"
          onClick={onOpenFile}
          aria-label="Open Markdown file"
          data-testid="android-home-open-btn"
        >
          <Icon name="folder-open" size={18} strokeWidth={2} />
          <span>Open File</span>
        </button>
      </div>
    </div>
  );
};
