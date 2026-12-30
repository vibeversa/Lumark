import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { AndroidAboutSheet } from './AndroidAboutSheet';
import { AppShell } from './AppShell';
import { createTabStore } from '../tabs/tabStore';
import { dispatchBackPress } from '../../utils/androidBack';

describe('AndroidAboutSheet', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    document.documentElement.classList.remove('android-runtime');
    delete (window as unknown as { _wails?: unknown })._wails;
  });

  it('renders nothing when closed', () => {
    const { container } = render(<AndroidAboutSheet isOpen={false} onClose={vi.fn()} />);
    expect(container.firstChild).toBeNull();
  });

  it('displays Lumark identity, version, updated copy, and close controls without drag handle', () => {
    render(<AndroidAboutSheet isOpen={true} onClose={vi.fn()} />);

    expect(screen.getByTestId('android-about-modal')).toHaveAttribute('role', 'dialog');
    expect(screen.getByTestId('android-about-modal')).toHaveAttribute('aria-modal', 'true');
    // Non-expandable: no drag handle / expand indicator
    expect(screen.queryByTestId('android-about-drag-handle')).toBeNull();
    expect(screen.getByText('About')).toBeInTheDocument();
    const titleEl = screen.getByText('About');
    const titleGroup = titleEl.closest('.android-about-title-group');
    expect(titleGroup).not.toBeNull();
    expect(titleGroup?.querySelector('.header-icon-badge .icon-info')).not.toBeNull();
    expect(screen.getByText('Lumark')).toBeInTheDocument();
    expect(screen.getByText('Version 0.1.0')).toBeInTheDocument();
    expect(screen.getByText('A clean and focused Markdown reader.')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Open and read your Markdown documents with a distraction-free interface. Organize your reading with tabs, navigate documents using the table of contents, search within files, and customize your reading experience with flexible display settings.'
      )
    ).toBeInTheDocument();
    expect(screen.getByText('Your documents stay on your device.')).toBeInTheDocument();
    expect(screen.getByTestId('android-about-dismiss')).toBeInTheDocument();
    expect(screen.getByTestId('android-about-close-btn')).toBeInTheDocument();
  });

  it('calls onClose on backdrop click, dismiss icon click, and footer close click', () => {
    const onClose = vi.fn();
    render(<AndroidAboutSheet isOpen={true} onClose={onClose} />);

    // Clicking inside the dialog does not close it
    fireEvent.click(screen.getByTestId('android-about-modal'));
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('android-about-backdrop'));
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId('android-about-dismiss'));
    expect(onClose).toHaveBeenCalledTimes(2);

    fireEvent.click(screen.getByTestId('android-about-close-btn'));
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it('opens from the Android drawer, closes on Back first, and preserves active tab state', () => {
    document.documentElement.classList.add('android-runtime');
    (window as unknown as { _wails?: { environment?: { OS?: string } } })._wails = {
      environment: { OS: 'android' },
    };
    const store = createTabStore();
    act(() => {
      store.openTab({
        filePath: '/docs/notes.md',
        filename: 'notes.md',
        content: '# Notes content',
      });
    });

    const { rerender } = render(<AppShell store={store} />);
    const initialTabId = store.getState().activeTabId;
    expect(initialTabId).not.toBeNull();

    // Open drawer -> tap About
    fireEvent.click(screen.getByTestId('android-menu-btn'));
    fireEvent.click(screen.getByTestId('drawer-item-about'));
    expect(screen.getByTestId('android-about-modal')).toBeInTheDocument();

    // Back closes About before navigating away from active document
    act(() => {
      const handled = dispatchBackPress();
      expect(handled).toBe(true);
    });

    // Wait for exit animation timer
    act(() => {
      vi.advanceTimersByTime(220);
    });
    rerender(<AppShell store={store} />);

    expect(screen.queryByTestId('android-about-modal')).toBeNull();
    expect(store.getState().activeTabId).toBe(initialTabId);
    expect(store.getState().tabs).toHaveLength(1);
  });

  it('does not render Android About sheet on desktop runtime', () => {
    document.documentElement.classList.remove('android-runtime');
    const store = createTabStore();
    render(<AppShell store={store} />);

    expect(screen.queryByTestId('android-menu-btn')).toBeNull();
    expect(screen.queryByTestId('android-about-modal')).toBeNull();
  });
});
