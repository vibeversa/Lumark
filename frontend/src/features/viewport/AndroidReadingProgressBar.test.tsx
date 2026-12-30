import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act, fireEvent } from '@testing-library/react';
import React, { useRef } from 'react';
import { AndroidReadingProgressBar } from './AndroidReadingProgressBar';
import { calculateReadingProgress } from './readingProgress';
import { MarkdownViewer } from '../rendering/MarkdownViewer';
import { AppShell } from '../shell/AppShell';
import { TabStore } from '../tabs/tabStore';

function setAndroidRuntime(enabled: boolean) {
  if (enabled) {
    document.documentElement.classList.add('android-runtime');
    (window as unknown as { _wails?: { environment: { OS: string } } })._wails = {
      environment: { OS: 'android' },
    };
  } else {
    document.documentElement.classList.remove('android-runtime');
    delete (window as unknown as { _wails?: { environment: { OS: string } } })._wails;
  }
}

describe('calculateReadingProgress', () => {
  it('returns zero progress for null or non-overflowing elements', () => {
    expect(calculateReadingProgress(null)).toEqual({
      progress: 0,
      ratio: 0,
      hasOverflow: false,
    });
    expect(calculateReadingProgress({ scrollTop: 0, scrollHeight: 500, clientHeight: 500 })).toEqual({
      progress: 0,
      ratio: 0,
      hasOverflow: false,
    });
    expect(calculateReadingProgress({ scrollTop: 0, scrollHeight: 300, clientHeight: 500 })).toEqual({
      progress: 0,
      ratio: 0,
      hasOverflow: false,
    });
  });

  it('computes accurate top, middle, bottom, and clamped values', () => {
    expect(calculateReadingProgress({ scrollTop: 0, scrollHeight: 1500, clientHeight: 500 })).toEqual({
      progress: 0,
      ratio: 0,
      hasOverflow: true,
    });
    expect(calculateReadingProgress({ scrollTop: 500, scrollHeight: 1500, clientHeight: 500 })).toEqual({
      progress: 50,
      ratio: 0.5,
      hasOverflow: true,
    });
    expect(calculateReadingProgress({ scrollTop: 1000, scrollHeight: 1500, clientHeight: 500 })).toEqual({
      progress: 100,
      ratio: 1,
      hasOverflow: true,
    });
    expect(calculateReadingProgress({ scrollTop: 1200, scrollHeight: 1500, clientHeight: 500 })).toEqual({
      progress: 100,
      ratio: 1,
      hasOverflow: true,
    });
    expect(calculateReadingProgress({ scrollTop: -20, scrollHeight: 1500, clientHeight: 500 })).toEqual({
      progress: 0,
      ratio: 0,
      hasOverflow: true,
    });
  });
});

