import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import * as fs from 'fs';
import * as path from 'path';
import { SettingsModal } from './SettingsModal';
import { SettingsStore, InMemorySettingsAdapter } from './settingsStore';
import { themeStore } from '../viewport/themeStore';
import { getActiveDirectionPreference } from '../direction/directionPreferences';
import { zoomController } from '../viewport/zoomController';
import { clearBackHandlersForTest, dispatchBackPress } from '../../utils/androidBack';

describe('SettingsModal Component', () => {
  let store: SettingsStore;
  let adapter: InMemorySettingsAdapter;

  beforeEach(() => {
    adapter = new InMemorySettingsAdapter({
      schemaVersion: 1,
      theme: 'system',
      defaultDirection: 'auto',
      defaultZoom: 1.0,
      restoreOpenTabs: true,
      openTabs: [],
      maxRecentFiles: 10,
    });
    store = new SettingsStore(adapter);
    themeStore.setTheme('system');
    zoomController.setZoom(100);
  });

  it('does not render when isOpen is false', () => {
    const handleClose = vi.fn();
    render(<SettingsModal isOpen={false} onClose={handleClose} store={store} />);
    expect(screen.queryByTestId('settings-modal')).toBeNull();
  });

  it('renders modal dialog with accessible attributes when isOpen is true', () => {
    const handleClose = vi.fn();
    render(<SettingsModal isOpen={true} onClose={handleClose} store={store} />);

    const dialog = screen.getByTestId('settings-modal');
    expect(dialog).toBeDefined();
    expect(dialog.getAttribute('role')).toBe('dialog');
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(screen.getByText('Preferences & Settings')).toBeDefined();
  });

  it('renders theme, direction, zoom, and tab restore controls', () => {
    render(<SettingsModal isOpen={true} onClose={vi.fn()} store={store} />);

    expect(screen.getByTestId('settings-theme-select')).toBeDefined();
    expect(screen.getByTestId('settings-direction-select')).toBeDefined();
    expect(screen.getByTestId('settings-zoom-select')).toBeDefined();
    expect(screen.getByTestId('settings-restore-tabs-checkbox')).toBeDefined();
  });

  it('updates theme setting and synchronizes with themeStore', async () => {
    render(<SettingsModal isOpen={true} onClose={vi.fn()} store={store} />);

    const themeSelect = screen.getByTestId('settings-theme-select') as HTMLSelectElement;
    expect(themeSelect.value).toBe('system');

    fireEvent.change(themeSelect, { target: { value: 'dark' } });

    await waitFor(() => {
      expect(store.getSettings().theme).toBe('dark');
      expect(themeStore.getPreference()).toBe('dark');
    });
  });

  it('updates direction setting and synchronizes with direction preferences', async () => {
    render(<SettingsModal isOpen={true} onClose={vi.fn()} store={store} />);

    const dirSelect = screen.getByTestId('settings-direction-select') as HTMLSelectElement;
    expect(dirSelect.value).toBe('auto');

    fireEvent.change(dirSelect, { target: { value: 'rtl' } });

    await waitFor(() => {
      expect(store.getSettings().defaultDirection).toBe('rtl');
      expect(getActiveDirectionPreference()).toBe('rtl');
    });
  });

  it('updates TOC position setting via segmented control', async () => {
    render(<SettingsModal isOpen={true} onClose={vi.fn()} store={store} />);

    const rightBtn = screen.getByTestId('settings-toc-pos-right');
    fireEvent.click(rightBtn);

    await waitFor(() => {
      expect(store.getSettings().tocPosition).toBe('right');
    });

    const autoBtn = screen.getByTestId('settings-toc-pos-auto');
    fireEvent.click(autoBtn);

    await waitFor(() => {
      expect(store.getSettings().tocPosition).toBe('auto');
    });

    const leftBtn = screen.getByTestId('settings-toc-pos-left');
    fireEvent.click(leftBtn);

    await waitFor(() => {
      expect(store.getSettings().tocPosition).toBe('left');
    });
  });

  it('updates content width setting via segmented control', async () => {
    render(<SettingsModal isOpen={true} onClose={vi.fn()} store={store} />);

    const narrowBtn = screen.getByTestId('settings-content-width-narrow');
    fireEvent.click(narrowBtn);

    await waitFor(() => {
      expect(store.getSettings().readingWidth).toBe('narrow');
    });

    const wideBtn = screen.getByTestId('settings-content-width-wide');
    fireEvent.click(wideBtn);

    await waitFor(() => {
      expect(store.getSettings().readingWidth).toBe('wide');
    });

    const mediumBtn = screen.getByTestId('settings-content-width-medium');
    fireEvent.click(mediumBtn);

    await waitFor(() => {
      expect(store.getSettings().readingWidth).toBe('medium');
    });
  });

  it('updates zoom setting and synchronizes with zoomController', async () => {
    render(<SettingsModal isOpen={true} onClose={vi.fn()} store={store} />);

    const zoomSelect = screen.getByTestId('settings-zoom-select') as HTMLSelectElement;
    expect(zoomSelect.value).toBe('1');

    fireEvent.change(zoomSelect, { target: { value: '1.5' } });

    await waitFor(() => {
      expect(store.getSettings().defaultZoom).toBe(1.5);
      expect(zoomController.getZoom()).toBe(150);
    });
  });

  it('toggles restoreOpenTabs checkbox', async () => {
    render(<SettingsModal isOpen={true} onClose={vi.fn()} store={store} />);

    const checkbox = screen.getByTestId('settings-restore-tabs-checkbox') as HTMLInputElement;
    expect(checkbox.checked).toBe(true);

    fireEvent.click(checkbox);

    await waitFor(() => {
      expect(store.getSettings().restoreOpenTabs).toBe(false);
    });
  });

  it('shows clear confirmation when Reset to Defaults is clicked and cancels correctly', async () => {
    render(<SettingsModal isOpen={true} onClose={vi.fn()} store={store} />);

    // Modify a setting first
    const themeSelect = screen.getByTestId('settings-theme-select') as HTMLSelectElement;
    fireEvent.change(themeSelect, { target: { value: 'dark' } });
    await waitFor(() => {
      expect(store.getSettings().theme).toBe('dark');
    });

    // Click Reset
    const resetBtn = screen.getByTestId('settings-reset-btn');
    fireEvent.click(resetBtn);

    // Confirmation dialog appears
    const confirmBox = screen.getByTestId('settings-reset-confirm-box');
    expect(confirmBox).toBeDefined();
    expect(screen.getByTestId('settings-confirm-reset-btn')).toBeDefined();
    expect(screen.getByTestId('settings-cancel-reset-btn')).toBeDefined();

    // Click cancel
    const cancelBtn = screen.getByTestId('settings-cancel-reset-btn');
    fireEvent.click(cancelBtn);

    expect(screen.queryByTestId('settings-reset-confirm-box')).toBeNull();
    // Theme should still be dark
    expect(store.getSettings().theme).toBe('dark');
  });

  it('toggles showTableOfContents checkbox', async () => {
    render(<SettingsModal isOpen={true} onClose={vi.fn()} store={store} />);

    const checkbox = screen.getByTestId('settings-show-toc-checkbox') as HTMLInputElement;
    expect(checkbox.checked).toBe(true);

    fireEvent.click(checkbox);

    await waitFor(() => {
      expect(store.getSettings().showTableOfContents).toBe(false);
    });
  });

  it('resets preferences to canonical defaults on confirmation', async () => {
    render(<SettingsModal isOpen={true} onClose={vi.fn()} store={store} />);

    // Mutate multiple settings
    await act(async () => {
      await store.updateSettings({
        theme: 'dark',
        defaultDirection: 'rtl',
        defaultZoom: 1.5,
        restoreOpenTabs: false,
        maxRecentFiles: 25,
      });
    });

    // Click Reset to Defaults
    fireEvent.click(screen.getByTestId('settings-reset-btn'));

    // Click Confirm Reset
    const confirmBtn = screen.getByTestId('settings-confirm-reset-btn');
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      const current = store.getSettings();
      expect(current.theme).toBe('system');
      expect(current.defaultDirection).toBe('auto');
      expect(current.defaultZoom).toBe(1.0);
      expect(current.restoreOpenTabs).toBe(true);
      expect(current.maxRecentFiles).toBe(50);
      expect(themeStore.getPreference()).toBe('system');
      expect(zoomController.getZoom()).toBe(100);
    });
  });

  it('calls onClose when close button or done button is clicked', () => {
    const handleClose = vi.fn();
    render(<SettingsModal isOpen={true} onClose={handleClose} store={store} />);

    fireEvent.click(screen.getByTestId('settings-close-btn'));
    expect(handleClose).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId('settings-done-btn'));
    expect(handleClose).toHaveBeenCalledTimes(2);
  });

  it('closes on Escape key press', () => {
    const handleClose = vi.fn();
    render(<SettingsModal isOpen={true} onClose={handleClose} store={store} />);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(handleClose).toHaveBeenCalledTimes(1);
  });

  it('closes on clicking the backdrop', () => {
    const handleClose = vi.fn();
    render(<SettingsModal isOpen={true} onClose={handleClose} store={store} />);

    const backdrop = screen.getByTestId('settings-modal-backdrop');
    fireEvent.click(backdrop);
    expect(handleClose).toHaveBeenCalledTimes(1);
  });
});

