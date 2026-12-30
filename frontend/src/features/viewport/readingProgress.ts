import { useEffect, useState, useCallback, type RefObject } from 'react';

export interface ReadingProgressState {
  /** Rounded integer reading progress percentage in [0, 100]. */
  progress: number;
  /** Continuous reading progress ratio in [0, 1] for smooth transforms. */
  ratio: number;
  /** True when the scroll target has vertical scrollable overflow. */
  hasOverflow: boolean;
}

const ZERO_PROGRESS: ReadingProgressState = {
  progress: 0,
  ratio: 0,
  hasOverflow: false,
};

/**
 * Computes reading progress from a scrollable element's geometry.
 * Reused by both desktop ReadingScrollbar and AndroidReadingProgressBar.
 */
export function calculateReadingProgress(
  el: Pick<HTMLElement, 'scrollTop' | 'scrollHeight' | 'clientHeight'> | null
): ReadingProgressState {
  if (!el) return ZERO_PROGRESS;

  const scrollTop = Number.isFinite(el.scrollTop) ? el.scrollTop : 0;
  const scrollHeight = Number.isFinite(el.scrollHeight) ? el.scrollHeight : 0;
  const clientHeight = Number.isFinite(el.clientHeight) ? el.clientHeight : 0;
  const maxScroll = scrollHeight - clientHeight;

  if (maxScroll <= 0) {
    return ZERO_PROGRESS;
  }

  const ratio = Math.min(1, Math.max(0, scrollTop / maxScroll));
  const progress = Math.min(100, Math.max(0, Math.round(ratio * 100)));

  return { progress, ratio, hasOverflow: true };
}

/**
 * Tracks scroll progress of the Markdown document scroll container.
 * Handles scroll events, programmatic scrolls, viewport resizes, and content height changes.
 */
export function useReadingProgress(
  viewportRef: RefObject<HTMLElement | null>,
  resetKey?: string | number
): ReadingProgressState {
  const [state, setState] = useState<ReadingProgressState>(ZERO_PROGRESS);

  const resolveTarget = useCallback((): HTMLElement | null => {
    if (viewportRef.current) return viewportRef.current;
    if (typeof document !== 'undefined') {
      return document.querySelector<HTMLElement>('.markdown-content');
    }
    return null;
  }, [viewportRef]);

  const updateProgress = useCallback(() => {
    const el = resolveTarget();
    if (!el) return;
    const next = calculateReadingProgress(el);
    setState((prev) =>
      prev.progress === next.progress &&
      prev.ratio === next.ratio &&
      prev.hasOverflow === next.hasOverflow
        ? prev
        : next
    );
  }, [resolveTarget]);

  useEffect(() => {
    let attachedEl: HTMLElement | null = null;
    let ro: ResizeObserver | null = null;

    const attach = () => {
      const el = resolveTarget();
      if (!el) return false;
      attachedEl = el;
      updateProgress();
      el.addEventListener('scroll', updateProgress, { passive: true });
      if (typeof ResizeObserver !== 'undefined') {
        ro = new ResizeObserver(() => updateProgress());
        ro.observe(el);
        if (el.firstElementChild) {
          ro.observe(el.firstElementChild);
        }
      }
      return true;
    };

    attach();
    const frameId = requestAnimationFrame(() => {
      if (!attachedEl) {
        attach();
      } else {
        updateProgress();
      }
    });

    const handleCaptureScroll = (e: Event) => {
      const el = resolveTarget();
      if (e.target === el || (el && el.contains(e.target as Node))) {
        updateProgress();
      }
    };

    window.addEventListener('scroll', handleCaptureScroll, { capture: true, passive: true });
    window.addEventListener('resize', updateProgress);

    return () => {
      cancelAnimationFrame(frameId);
      if (attachedEl) {
        attachedEl.removeEventListener('scroll', updateProgress);
      }
      ro?.disconnect();
      window.removeEventListener('scroll', handleCaptureScroll, { capture: true });
      window.removeEventListener('resize', updateProgress);
    };
  }, [resolveTarget, updateProgress, resetKey]);

  return state;
}
