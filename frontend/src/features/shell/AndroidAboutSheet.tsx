import React, { useEffect, useRef, useState } from 'react';
import { Browser } from '@wailsio/runtime';
import { AppLogo } from '../../components/AppLogo';
import { Icon, IconName } from '../../components/Icon';

export interface AndroidAboutSheetProps {
  isOpen: boolean;
  onClose: () => void;
}

const SHEET_CLOSE_DURATION_MS = 180;
const PUBLISHER_NAME = 'vibeversa';
const PUBLISHER_URL = 'https://github.com/vibeversa/Lumark';

const CAPABILITIES: ReadonlyArray<{ icon: IconName; label: string }> = [
  { icon: 'book-open', label: 'Focused Markdown reading' },
  { icon: 'file', label: 'Multiple document tabs' },
  { icon: 'outline', label: 'Document navigation with Table of Contents' },
  { icon: 'search', label: 'Fast in-document search' },
  { icon: 'settings', label: 'Customizable reading experience' },
  { icon: 'folder-open', label: 'Local document access' },
];

/**
 * Android-only non-expandable About bottom sheet.
 * Presents product identity, tagline, description, capabilities, publisher link,
 * and version with rounded top corners, safe-area padding, scrollable body,
 * and close/backdrop/Back dismissal.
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

  const handleOpenPublisher = () => {
    try {
      const result = Browser?.OpenURL?.(PUBLISHER_URL);
      if (result && typeof (result as Promise<void>).catch === 'function') {
        (result as Promise<void>).catch(() => {
          window.open?.(PUBLISHER_URL, '_blank', 'noopener,noreferrer');
        });
      }
    } catch {
      window.open?.(PUBLISHER_URL, '_blank', 'noopener,noreferrer');
    }
  };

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
          {/* 1 & 2. Prominent Identity + Tagline */}
          <div className="android-about-hero">
            <span className="brand-badge android-about-logo" aria-hidden="true">
              <AppLogo size={28} />
            </span>
            <div className="android-about-identity-text">
              <div className="android-about-name">Lumark</div>
              <p className="android-about-tagline">
                Your space for focused Markdown reading.
              </p>
            </div>
          </div>

          {/* 3. Concise Product Description */}
          <div className="android-about-description-block">
            <p className="android-about-desc">
              Lumark is a clean, thoughtfully designed Markdown reader that makes reading and navigating documents feel effortless. Open your documents, move between files with tabs, explore long documents through the table of contents, and customize the reading experience to suit your preferences.
            </p>
            <p className="android-about-privacy">
              Your documents stay on your device.
            </p>
          </div>

          {/* 4. Capabilities Section */}
          <section className="android-about-section" aria-labelledby="android-about-capabilities-heading">
            <h3 id="android-about-capabilities-heading" className="android-about-section-label">
              Capabilities
            </h3>
            <ul className="android-about-capabilities" role="list" data-testid="android-about-capabilities">
              {CAPABILITIES.map(({ icon, label }) => (
                <li key={label} className="android-about-capability-item">
                  <span className="android-about-capability-icon" aria-hidden="true">
                    <Icon name={icon} size={15} />
                  </span>
                  <span className="android-about-capability-label">{label}</span>
                </li>
              ))}
            </ul>
          </section>

          {/* 5. Distinct Publisher Section */}
          <section className="android-about-section android-about-publisher-section" aria-labelledby="android-about-publisher-heading">
            <span id="android-about-publisher-heading" className="android-about-section-label">
              Publisher
            </span>
            <button
              type="button"
              className="android-about-publisher-link"
              onClick={handleOpenPublisher}
              aria-label={`Open ${PUBLISHER_NAME} on GitHub`}
              data-testid="android-about-publisher-link"
            >
              <span className="android-about-publisher-name">{PUBLISHER_NAME}</span>
              <span className="android-about-publisher-url">github.com/vibeversa/Lumark</span>
            </button>
          </section>

          {/* 6. Version Metadata */}
          <div className="android-about-meta-row">
            <span className="android-about-version">Version 0.1.0</span>
          </div>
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
