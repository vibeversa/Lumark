import { useEffect, useRef, useCallback } from 'react';
import { clampZoom, type ZoomController } from './zoomController';

export const MIN_PINCH_DISTANCE_PX = 10;
export const PINCH_DEADZONE_PX = 6;
export const PINCH_CLICK_SUPPRESS_MS = 300;

const IGNORED_PINCH_SELECTORS =
  '.android-contextual-toolbar, .android-search-dock, .search-bar-floating, .toc-sheet-backdrop, .mermaid-lightbox-overlay';

export interface TouchPointLike {
  clientX: number;
  clientY: number;
}

/**
 * Calculates Euclidean distance between two touch points.
 */
export function getTouchDistance(a: TouchPointLike, b: TouchPointLike): number {
  return Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY);
}

/**
 * Computes the next clamped zoom percentage for a pinch gesture ratio.
 */
export function computePinchZoom(
  startZoom: number,
  initialDistance: number,
  currentDistance: number
): number {
  if (
    !Number.isFinite(startZoom) ||
    !Number.isFinite(initialDistance) ||
    !Number.isFinite(currentDistance) ||
    initialDistance < MIN_PINCH_DISTANCE_PX
  ) {
    return clampZoom(startZoom);
  }
  const scale = currentDistance / initialDistance;
  return clampZoom(startZoom * scale);
}

export interface UsePinchZoomOptions {
  /** Ref to the document reading container where pinch gestures are active. */
  containerRef: React.RefObject<HTMLElement | null>;
  /** Existing ZoomController instance (per-tab on Android). */
  controller: ZoomController | undefined;
  /** Strictly enable on Android only. When false, no listeners are attached. */
  enabled: boolean;
}

export interface UsePinchZoomResult {
  /** Returns true right after an activated pinch so synthetic clicks are ignored. */
  wasRecentlyPinching: () => boolean;
}

interface PinchState {
  initialDistance: number;
  startZoom: number;
  activated: boolean;
  lastAppliedZoom: number;
}

/**
 * Android-only two-finger pinch-to-zoom hook bound directly to the document
 * reading container. Reuses the existing ZoomController without altering
 * single-finger scrolling, links, text selection, or desktop behavior.
 */
export function usePinchZoom({
  containerRef,
  controller,
  enabled,
}: UsePinchZoomOptions): UsePinchZoomResult {
  const pinchStateRef = useRef<PinchState | null>(null);
  const pendingZoomRef = useRef<number | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const lastPinchEndTimeRef = useRef<number>(0);

  const wasRecentlyPinching = useCallback(() => {
    if (pinchStateRef.current?.activated) return true;
    return Date.now() - lastPinchEndTimeRef.current < PINCH_CLICK_SUPPRESS_MS;
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!enabled || !controller || !container) {
      return;
    }

    const cancelScheduledFlush = () => {
      if (rafIdRef.current !== null && typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') {
        window.cancelAnimationFrame(rafIdRef.current);
      }
      rafIdRef.current = null;
    };

    const flushPendingZoom = () => {
      cancelScheduledFlush();
      const next = pendingZoomRef.current;
      pendingZoomRef.current = null;
      if (next !== null) {
        const clamped = clampZoom(next);
        if (pinchStateRef.current) {
          pinchStateRef.current.lastAppliedZoom = clamped;
        }
        controller.setZoom(clamped);
      }
    };

    const scheduleZoom = (nextZoom: number) => {
      pendingZoomRef.current = nextZoom;
      if (rafIdRef.current !== null) return;
      if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
        rafIdRef.current = window.requestAnimationFrame(() => {
          rafIdRef.current = null;
          const pending = pendingZoomRef.current;
          pendingZoomRef.current = null;
          if (pending !== null) {
            const clamped = clampZoom(pending);
            if (pinchStateRef.current) {
              pinchStateRef.current.lastAppliedZoom = clamped;
            }
            controller.setZoom(clamped);
          }
        });
      } else {
        flushPendingZoom();
      }
    };

    const startPinchBaseline = (touches: TouchList) => {
      const dist = getTouchDistance(touches[0], touches[1]);
      if (dist < MIN_PINCH_DISTANCE_PX) {
        pinchStateRef.current = null;
        return;
      }
      const currentZoom = controller.getZoom();
      pinchStateRef.current = {
        initialDistance: dist,
        startZoom: currentZoom,
        activated: false,
        lastAppliedZoom: currentZoom,
      };
    };

    const endPinch = () => {
      const wasActivated = Boolean(pinchStateRef.current?.activated);
      flushPendingZoom();
      pinchStateRef.current = null;
      if (wasActivated) {
        lastPinchEndTimeRef.current = Date.now();
      }
    };

    const isIgnoredTarget = (target: EventTarget | null): boolean => {
      if (!(target instanceof Element)) return false;
      return Boolean(target.closest(IGNORED_PINCH_SELECTORS));
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        if (isIgnoredTarget(e.target)) {
          endPinch();
          return;
        }
        // Always initialize a fresh baseline when transitioning to 2 fingers
        // so adding a second finger never causes a zoom jump.
        flushPendingZoom();
        startPinchBaseline(e.touches);
      } else if (e.touches.length > 2) {
        // Adding a 3rd+ finger cleanly finalizes any active pinch.
        endPinch();
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length !== 2) {
        if (e.touches.length > 2 && pinchStateRef.current) {
          endPinch();
        }
        return;
      }

      const state = pinchStateRef.current;
      if (!state) {
        // Touches may already have 2 points without a prior touchstart baseline
        // (e.g., first touch landed on an ignored child or during lifecycle change).
        if (!isIgnoredTarget(e.target)) {
          startPinchBaseline(e.touches);
        }
        return;
      }

      const currentDist = getTouchDistance(e.touches[0], e.touches[1]);
      if (currentDist < MIN_PINCH_DISTANCE_PX) return;

      if (!state.activated) {
        if (Math.abs(currentDist - state.initialDistance) < PINCH_DEADZONE_PX) {
          return;
        }
        // Re-anchor on activation so crossing the deadzone produces zero jump.
        state.activated = true;
        state.initialDistance = currentDist;
        state.startZoom = controller.getZoom();
        state.lastAppliedZoom = state.startZoom;
        if (e.cancelable) e.preventDefault();
        return;
      }

      if (e.cancelable) e.preventDefault();

      const nextZoom = computePinchZoom(state.startZoom, state.initialDistance, currentDist);
      if (nextZoom !== state.lastAppliedZoom) {
        state.lastAppliedZoom = nextZoom;
        scheduleZoom(nextZoom);
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) {
        endPinch();
      } else if (e.touches.length === 2 && !isIgnoredTarget(e.target)) {
        // Dropping from 3+ fingers down to 2 fingers: finalize previous pinch
        // and re-baseline cleanly so no jump occurs.
        endPinch();
        startPinchBaseline(e.touches);
      }
    };

    const onTouchCancel = () => {
      endPinch();
    };

    container.addEventListener('touchstart', onTouchStart, { passive: true });
    container.addEventListener('touchmove', onTouchMove, { passive: false });
    container.addEventListener('touchend', onTouchEnd, { passive: true });
    container.addEventListener('touchcancel', onTouchCancel, { passive: true });

    return () => {
      flushPendingZoom();
      pinchStateRef.current = null;
      container.removeEventListener('touchstart', onTouchStart);
      container.removeEventListener('touchmove', onTouchMove);
      container.removeEventListener('touchend', onTouchEnd);
      container.removeEventListener('touchcancel', onTouchCancel);
    };
  }, [containerRef, controller, enabled]);

  return { wasRecentlyPinching };
}
