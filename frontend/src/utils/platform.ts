import { System } from '@wailsio/runtime';

export const ANDROID_RUNTIME_CLASS = 'android-runtime';

/**
 * Returns true when running inside the Android Wails runtime.
 * Does not infer Android from viewport width or user-agent strings.
 */
export function isAndroidRuntime(): boolean {
  if (typeof System?.IsAndroid === 'function' && System.IsAndroid()) {
    return true;
  }
  if (typeof window !== 'undefined') {
    const win = window as unknown as {
      wails?: { invokeAsync?: unknown };
      _wails?: { environment?: { OS?: string } };
    };
    if (win._wails?.environment?.OS === 'android') {
      return true;
    }
    if (typeof win.wails?.invokeAsync === 'function') {
      return true;
    }
  }
  return false;
}

export interface LumarkAndroidBridge {
  setSystemTheme?: (resolvedTheme: 'light' | 'dark') => void;
  setSystemThemeWithMode?: (resolvedTheme: 'light' | 'dark', themeMode: 'light' | 'dark' | 'system') => void;
  printActiveDocument?: (jobName: string) => void;
  printDocument?: (jobName: string, htmlContent: string) => void;
}

export function getLumarkAndroidBridge(): LumarkAndroidBridge | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as { lumarkAndroid?: LumarkAndroidBridge };
  return win.lumarkAndroid ?? null;
}

/**
 * Synchronously tags <html> with `android-runtime` when running on Android so
 * scoped mobile styles apply before the first React commit (avoiding flashes).
 */
export function applyAndroidRuntimeClass(root?: HTMLElement | null): boolean {
  const isAndroid = isAndroidRuntime();
  const target = root ?? (typeof document !== 'undefined' ? document.documentElement : null);
  if (target) {
    target.classList.toggle(ANDROID_RUNTIME_CLASS, isAndroid);
  }
  return isAndroid;
}
