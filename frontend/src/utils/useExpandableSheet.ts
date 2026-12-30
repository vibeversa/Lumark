import { useCallback, useEffect, useRef, useState } from 'react';
import type React from 'react';

export const SHEET_EXPAND_THRESHOLD_PX = 36;
export const SHEET_COLLAPSE_THRESHOLD_PX = 36;
export const SHEET_DISMISS_THRESHOLD_PX = 80;

export type SheetGestureOutcome = 'expand' | 'collapse' | 'dismiss' | 'none';

/**
 * Pure gesture transition resolver for expandable Android bottom sheets.
 * - Positive deltaY = dragged downward
 * - Negative deltaY = dragged upward
 */
export function resolveSheetGesture(isExpanded: boolean, deltaY: number): SheetGestureOutcome {
  if (!isExpanded && deltaY <= -SHEET_EXPAND_THRESHOLD_PX) {
    return 'expand';
  }
  if (isExpanded && deltaY >= SHEET_COLLAPSE_THRESHOLD_PX) {
    return 'collapse';
  }
  if (!isExpanded && deltaY >= SHEET_DISMISS_THRESHOLD_PX) {
    return 'dismiss';
  }
  return 'none';
}

export interface UseExpandableSheetOptions {
  isOpen: boolean;
  onDismiss: () => void;
}

export interface UseExpandableSheetResult {
  isExpanded: boolean;
  isDragging: boolean;
  dragOffsetY: number;
  setExpanded: (expanded: boolean) => void;
  toggleExpanded: () => void;
  handleProps: {
    onTouchStart: (e: React.TouchEvent) => void;
    onTouchMove: (e: React.TouchEvent) => void;
    onTouchEnd: () => void;
    onTouchCancel: () => void;
  };
  sheetStyle: React.CSSProperties | undefined;
}

/**
 * Lightweight Android-only drag-handle controller for modal bottom sheets.
 * Attach `handleProps` to the top drag-handle AND header bar (never to the
 * inner scrollable list) so users have a comfortable touch target without
 * conflicting with scrolling.
 */
export function useExpandableSheet({
  isOpen,
  onDismiss,
}: UseExpandableSheetOptions): UseExpandableSheetResult {
  const [isExpanded, setIsExpanded] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const startYRef = useRef<number | null>(null);
  const startHeightRef = useRef<number>(0);
  const latestDeltaYRef = useRef(0);

  useEffect(() => {
    if (!isOpen) {
      setIsExpanded(false);
      setIsDragging(false);
      setDragOffsetY(0);
      startYRef.current = null;
      startHeightRef.current = 0;
      latestDeltaYRef.current = 0;
    }
  }, [isOpen]);

  const onTouchStart = useCallback((e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    const target = e.target as HTMLElement | null;
    // Allow buttons inside the header (close, Close all) to receive normal taps.
    if (target && target.closest('button')) return;
    startYRef.current = e.touches[0].clientY;
    const sheetEl = (e.currentTarget as HTMLElement | null)?.closest<HTMLElement>(
      '[role="dialog"]'
    );
    startHeightRef.current = sheetEl ? sheetEl.getBoundingClientRect().height : 0;
    latestDeltaYRef.current = 0;
    setIsDragging(true);
  }, []);

  const onTouchMove = useCallback(
    (e: React.TouchEvent) => {
      if (startYRef.current === null || e.touches.length !== 1) return;
      const deltaY = e.touches[0].clientY - startYRef.current;
      latestDeltaYRef.current = deltaY;
      setDragOffsetY(deltaY);
    },
    []
  );

  const finishDrag = useCallback(() => {
    if (startYRef.current === null) return;
    const outcome = resolveSheetGesture(isExpanded, latestDeltaYRef.current);
    startYRef.current = null;
    startHeightRef.current = 0;
    latestDeltaYRef.current = 0;
    setIsDragging(false);
    setDragOffsetY(0);

    if (outcome === 'expand') {
      setIsExpanded(true);
    } else if (outcome === 'collapse') {
      setIsExpanded(false);
    } else if (outcome === 'dismiss') {
      onDismiss();
    }
  }, [isExpanded, onDismiss]);

  const toggleExpanded = useCallback(() => {
    setIsExpanded((prev) => !prev);
  }, []);

  let sheetStyle: React.CSSProperties | undefined;
  if (isDragging && dragOffsetY !== 0) {
    if (dragOffsetY < 0 && !isExpanded && startHeightRef.current > 0) {
      // Visually expand the sheet upward as the user drags up.
      const viewportH = typeof window !== 'undefined' ? window.innerHeight : 800;
      const maxH = Math.round(viewportH * 0.94);
      const nextH = Math.min(maxH, Math.round(startHeightRef.current - dragOffsetY));
      sheetStyle = {
        height: `${nextH}px`,
        maxHeight: `${nextH}px`,
        transition: 'none',
      };
    } else if (dragOffsetY > 0) {
      sheetStyle = {
        transform: `translateY(${Math.min(260, Math.round(dragOffsetY))}px)`,
        transition: 'none',
      };
    }
  }

  return {
    isExpanded,
    isDragging,
    dragOffsetY,
    setExpanded: setIsExpanded,
    toggleExpanded,
    handleProps: {
      onTouchStart,
      onTouchMove,
      onTouchEnd: finishDrag,
      onTouchCancel: finishDrag,
    },
    sheetStyle,
  };
}
