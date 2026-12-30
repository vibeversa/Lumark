import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  registerBackHandler,
  dispatchBackPress,
  handleAndroidBackAction,
  setRootExitAllowedCheck,
  clearBackHandlersForTest,
  installAndroidBackBridge,
} from './androidBack';

describe('androidBack', () => {
  beforeEach(() => {
    clearBackHandlersForTest();
  });

  it('returns false when no handlers are registered', () => {
    expect(dispatchBackPress()).toBe(false);
  });

  it('invokes higher-priority handlers before lower-priority handlers', () => {
    const order: string[] = [];
    registerBackHandler(() => {
      order.push('home');
      return true;
    }, 10);
    registerBackHandler(() => {
      order.push('modal');
      return true;
    }, 200);

    expect(dispatchBackPress()).toBe(true);
    expect(order).toEqual(['modal']);
  });

  it('falls through when a higher-priority handler returns false', () => {
    const order: string[] = [];
    registerBackHandler(() => {
      order.push('home');
      return true;
    }, 10);
    registerBackHandler(() => {
      order.push('overlay');
      return false;
    }, 150);

    expect(dispatchBackPress()).toBe(true);
    expect(order).toEqual(['overlay', 'home']);
  });

  it('breaks priority ties in LIFO order', () => {
    const order: string[] = [];
    registerBackHandler(() => {
      order.push('first');
      return true;
    }, 100);
    registerBackHandler(() => {
      order.push('second');
      return true;
    }, 100);

    expect(dispatchBackPress()).toBe(true);
    expect(order).toEqual(['second']);
  });

  it('stops invoking a handler after unregistering it', () => {
    const fn = vi.fn(() => true);
    const unregister = registerBackHandler(fn, 100);
    unregister();

    expect(dispatchBackPress()).toBe(false);
    expect(fn).not.toHaveBeenCalled();
  });

  it('never exits in handleAndroidBackAction unless root exit is explicitly allowed', () => {
    expect(handleAndroidBackAction()).toBe('handled');

    setRootExitAllowedCheck(() => false);
    expect(handleAndroidBackAction()).toBe('handled');

    setRootExitAllowedCheck(() => true);
    expect(handleAndroidBackAction()).toBe('exit');
  });

  it('returns handled when a handler consumes Back even if root exit check is true', () => {
    setRootExitAllowedCheck(() => true);
    registerBackHandler(() => true, 100);
    expect(handleAndroidBackAction()).toBe('handled');
  });

  it('installs window.__lumarkHandleBack and __lumarkHandleBackAction bridges', () => {
    installAndroidBackBridge();
    const fn = vi.fn(() => true);
    registerBackHandler(fn, 50);

    const win = window as unknown as {
      __lumarkHandleBack?: () => boolean;
      __lumarkHandleBackAction?: () => string;
    };
    expect(win.__lumarkHandleBack?.()).toBe(true);
    expect(win.__lumarkHandleBackAction?.()).toBe('handled');
    expect(fn).toHaveBeenCalledTimes(2);
  });
});