describe('SettingsModal Android Full-Screen Page (P3.1.5 / P3.1.6)', () => {
  let store: SettingsStore;
  let saveSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    clearBackHandlersForTest();
    document.documentElement.classList.add('android-runtime');
    (window as unknown as { _wails?: { environment?: { OS?: string } } })._wails = {
      environment: { OS: 'android' },
    };
    const adapter = new InMemorySettingsAdapter({
      schemaVersion: 1,
      theme: 'system',
      defaultDirection: 'auto',
      defaultZoom: 1.0,
      restoreOpenTabs: true,
      openTabs: [],
      maxRecentFiles: 10,
      showToc: true,
      showTableOfContents: true,
    });
    saveSpy = vi.spyOn(adapter, 'saveSettings');
    store = new SettingsStore(adapter);
  });

  afterEach(() => {
    clearBackHandlersForTest();
    document.documentElement.classList.remove('android-runtime');
    delete (window as unknown as { _wails?: unknown })._wails;
    saveSpy.mockRestore();
  });

  it('opens as a standalone full-screen page with no sheet handle or top-right close button and closes on Android Back', () => {
    const handleClose = vi.fn();
    render(<SettingsModal isOpen={true} onClose={handleClose} store={store} />);

    const modal = screen.getByTestId('settings-modal');
    expect(modal).toHaveAttribute('data-presentation', 'page');
    expect(modal).toHaveClass('is-android-page');
    expect(screen.queryByTestId('settings-sheet-handle')).toBeNull();
    expect(screen.queryByTestId('settings-close-btn')).toBeNull();

    act(() => {
      const handled = dispatchBackPress();
      expect(handled).toBe(true);
    });
    expect(handleClose).toHaveBeenCalledTimes(1);
  });

  it('renders a single Done action in the Android footer and closes without artificial saveSettings (P3.2)', async () => {
    const handleClose = vi.fn();
    render(<SettingsModal isOpen={true} onClose={handleClose} store={store} />);

    expect(screen.queryByTestId('settings-back-btn')).toBeNull();
    expect(screen.queryByTestId('settings-save-btn')).toBeNull();
    const doneBtn = screen.getByTestId('settings-done-btn');
    expect(doneBtn).toHaveTextContent('Done');

    // Changes are persisted immediately as the user toggles them
    saveSpy.mockClear();
    fireEvent.click(screen.getByTestId('settings-restore-tabs-checkbox'));
    await waitFor(() => {
      expect(saveSpy).toHaveBeenCalledTimes(1);
    });

    // Pressing Done closes cleanly without triggering an extra artificial save
    saveSpy.mockClear();
    fireEvent.click(doneBtn);
    expect(handleClose).toHaveBeenCalledTimes(1);
    expect(saveSpy).not.toHaveBeenCalled();
  });

  it('places Reset in a separate destructive card below settings controls with confirmation preserved', async () => {
    const handleClose = vi.fn();
    render(<SettingsModal isOpen={true} onClose={handleClose} store={store} />);

    const body = document.querySelector('.settings-modal-body');
    const footer = document.querySelector('.settings-modal-footer');
    const resetCard = screen.getByTestId('settings-reset-card');
    const resetBtn = screen.getByTestId('settings-reset-btn');

    expect(body).toContainElement(resetCard);
    expect(footer).not.toContainElement(resetCard);
    expect(resetCard).toContainElement(resetBtn);

    fireEvent.click(resetBtn);
    expect(screen.getByTestId('settings-reset-confirm-box')).toBeInTheDocument();
    expect(handleClose).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('settings-cancel-reset-btn'));
    expect(screen.queryByTestId('settings-reset-confirm-box')).toBeNull();

    // Confirm reset works cleanly without closing page
    await act(async () => {
      await store.updateSettings({ defaultDirection: 'rtl' });
    });
    fireEvent.click(screen.getByTestId('settings-reset-btn'));
    fireEvent.click(screen.getByTestId('settings-confirm-reset-btn'));
    await waitFor(() => {
      expect(store.getSettings().defaultDirection).toBe('auto');
    });
    expect(handleClose).not.toHaveBeenCalled();
  });

  it('hides Show Table of Contents and stray divider while preserving underlying preference', () => {
    render(<SettingsModal isOpen={true} onClose={vi.fn()} store={store} />);

    const card = screen.getByTestId('settings-toggles-card');
    expect(screen.queryByTestId('settings-show-toc-checkbox')).toBeNull();
    expect(screen.queryByText('Show Table of Contents')).toBeNull();
    expect(card.querySelector('.setting-toggle-divider')).toBeNull();

    // Restore tabs remains available
    expect(screen.getByTestId('settings-restore-tabs-checkbox')).toBeInTheDocument();

    // Underlying preference is preserved
    expect(store.getSettings().showTableOfContents).toBe(true);
    expect(store.getSettings().showToc).toBe(true);
  });

  it('defines Android full-screen page CSS rules scoped to html.android-runtime without rounded top corners', () => {
    const css = fs.readFileSync(path.resolve(__dirname, 'preferences.css'), 'utf-8');
    expect(css).toContain('settings-page-enter');
    expect(css).not.toContain('settings-sheet-slide-up');
    expect(css).toMatch(/html\.android-runtime\s+\.settings-modal-container[\s\S]*?border-radius:\s*0;/);
    expect(css).toMatch(/html\.android-runtime\s+\.settings-modal-body[\s\S]*?overflow-y:\s*auto;/);
    expect(css).toMatch(/html\.android-runtime\s+\.settings-modal-body[\s\S]*?overscroll-behavior:\s*contain;/);
    expect(css).toMatch(/html\.android-runtime\s+\.settings-modal-footer[\s\S]*?env\(safe-area-inset-bottom/);
    expect(css).toMatch(/@media\s*\(orientation:\s*landscape\)/);
  });
});
