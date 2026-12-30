/**
 * Lightweight in-memory per-tab view state cache so navigating Document -> Home
 * -> Document or switching tabs preserves reading position and TOC state even
 * when the inactive tab's React subtree is unmounted.
 */

export interface TabViewState {
  scrollTop: number;
  tocScrollTop: number;
  tocOpen?: boolean;
  searchQuery?: string;
  zoom?: number;
}

const viewStateMap = new Map<string, TabViewState>();

export function getTabViewState(tabId?: string | null): TabViewState | undefined {
  if (!tabId) return undefined;
  return viewStateMap.get(tabId);
}

export function saveTabViewState(tabId: string | undefined | null, patch: Partial<TabViewState>): void {
  if (!tabId) return;
  const prev = viewStateMap.get(tabId) ?? { scrollTop: 0, tocScrollTop: 0 };
  viewStateMap.set(tabId, {
    ...prev,
    ...patch,
  });
}

export function deleteTabViewState(tabId: string | undefined | null): void {
  if (!tabId) return;
  viewStateMap.delete(tabId);
}

export function clearAllTabViewStates(): void {
  viewStateMap.clear();
}
