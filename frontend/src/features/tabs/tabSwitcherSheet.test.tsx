import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { TabSwitcherSheet } from './TabSwitcherSheet';
import { TabItem } from './types';
import {
  clearAllTabViewStates,
  getTabViewState,
  saveTabViewState,
} from './tabViewState';
import { createTabStore } from './tabStore';

const makeTabs = (): TabItem[] => [
  {
    id: 'tab-1',
    filePath: '/cache/docs/1111111111111111/guide.md',
    filename: 'guide.md',
    parentDir: '1111111111111111',
    displayTitle: 'guide.md',
    content: '# Guide',
    status: 'ready',
  },
  {
    id: 'tab-2',
    filePath: '/cache/docs/2222222222222222/راهنمای کاربر.md',
    filename: 'راهنمای کاربر.md',
    parentDir: '2222222222222222',
    displayTitle: 'راهنمای کاربر.md',
    content: '# فارسی',
    status: 'ready',
  },
];

describe('TabSwitcherSheet', () => {
  it('renders nothing when closed', () => {
    const { container } = render(
      <TabSwitcherSheet
        isOpen={false}
        tabs={makeTabs()}
        activeTabId="tab-1"
        onSelectTab={vi.fn()}
        onCloseTab={vi.fn()}
        onCloseAllTabs={vi.fn()}
        onClose={vi.fn()}
      />
    );
    expect(container.firstChild).toBeNull();
  });

  it('lists open documents with full filenames, Persian titles, and active indicator', () => {
    render(
      <TabSwitcherSheet
        isOpen={true}
        tabs={makeTabs()}
        activeTabId="tab-2"
        onSelectTab={vi.fn()}
        onCloseTab={vi.fn()}
        onCloseAllTabs={vi.fn()}
        onClose={vi.fn()}
      />
    );

    expect(screen.getByTestId('tab-switcher-count').textContent).toBe('2');
    expect(screen.getByText('guide.md')).toBeTruthy();
    expect(screen.getByText('راهنمای کاربر.md')).toBeTruthy();
    expect(screen.getByTestId('tab-switcher-row-tab-1').getAttribute('data-active')).toBe('false');
    expect(screen.getByTestId('tab-switcher-row-tab-2').getAttribute('data-active')).toBe('true');
  });

  it('supports selecting a tab, closing a single tab, closing all, and opening a file', () => {
    const onSelectTab = vi.fn();
    const onCloseTab = vi.fn();
    const onCloseAllTabs = vi.fn();
    const onOpenFile = vi.fn();
    const onClose = vi.fn();

    render(
      <TabSwitcherSheet
        isOpen={true}
        tabs={makeTabs()}
        activeTabId="tab-1"
        onSelectTab={onSelectTab}
        onCloseTab={onCloseTab}
        onCloseAllTabs={onCloseAllTabs}
        onOpenFile={onOpenFile}
        onClose={onClose}
      />
    );

    fireEvent.click(screen.getByTestId('tab-switcher-select-tab-2'));
    expect(onSelectTab).toHaveBeenCalledWith('tab-2');
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId('tab-switcher-close-tab-1'));
    expect(onCloseTab).toHaveBeenCalledWith('tab-1');

    fireEvent.click(screen.getByTestId('tab-switcher-close-all'));
    expect(onCloseAllTabs).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId('tab-switcher-open-file'));
    expect(onOpenFile).toHaveBeenCalledTimes(1);
  });

  it('uses the standardized Open File label and folder-open icon', () => {
    render(
      <TabSwitcherSheet
        isOpen={true}
        tabs={makeTabs()}
        activeTabId="tab-1"
        onSelectTab={vi.fn()}
        onCloseTab={vi.fn()}
        onCloseAllTabs={vi.fn()}
        onOpenFile={vi.fn()}
        onClose={vi.fn()}
      />
    );

    const openBtn = screen.getByTestId('tab-switcher-open-file');
    expect(openBtn).toHaveTextContent('Open File');
    expect(openBtn.querySelector('svg')).toHaveClass('icon-folder-open');
  });

  it('expands on upward drag of the handle/header and collapses on downward drag', () => {
    const onClose = vi.fn();
    render(
      <TabSwitcherSheet
        isOpen={true}
        tabs={makeTabs()}
        activeTabId="tab-1"
        onSelectTab={vi.fn()}
        onCloseTab={vi.fn()}
        onCloseAllTabs={vi.fn()}
        onClose={onClose}
      />
    );

    const sheet = screen.getByTestId('tab-switcher-sheet');
    const handle = screen.getByTestId('tab-switcher-drag-handle');
    expect(sheet.getAttribute('data-expanded')).toBe('false');

    // Drag up 60px -> expands
    fireEvent.touchStart(handle, { touches: [{ clientY: 500 }] });
    fireEvent.touchMove(handle, { touches: [{ clientY: 440 }] });
    fireEvent.touchEnd(handle);
    expect(sheet.getAttribute('data-expanded')).toBe('true');

    // Drag down 60px -> collapses (does NOT dismiss)
    fireEvent.touchStart(handle, { touches: [{ clientY: 120 }] });
    fireEvent.touchMove(handle, { touches: [{ clientY: 180 }] });
    fireEvent.touchEnd(handle);
    expect(sheet.getAttribute('data-expanded')).toBe('false');
    expect(onClose).not.toHaveBeenCalled();

    // Drag down 100px while collapsed -> dismisses
    fireEvent.touchStart(handle, { touches: [{ clientY: 400 }] });
    fireEvent.touchMove(handle, { touches: [{ clientY: 500 }] });
    fireEvent.touchEnd(handle);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('tabViewState preservation', () => {
  it('preserves scrollTop and tocScrollTop across switches and clears on close', () => {
    clearAllTabViewStates();
    const store = createTabStore();
    const tabA = store.openTab({ filePath: '/docs/a.md', content: '# A' });
    const tabB = store.openTab({ filePath: '/docs/b.md', content: '# B' });

    saveTabViewState(tabA.id, { scrollTop: 420, tocScrollTop: 180, zoom: 130 });
    store.switchTab(null); // Navigate Home
    expect(getTabViewState(tabA.id)).toEqual({ scrollTop: 420, tocScrollTop: 180, zoom: 130 });

    store.switchTab(tabB.id);
    saveTabViewState(tabB.id, { scrollTop: 95, zoom: 90 });
    store.switchTab(tabA.id);
    expect(getTabViewState(tabA.id)?.scrollTop).toBe(420);
    expect(getTabViewState(tabA.id)?.tocScrollTop).toBe(180);
    expect(getTabViewState(tabA.id)?.zoom).toBe(130);

    store.closeTab(tabA.id);
    expect(getTabViewState(tabA.id)).toBeUndefined();
    expect(getTabViewState(tabB.id)?.scrollTop).toBe(95);
    expect(getTabViewState(tabB.id)?.zoom).toBe(90);

    store.closeAllTabs();
    expect(getTabViewState(tabB.id)).toBeUndefined();
  });
});

describe('TabSwitcherSheet reordering (P3.2)', () => {
  it('supports Alt+ArrowUp/Down keyboard reordering without activating or closing tabs', () => {
    const onReorderTab = vi.fn();
    const onSelectTab = vi.fn();
    const onCloseTab = vi.fn();
    render(
      <TabSwitcherSheet
        isOpen={true}
        tabs={makeTabs()}
        activeTabId="tab-1"
        onSelectTab={onSelectTab}
        onCloseTab={onCloseTab}
        onCloseAllTabs={vi.fn()}
        onReorderTab={onReorderTab}
        onClose={vi.fn()}
      />
    );

    const row1 = screen.getByTestId('tab-switcher-select-tab-1');
    const row2 = screen.getByTestId('tab-switcher-select-tab-2');

    fireEvent.keyDown(row1, { key: 'ArrowDown', altKey: true });
    expect(onReorderTab).toHaveBeenCalledWith(0, 1);

    fireEvent.keyDown(row2, { key: 'ArrowUp', altKey: true });
    expect(onReorderTab).toHaveBeenCalledWith(1, 0);

    expect(onSelectTab).not.toHaveBeenCalled();
    expect(onCloseTab).not.toHaveBeenCalled();
  });

  it('initiates drag on long-press without triggering click activation, and cancels on scroll', async () => {
    vi.useFakeTimers();
    const onReorderTab = vi.fn();
    const onSelectTab = vi.fn();
    render(
      <TabSwitcherSheet
        isOpen={true}
        tabs={makeTabs()}
        activeTabId="tab-1"
        onSelectTab={onSelectTab}
        onCloseTab={vi.fn()}
        onCloseAllTabs={vi.fn()}
        onReorderTab={onReorderTab}
        onClose={vi.fn()}
      />
    );

    const btn1 = screen.getByTestId('tab-switcher-select-tab-1');
    const row1 = screen.getByTestId('tab-switcher-row-tab-1');

    // Ordinary vertical scroll movement cancels pending long-press drag
    fireEvent.touchStart(btn1, { touches: [{ clientX: 50, clientY: 100 }] });
    fireEvent.touchMove(btn1, { touches: [{ clientX: 50, clientY: 130 }] });
    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(row1.getAttribute('data-dragging')).toBe('false');
    fireEvent.touchEnd(btn1);

    // Intentional long press enters dragging mode and suppresses click selection
    fireEvent.touchStart(btn1, { touches: [{ clientX: 50, clientY: 100 }] });
    act(() => {
      vi.advanceTimersByTime(360);
    });
    expect(row1.getAttribute('data-dragging')).toBe('true');

    fireEvent.touchEnd(btn1);
    fireEvent.click(btn1);
    expect(onSelectTab).not.toHaveBeenCalled();
    expect(row1.getAttribute('data-dragging')).toBe('false');

    vi.useRealTimers();
  });
});
