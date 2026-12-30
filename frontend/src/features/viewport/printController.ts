/**
 * Print Controller & Dispatcher
 * US-024 (FR-NAV-006): Native WebView Print Workflow & Print Styling.
 *
 * Provides:
 * 1. Safe triggerPrint() invocation of native window.print() with exception isolation.
 * 2. Graceful degradation when window.print() is unsupported or fails in minimal environments.
 * 3. usePrint() React hook binding Ctrl/Cmd+P shortcuts.
 */

import { useEffect, useCallback } from 'react';
import { getLumarkAndroidBridge, isAndroidRuntime } from '../../utils/platform';

export interface PrintResult {
  success: boolean;
  error?: string;
}

export interface PrintOptions {
  onError?: (err: Error) => void;
  onSuccess?: () => void;
  jobName?: string;
}

/**
 * Checks whether the environment supports native window.print or Android PrintManager.
 */
export function isPrintSupported(): boolean {
  if (isAndroidRuntime()) {
    const bridge = getLumarkAndroidBridge();
    return (
      typeof bridge?.printActiveDocument === 'function' ||
      typeof bridge?.printDocument === 'function'
    );
  }
  return typeof window !== 'undefined' && typeof window.print === 'function';
}

function buildAndroidPrintableHtml(): string {
  if (typeof document === 'undefined') return '';
  const activeContent =
    document.querySelector('.markdown-content .document-wrapper') ||
    document.querySelector('.markdown-content');
  const bodyHtml = activeContent ? activeContent.outerHTML : '';

  const styleNodes = Array.from(document.querySelectorAll('link[rel="stylesheet"], style'))
    .map((node) => node.outerHTML)
    .join('\n');

  const resolvedTheme = document.documentElement.getAttribute('data-theme') || 'light';
  const dir = activeContent?.getAttribute('dir') || document.documentElement.getAttribute('dir') || 'auto';

  return `<!DOCTYPE html>
<html data-theme="${resolvedTheme}">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
${styleNodes}
<style>
  html, body {
    margin: 0;
    padding: 16px;
    background: #ffffff !important;
    color: #111111 !important;
    overflow: visible !important;
    height: auto !important;
  }
  .document-wrapper {
    max-width: 100% !important;
    margin: 0 !important;
    padding: 0 !important;
  }
  pre, code {
    white-space: pre-wrap !important;
    word-break: break-word !important;
  }
  .code-copy-button { display: none !important; }
  img { max-width: 100% !important; height: auto !important; }
</style>
</head>
<body class="theme-light" dir="${dir}">
  <main class="markdown-content">${bodyHtml}</main>
</body>
</html>`;
}

/**
 * Triggers document print via native WebView window.print() API (desktop) or
 * Android PrintManager via dedicated off-screen WebView (Android).
 */
export function triggerPrint(options?: PrintOptions): PrintResult {
  if (isAndroidRuntime()) {
    const androidBridge = getLumarkAndroidBridge();
    const hasActivePrint = typeof androidBridge?.printActiveDocument === 'function';
    const hasSnapshotPrint = typeof androidBridge?.printDocument === 'function';
    if (!hasActivePrint && !hasSnapshotPrint) {
      const errorMsg = 'Printing is not available on this Android build.';
      const err = new Error(errorMsg);
      options?.onError?.(err);
      return { success: false, error: errorMsg };
    }
    try {
      const rawTitle =
        options?.jobName ||
        (typeof document !== 'undefined' ? document.title.replace(/\s*—\s*Lumark$/, '').trim() : '') ||
        'Lumark Document';
      if (hasActivePrint) {
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('lumark:close-doc-overlays'));
        }
        const invokePrint = () => {
          try {
            androidBridge!.printActiveDocument!(rawTitle);
          } catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            options?.onError?.(new Error(`Failed to invoke Android print dialog: ${message}`));
          }
        };
        if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
          window.requestAnimationFrame(() => window.requestAnimationFrame(invokePrint));
        } else {
          invokePrint();
        }
      } else {
        const html = buildAndroidPrintableHtml();
        androidBridge!.printDocument!(rawTitle, html);
      }
      options?.onSuccess?.();
      return { success: true };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const wrappedError = new Error(`Failed to invoke Android print dialog: ${message}`);
      options?.onError?.(wrappedError);
      return { success: false, error: message };
    }
  }

  if (!isPrintSupported()) {
    const errorMsg = 'Print is not supported on this platform configuration.';
    const err = new Error(errorMsg);
    options?.onError?.(err);
    return { success: false, error: errorMsg };
  }

  try {
    window.print();
    options?.onSuccess?.();
    return { success: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const wrappedError = new Error(`Failed to invoke native print dialog: ${message}`);
    options?.onError?.(wrappedError);
    return { success: false, error: message };
  }
}

export interface UsePrintOptions {
  enableShortcuts?: boolean;
  onError?: (err: Error) => void;
  onSuccess?: () => void;
}

/**
 * Hook to manage print keyboard shortcuts (Ctrl/Cmd+P) and provide trigger callback.
 */
export function usePrint(options: UsePrintOptions = {}) {
  const { enableShortcuts = true, onError, onSuccess } = options;

  const handlePrint = useCallback(() => {
    return triggerPrint({ onError, onSuccess });
  }, [onError, onSuccess]);

  useEffect(() => {
    if (!enableShortcuts) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      // Ctrl+P or Cmd+P
      if ((e.ctrlKey || e.metaKey) && (e.key === 'p' || e.key === 'P')) {
        e.preventDefault();
        handlePrint();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [enableShortcuts, handlePrint]);

  return {
    print: handlePrint,
    isSupported: isPrintSupported(),
  };
}
