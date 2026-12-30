import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import React from 'react';
import { ZoomController, MIN_ZOOM, MAX_ZOOM } from './zoomController';
import { usePinchZoom } from './usePinchZoom';
import {
  saveTabViewState,
  getTabViewState,
  clearAllTabViewStates,
} from '../tabs/tabViewState';

function createTouchEvent(
  type: 'touchstart' | 'touchmove' | 'touchend' | 'touchcancel',
  points: Array<{ x: number; y: number }>,
  cancelable = true
): TouchEvent {
  const touches = points.map((p, idx) => ({
    identifier: idx,
    clientX: p.x,
    clientY: p.y,
    pageX: p.x,
    pageY: p.y,
    screenX: p.x,
    screenY: p.y,
    radiusX: 1,
    radiusY: 1,
    rotationAngle: 0,
    force: 1,
  })) as unknown as Touch[];

  const event = new Event(type, { bubbles: true, cancelable }) as TouchEvent;
  Object.defineProperty(event, 'touches', { value: touches, configurable: true });
  Object.defineProperty(event, 'targetTouches', { value: touches, configurable: true });
  Object.defineProperty(event, 'changedTouches', { value: touches, configurable: true });
  return event;
}

describe('usePinchZoom (Android two-finger pinch-to-zoom)', () => {
  let container: HTMLDivElement;
  let containerRef: React.RefObject<HTMLElement | null>;
  let controller: ZoomController;
  let rafCallbacks: FrameRequestCallback[];
  let origRaf: typeof window.requestAnimationFrame;
  let origCancelRaf: typeof window.cancelAnimationFrame;

  const flushRaf = () => {
    const queue = rafCallbacks.splice(0);
    queue.forEach((cb) => cb(performance.now()));
  };

  beforeEach(() => {
    clearAllTabViewStates();
    container = document.createElement('div');
    document.body.appendChild(container);
    containerRef = { current: container };
    controller = new ZoomController(100);

    rafCallbacks = [];
    origRaf = window.requestAnimationFrame;
    origCancelRaf = window.cancelAnimationFrame;
    window.requestAnimationFrame = vi.fn((cb: FrameRequestCallback) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    });
    window.cancelAnimationFrame = vi.fn();
  });

  afterEach(() => {
    container.remove();
    window.requestAnimationFrame = origRaf;
    window.cancelAnimationFrame = origCancelRaf;
  });

  it('pinches outward to increase zoom smoothly and proportionally without an activation jump', () => {
    renderHook(() => usePinchZoom({ containerRef, controller, enabled: true }));

    // Initial two-finger distance: 100px
    container.dispatchEvent(createTouchEvent('touchstart', [{ x: 0, y: 0 }, { x: 100, y: 0 }]));
    // First move crosses deadzone (110px) -> activates and re-anchors at 110px with zero jump
    container.dispatchEvent(createTouchEvent('touchmove', [{ x: 0, y: 0 }, { x: 110, y: 0 }]));
    flushRaf();
    expect(controller.getZoom()).toBe(100);

    // Move to 165px (1.5x of re-anchored 110px) -> 150%
    const moveEv = createTouchEvent('touchmove', [{ x: 0, y: 0 }, { x: 165, y: 0 }]);
    container.dispatchEvent(moveEv);
    expect(moveEv.defaultPrevented).toBe(true);
    flushRaf();
    expect(controller.getZoom()).toBe(150);
  });

  it('pinches inward to decrease zoom', () => {
    controller.setZoom(160);
    renderHook(() => usePinchZoom({ containerRef, controller, enabled: true }));

    container.dispatchEvent(createTouchEvent('touchstart', [{ x: 0, y: 0 }, { x: 200, y: 0 }]));
    // Activate and re-anchor at 190px
    container.dispatchEvent(createTouchEvent('touchmove', [{ x: 0, y: 0 }, { x: 190, y: 0 }]));
    // Move to 95px (0.5x of 190px) -> 80%
    container.dispatchEvent(createTouchEvent('touchmove', [{ x: 0, y: 0 }, { x: 95, y: 0 }]));
    flushRaf();
    expect(controller.getZoom()).toBe(80);
  });

  it('never exceeds MAX_ZOOM (250%)', () => {
    renderHook(() => usePinchZoom({ containerRef, controller, enabled: true }));

    container.dispatchEvent(createTouchEvent('touchstart', [{ x: 0, y: 0 }, { x: 50, y: 0 }]));
    container.dispatchEvent(createTouchEvent('touchmove', [{ x: 0, y: 0 }, { x: 60, y: 0 }]));
    container.dispatchEvent(createTouchEvent('touchmove', [{ x: 0, y: 0 }, { x: 400, y: 0 }]));
    flushRaf();
    expect(controller.getZoom()).toBe(MAX_ZOOM);
  });

  it('never goes below MIN_ZOOM (50%)', () => {
    renderHook(() => usePinchZoom({ containerRef, controller, enabled: true }));

    container.dispatchEvent(createTouchEvent('touchstart', [{ x: 0, y: 0 }, { x: 200, y: 0 }]));
    container.dispatchEvent(createTouchEvent('touchmove', [{ x: 0, y: 0 }, { x: 190, y: 0 }]));
    container.dispatchEvent(createTouchEvent('touchmove', [{ x: 0, y: 0 }, { x: 20, y: 0 }]));
    flushRaf();
    expect(controller.getZoom()).toBe(MIN_ZOOM);
  });

  it('ignores small finger movements within the deadzone', () => {
    renderHook(() => usePinchZoom({ containerRef, controller, enabled: true }));

    container.dispatchEvent(createTouchEvent('touchstart', [{ x: 0, y: 0 }, { x: 100, y: 0 }]));
    const smallMove = createTouchEvent('touchmove', [{ x: 0, y: 0 }, { x: 104, y: 0 }]);
    container.dispatchEvent(smallMove);
    flushRaf();

    expect(smallMove.defaultPrevented).toBe(false);
    expect(controller.getZoom()).toBe(100);
  });

  it('flushes and finalizes zoom when one finger is released before rAF fires', () => {
    const { result } = renderHook(() =>
      usePinchZoom({ containerRef, controller, enabled: true })
    );

    container.dispatchEvent(createTouchEvent('touchstart', [{ x: 0, y: 0 }, { x: 100, y: 0 }]));
    container.dispatchEvent(createTouchEvent('touchmove', [{ x: 0, y: 0 }, { x: 110, y: 0 }]));
    container.dispatchEvent(createTouchEvent('touchmove', [{ x: 0, y: 0 }, { x: 154, y: 0 }]));

    // Do NOT flush rAF yet — release one finger immediately
    container.dispatchEvent(createTouchEvent('touchend', [{ x: 0, y: 0 }]));
    expect(controller.getZoom()).toBe(140);
    expect(result.current.wasRecentlyPinching()).toBe(true);
  });

  it('handles adding a 3rd finger and dropping back to 2 without a sudden zoom jump', () => {
    renderHook(() => usePinchZoom({ containerRef, controller, enabled: true }));

    // Pinch from 100 -> re-anchor 110 -> 143 (130%)
    container.dispatchEvent(createTouchEvent('touchstart', [{ x: 0, y: 0 }, { x: 100, y: 0 }]));
    container.dispatchEvent(createTouchEvent('touchmove', [{ x: 0, y: 0 }, { x: 110, y: 0 }]));
    container.dispatchEvent(createTouchEvent('touchmove', [{ x: 0, y: 0 }, { x: 143, y: 0 }]));
    flushRaf();
    expect(controller.getZoom()).toBe(130);

    // 3rd finger touches down -> finalizes pinch at 130%
    container.dispatchEvent(
      createTouchEvent('touchstart', [{ x: 0, y: 0 }, { x: 143, y: 0 }, { x: 300, y: 0 }])
    );
    expect(controller.getZoom()).toBe(130);

    // Drops back to 2 fingers at completely different distance (220px) -> re-baselines at 130%
    container.dispatchEvent(createTouchEvent('touchend', [{ x: 0, y: 0 }, { x: 220, y: 0 }]));
    container.dispatchEvent(createTouchEvent('touchmove', [{ x: 0, y: 0 }, { x: 230, y: 0 }]));
    flushRaf();
    expect(controller.getZoom()).toBe(130);
  });

  it('does not interfere with one-finger scrolling', () => {
    renderHook(() => usePinchZoom({ containerRef, controller, enabled: true }));

    const startEv = createTouchEvent('touchstart', [{ x: 50, y: 100 }]);
    const moveEv = createTouchEvent('touchmove', [{ x: 50, y: 200 }]);
    const endEv = createTouchEvent('touchend', []);

    container.dispatchEvent(startEv);
    container.dispatchEvent(moveEv);
    container.dispatchEvent(endEv);
    flushRaf();

    expect(moveEv.defaultPrevented).toBe(false);
    expect(controller.getZoom()).toBe(100);
  });

  it('ignores pinch gestures when disabled (desktop isolation)', () => {
    renderHook(() => usePinchZoom({ containerRef, controller, enabled: false }));

    container.dispatchEvent(createTouchEvent('touchstart', [{ x: 0, y: 0 }, { x: 100, y: 0 }]));
    container.dispatchEvent(createTouchEvent('touchmove', [{ x: 0, y: 0 }, { x: 110, y: 0 }]));
    const moveEv = createTouchEvent('touchmove', [{ x: 0, y: 0 }, { x: 220, y: 0 }]);
    container.dispatchEvent(moveEv);
    flushRaf();

    expect(moveEv.defaultPrevented).toBe(false);
    expect(controller.getZoom()).toBe(100);
  });

  it('ignores pinch gestures originating inside overlays', () => {
    const overlay = document.createElement('div');
    overlay.className = 'toc-sheet-backdrop';
    container.appendChild(overlay);

    renderHook(() => usePinchZoom({ containerRef, controller, enabled: true }));

    overlay.dispatchEvent(createTouchEvent('touchstart', [{ x: 0, y: 0 }, { x: 100, y: 0 }]));
    overlay.dispatchEvent(createTouchEvent('touchmove', [{ x: 0, y: 0 }, { x: 110, y: 0 }]));
    overlay.dispatchEvent(createTouchEvent('touchmove', [{ x: 0, y: 0 }, { x: 220, y: 0 }]));
    flushRaf();

    expect(controller.getZoom()).toBe(100);
  });

  it('persists zoom independently per tab and preserves button 10% steps', () => {
    const tabACtrl = new ZoomController(100);
    const tabBCtrl = new ZoomController(100);
    tabACtrl.subscribe((z) => saveTabViewState('tab-a', { zoom: z }));
    tabBCtrl.subscribe((z) => saveTabViewState('tab-b', { zoom: z }));

    const { rerender } = renderHook(
      ({ ctrl }: { ctrl: ZoomController }) =>
        usePinchZoom({ containerRef, controller: ctrl, enabled: true }),
      { initialProps: { ctrl: tabACtrl } }
    );

    // Pinch tab A to 150%
    container.dispatchEvent(createTouchEvent('touchstart', [{ x: 0, y: 0 }, { x: 100, y: 0 }]));
    container.dispatchEvent(createTouchEvent('touchmove', [{ x: 0, y: 0 }, { x: 110, y: 0 }]));
    container.dispatchEvent(createTouchEvent('touchmove', [{ x: 0, y: 0 }, { x: 165, y: 0 }]));
    container.dispatchEvent(createTouchEvent('touchend', [{ x: 0, y: 0 }]));
    expect(getTabViewState('tab-a')?.zoom).toBe(150);

    // Button zoom step still increments by 10%
    act(() => {
      tabACtrl.zoomIn();
    });
    expect(tabACtrl.getZoom()).toBe(160);
    expect(getTabViewState('tab-a')?.zoom).toBe(160);

    // Switch to tab B and pinch to 80%
    rerender({ ctrl: tabBCtrl });
    container.dispatchEvent(createTouchEvent('touchstart', [{ x: 0, y: 0 }, { x: 100, y: 0 }]));
    container.dispatchEvent(createTouchEvent('touchmove', [{ x: 0, y: 0 }, { x: 110, y: 0 }]));
    container.dispatchEvent(createTouchEvent('touchmove', [{ x: 0, y: 0 }, { x: 88, y: 0 }]));
    container.dispatchEvent(createTouchEvent('touchend', [{ x: 0, y: 0 }]));
    expect(getTabViewState('tab-b')?.zoom).toBe(80);
    expect(getTabViewState('tab-a')?.zoom).toBe(160);

    // Restoring controllers from tabViewState returns each tab's zoom
    expect(new ZoomController(getTabViewState('tab-a')?.zoom).getZoom()).toBe(160);
    expect(new ZoomController(getTabViewState('tab-b')?.zoom).getZoom()).toBe(80);
  });
});
