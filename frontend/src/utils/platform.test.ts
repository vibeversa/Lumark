import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const { mockIsAndroid } = vi.hoisted(() => ({
  mockIsAndroid: vi.fn().mockReturnValue(false),
}));

vi.mock('@wailsio/runtime', () => ({
  System: {
    IsAndroid: mockIsAndroid,
  },
}));

import {
  ANDROID_RUNTIME_CLASS,
  isAndroidRuntime,
  applyAndroidRuntimeClass,
} from './platform';

describe('platform Android runtime detection', () => {
  const originalWindow = globalThis.window as unknown as Record<string, unknown>;

  beforeEach(() => {
    vi.clearAllMocks();
    mockIsAndroid.mockReturnValue(false);
    delete originalWindow._wails;
    delete originalWindow.wails;
    document.documentElement.classList.remove(ANDROID_RUNTIME_CLASS);
  });

  afterEach(() => {
    delete originalWindow._wails;
    delete originalWindow.wails;
    document.documentElement.classList.remove(ANDROID_RUNTIME_CLASS);
  });

  it('does not classify desktop runtimes or narrow viewports as Android', () => {
    Object.defineProperty(window, 'innerWidth', { value: 360, configurable: true });
    originalWindow._wails = { environment: { OS: 'linux' } };

    expect(isAndroidRuntime()).toBe(false);
    expect(applyAndroidRuntimeClass()).toBe(false);
    expect(document.documentElement.classList.contains(ANDROID_RUNTIME_CLASS)).toBe(false);
  });

  it('does not classify Windows or macOS runtimes as Android', () => {
    originalWindow._wails = { environment: { OS: 'windows' } };
    expect(applyAndroidRuntimeClass()).toBe(false);
    expect(document.documentElement.classList.contains(ANDROID_RUNTIME_CLASS)).toBe(false);

    originalWindow._wails = { environment: { OS: 'darwin' } };
    expect(applyAndroidRuntimeClass()).toBe(false);
    expect(document.documentElement.classList.contains(ANDROID_RUNTIME_CLASS)).toBe(false);
  });

  it('applies android-runtime class when System.IsAndroid() is true', () => {
    mockIsAndroid.mockReturnValue(true);

    expect(applyAndroidRuntimeClass()).toBe(true);
    expect(document.documentElement.classList.contains(ANDROID_RUNTIME_CLASS)).toBe(true);
  });

  it('applies android-runtime class when window._wails.environment.OS is android', () => {
    originalWindow._wails = { environment: { OS: 'android' } };

    expect(applyAndroidRuntimeClass()).toBe(true);
    expect(document.documentElement.classList.contains(ANDROID_RUNTIME_CLASS)).toBe(true);
  });

  it('applies android-runtime class when Android bridge window.wails.invokeAsync exists', () => {
    originalWindow.wails = { invokeAsync: () => {} };

    expect(applyAndroidRuntimeClass()).toBe(true);
    expect(document.documentElement.classList.contains(ANDROID_RUNTIME_CLASS)).toBe(true);
  });

  it('removes android-runtime class if re-evaluated on non-Android', () => {
    document.documentElement.classList.add(ANDROID_RUNTIME_CLASS);
    expect(applyAndroidRuntimeClass()).toBe(false);
    expect(document.documentElement.classList.contains(ANDROID_RUNTIME_CLASS)).toBe(false);
  });
});
