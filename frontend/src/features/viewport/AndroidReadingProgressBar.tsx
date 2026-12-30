import React from 'react';
import { useReadingProgress } from './readingProgress';
import './reading-scrollbar.css';

export interface AndroidReadingProgressBarProps {
  viewportRef: React.RefObject<HTMLElement | null>;
  contentKey?: string | number;
  keyboardOffsetPx?: number;
}

/**
 * Android-only thin horizontal reading progress indicator pinned to the
 * bottom edge of the document reading area (replaces desktop ReadingScrollbar).
 */
export const AndroidReadingProgressBar: React.FC<AndroidReadingProgressBarProps> = ({
  viewportRef,
  contentKey,
  keyboardOffsetPx = 0,
}) => {
  const { progress, ratio, hasOverflow } = useReadingProgress(viewportRef, contentKey);

  return (
    <div
      className={`android-reading-progress-track${hasOverflow ? ' is-scrollable' : ''}`}
      data-testid="android-reading-progress"
      data-has-overflow={hasOverflow ? 'true' : 'false'}
      data-progress={progress}
      style={keyboardOffsetPx > 0 ? { bottom: `${keyboardOffsetPx}px` } : undefined}
      role="progressbar"
      aria-label="Reading progress"
      aria-valuenow={progress}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-hidden={!hasOverflow}
    >
      <div
        className="android-reading-progress-fill"
        data-testid="android-reading-progress-fill"
        style={{ transform: `scaleX(${ratio})` }}
      />
    </div>
  );
};