describe('AndroidReadingProgressBar', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    setAndroidRuntime(true);
  });

  afterEach(() => {
    setAndroidRuntime(false);
  });

  const TestWrapper: React.FC<{
    scrollHeight?: number;
    clientHeight?: number;
    scrollTop?: number;
    contentKey?: string | number;
    keyboardOffsetPx?: number;
    onElReady?: (el: HTMLDivElement) => void;
  }> = ({
    scrollHeight = 1500,
    clientHeight = 500,
    scrollTop = 0,
    contentKey = 'doc-1',
    keyboardOffsetPx = 0,
    onElReady,
  }) => {
    const viewportRef = useRef<HTMLDivElement | null>(null);

    return (
      <div style={{ position: 'relative', height: '500px' }}>
        <div
          ref={(el) => {
            if (el) {
              Object.defineProperty(el, 'scrollHeight', { value: scrollHeight, configurable: true });
              Object.defineProperty(el, 'clientHeight', { value: clientHeight, configurable: true });
              Object.defineProperty(el, 'scrollTop', { value: scrollTop, writable: true, configurable: true });
              onElReady?.(el);
            }
            viewportRef.current = el;
          }}
          data-testid="mock-scroll-container"
        />
        <AndroidReadingProgressBar
          viewportRef={viewportRef}
          contentKey={contentKey}
          keyboardOffsetPx={keyboardOffsetPx}
        />
      </div>
    );
  };

  it('shows 0%, 50%, and 100% progress accurately', () => {
    const { rerender } = render(<TestWrapper scrollHeight={1500} clientHeight={500} scrollTop={0} />);
    let track = screen.getByTestId('android-reading-progress');
    let fill = screen.getByTestId('android-reading-progress-fill');
    expect(track).toHaveAttribute('role', 'progressbar');
    expect(track).toHaveAttribute('aria-valuenow', '0');
    expect(track).toHaveAttribute('data-has-overflow', 'true');
    expect(track).toHaveClass('is-scrollable');
    expect(fill).toHaveStyle({ transform: 'scaleX(0)' });

    rerender(<TestWrapper scrollHeight={1500} clientHeight={500} scrollTop={500} contentKey="doc-mid" />);
    track = screen.getByTestId('android-reading-progress');
    fill = screen.getByTestId('android-reading-progress-fill');
    expect(track).toHaveAttribute('aria-valuenow', '50');
    expect(fill).toHaveStyle({ transform: 'scaleX(0.5)' });

    rerender(<TestWrapper scrollHeight={1500} clientHeight={500} scrollTop={1000} contentKey="doc-end" />);
    track = screen.getByTestId('android-reading-progress');
    fill = screen.getByTestId('android-reading-progress-fill');
    expect(track).toHaveAttribute('aria-valuenow', '100');
    expect(fill).toHaveStyle({ transform: 'scaleX(1)' });
  });

  it('hides indicator cleanly for short or empty documents with no overflow', () => {
    render(<TestWrapper scrollHeight={400} clientHeight={500} scrollTop={0} />);
    const track = screen.getByTestId('android-reading-progress');
    const fill = screen.getByTestId('android-reading-progress-fill');
    expect(track).toHaveAttribute('data-has-overflow', 'false');
    expect(track).toHaveAttribute('aria-hidden', 'true');
    expect(track).not.toHaveClass('is-scrollable');
    expect(fill).toHaveStyle({ transform: 'scaleX(0)' });
  });

  it('updates progress after programmatic scrolling', () => {
    let scrollEl: HTMLDivElement | null = null;
    render(
      <TestWrapper
        scrollHeight={2000}
        clientHeight={500}
        scrollTop={0}
        onElReady={(el) => {
          scrollEl = el;
        }}
      />
    );

    expect(screen.getByTestId('android-reading-progress')).toHaveAttribute('aria-valuenow', '0');

    act(() => {
      if (scrollEl) {
        scrollEl.scrollTop = 750;
        fireEvent.scroll(scrollEl);
      }
    });

    expect(screen.getByTestId('android-reading-progress')).toHaveAttribute('aria-valuenow', '50');
    expect(screen.getByTestId('android-reading-progress-fill')).toHaveStyle({ transform: 'scaleX(0.5)' });
  });

  it('recomputes progress when document content changes', () => {
    const { rerender } = render(
      <TestWrapper scrollHeight={2000} clientHeight={500} scrollTop={500} contentKey="doc-a" />
    );
    expect(screen.getByTestId('android-reading-progress')).toHaveAttribute('aria-valuenow', '33');

    rerender(
      <TestWrapper scrollHeight={1000} clientHeight={500} scrollTop={500} contentKey="doc-b" />
    );
    expect(screen.getByTestId('android-reading-progress')).toHaveAttribute('aria-valuenow', '100');

    rerender(
      <TestWrapper scrollHeight={400} clientHeight={500} scrollTop={0} contentKey="doc-empty" />
    );
    expect(screen.getByTestId('android-reading-progress')).toHaveAttribute('data-has-overflow', 'false');
    expect(screen.getByTestId('android-reading-progress')).toHaveAttribute('aria-valuenow', '0');
  });

  it('shifts upward above the soft keyboard when keyboardOffsetPx > 0', () => {
    const { rerender } = render(<TestWrapper keyboardOffsetPx={0} />);
    expect(screen.getByTestId('android-reading-progress').style.bottom).toBe('');

    rerender(<TestWrapper keyboardOffsetPx={280} />);
    expect(screen.getByTestId('android-reading-progress')).toHaveStyle({ bottom: '280px' });
  });

  it('renders only on Android in MarkdownViewer and keeps desktop ReadingScrollbar unchanged', () => {
    setAndroidRuntime(false);
    const { unmount } = render(
      <MarkdownViewer
        document={{
          filename: 'desktop.md',
          filePath: '/path/desktop.md',
          content: '# Desktop\n\nContent',
        }}
      />
    );
    expect(screen.getByTestId('reading-scrollbar-container')).toBeInTheDocument();
    expect(screen.queryByTestId('android-reading-progress')).not.toBeInTheDocument();
    unmount();

    setAndroidRuntime(true);
    render(
      <MarkdownViewer
        document={{
          filename: 'mobile.md',
          filePath: '/path/mobile.md',
          content: '# Mobile\n\nContent',
        }}
      />
    );
    expect(screen.getByTestId('android-reading-progress')).toBeInTheDocument();
    expect(screen.queryByTestId('reading-scrollbar-container')).not.toBeInTheDocument();
    // Existing Android contextual toolbar remains toggleable and unobstructed
    act(() => {
      window.dispatchEvent(new Event('lumark:toggle-toolbar'));
    });
    expect(screen.getByTestId('ctx-toc-btn')).toBeInTheDocument();
    expect(screen.getByTestId('ctx-zoom-group')).toBeInTheDocument();
  });

  it('does not render on Android Home screen when no document is active', () => {
    const store = new TabStore();
    render(<AppShell store={store} />);
    expect(screen.getByTestId('home-view')).toBeInTheDocument();
    expect(screen.queryByTestId('android-reading-progress')).not.toBeInTheDocument();
  });
});
