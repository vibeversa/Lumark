/**
 * Priority-ordered Android Back navigation handler stack.
 *
 * When Android's onBackPressed() runs, MainActivity evaluates
 * `window.__lumarkHandleBack()`. Handlers are invoked in LIFO order
 * (highest priority / most recently opened overlay first).
 *
 * Returning `true` consumes the Back press; returning `false` lets it
 * fall through to the next handler or native root-activity exit.
 */

export type BackHandler = () => boolean;
export type BackDispatchResult = 'handled' | 'exit';

interface BackHandlerEntry {
  priority: number;
  handler: BackHandler;
  seq: number;
}

let seqCounter = 0;
const entries: BackHandlerEntry[] = [];
let rootExitAllowedCheck: (() => boolean) | null = null;

/**
 * Registers a predicate indicating whether the app is currently at root Home
 * with no overlays open (so native Android root Back exit is safe).
 */
export function setRootExitAllowedCheck(check: (() => boolean) | null): void {
  rootExitAllowedCheck = check;
}

/**
 * Registers a Back press handler with an explicit numeric priority.
 * Higher priority runs first; ties break in LIFO registration order.
 */
export function registerBackHandler(handler: BackHandler, priority = 0): () => void {
  const entry: BackHandlerEntry = {
    priority,
    handler,
    seq: ++seqCounter,
  };
  entries.push(entry);

  return () => {
    const idx = entries.indexOf(entry);
    if (idx !== -1) {
      entries.splice(idx, 1);
    }
  };
}

/**
 * Dispatches an Android Back press through registered handlers.
 * Returns `true` if any handler consumed the event.
 */
export function dispatchBackPress(): boolean {
  if (entries.length === 0) {
    return false;
  }

  const ordered = [...entries].sort((a, b) => {
    if (b.priority !== a.priority) return b.priority - a.priority;
    return b.seq - a.seq;
  });

  for (const entry of ordered) {
    try {
      if (entry.handler()) {
        return true;
      }
    } catch (err) {
      console.error('Error in Android back handler:', err);
    }
  }
  return false;
}

/**
 * Deterministic tri-state Back dispatch used by MainActivity:
 * - `'handled'` when a JS handler consumed the Back press OR when exiting
 *   cannot yet be confirmed safe (missing root check).
 * - `'exit'` ONLY when no handler consumed the event and the root-exit check
 *   explicitly confirms the user is on Home with no open overlays.
 */
export function handleAndroidBackAction(): BackDispatchResult {
  if (dispatchBackPress()) {
    return 'handled';
  }
  if (rootExitAllowedCheck && rootExitAllowedCheck()) {
    return 'exit';
  }
  return 'handled';
}

/**
 * Installs the global Back bridge hooks invoked by MainActivity.
 */
export function installAndroidBackBridge(): void {
  if (typeof window === 'undefined') return;
  const win = window as unknown as {
    __lumarkHandleBack?: () => boolean;
    __lumarkHandleBackAction?: () => BackDispatchResult;
  };
  win.__lumarkHandleBack = dispatchBackPress;
  win.__lumarkHandleBackAction = handleAndroidBackAction;
}

export function clearBackHandlersForTest(): void {
  entries.length = 0;
  rootExitAllowedCheck = null;
}
