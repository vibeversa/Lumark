import React, { useEffect, useRef, useState } from 'react';
import { AppLogo } from '../../components/AppLogo';
import { Icon } from '../../components/Icon';

export interface AndroidAboutSheetProps {
  isOpen: boolean;
  onClose: () => void;
}

const SHEET_CLOSE_DURATION_MS = 180;

/**
 * Android-only non-expandable About bottom sheet.
 * Presents informational copy with rounded top corners, safe-area padding,
 * scrollable body for compact screens, and close/backdrop/Back dismissal.
 */
export const AndroidAboutSheet: React.FC<AndroidAboutSheetProps> = ({ isOpen, onClose }) => {
  const [shouldRender, setShouldRender] = useState(isOpen);
  const [isVisible, setIsVisible] = useState(isOpen);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }

    if (isOpen) {
      setShouldRender(true);
      const rafId = requestAnimationFrame(() => {
        setIsVisible(true);
      });
      return () => cancelAnimationFrame(rafId);
    }

    if (shouldRender) {
      setIsVisible(false);
      closeTimerRef.current = setTimeout(() => {
        setShouldRender(false);
        closeTimerRef.current = null;
      }, SHEET_CLOSE_DURATION_MS);
    }

    return () => {
      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    };
  }, [isOpen, shouldRender]);

  if (!shouldRender) return null;

  return (
    <div
      className={`android-about-backdrop ${isVisible ? 'is-open' : ''}`}
      onClick={onClose}
      role="presentation"
      data-testid="android-about-backdrop"
      data-open={isVisible ? 'true' : 'false'}
    >
      <div
        className={`android-about-modal ${isVisible ? 'is-open' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="android-about-title"
        onClick={(e) => e.stopPropagation()}
        data-testid="android-about-modal"
      >
        <div className="android-about-sheet-header">
          <div className="android-about-title-group">
            <div className="header-icon-badge android-about-title-icon" aria-hidden="true">
              <Icon name="info" size={16} />
            </div>
            <h2 id="android-about-title" className="android-about-sheet-title">
              About
            </h2>
          </div>
          <button
            type="button"
            className="android-about-dismiss-btn"
            onClick={onClose}
            aria-label="Close about"
            data-testid="android-about-dismiss"
          >
            <Icon name="close" size={18} />
          </button>
        </div>

        <div className="android-about-body" dir="auto" data-testid="android-about-body">
          <div className="android-about-identity">
            <span className="brand-badge android-about-logo" aria-hidden="true">
              <AppLogo size={24} />
            </span>
            <div className="android-about-identity-text">
              <div className="android-about-name">Lumark</div>
              <span className="android-about-version">Version 0.1.0</span>
            </div>
          </div>

          <p className="android-about-lead">
            A clean and focused Markdown reader.
          </p>

          <p className="android-about-desc">
            Open and read your Markdown documents with a distraction-free interface. Organize your reading with tabs, navigate documents using the table of contents, search within files, and customize your reading experience with flexible display settings.
          </p>

          <p className="android-about-privacy">
            Your documents stay on your device.
          </p>
        </div>

        <div className="android-about-footer">
          <button
            type="button"
            className="android-about-close-btn"
            onClick={onClose}
            data-testid="android-about-close-btn"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
