import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { AndroidHomeView } from './AndroidHomeView';
import { AppShell } from './AppShell';
import { createTabStore, TabStore } from '../tabs/tabStore';
import { dispatchBackPress } from '../../utils/androidBack';

function enableAndroidRuntime() {
  document.documentElement.classList.add('android-runtime');
  (window as unknown as { _wails?: { environment: { OS: string } } })._wails = {
    environment: { OS: 'android' },
  };
}

function disableAndroidRuntime() {
  document.documentElement.classList.remove('android-runtime');
  delete (window as unknown as { _wails?: unknown })._wails;
}

describe('AndroidHomeView (P3.1.4)', () => {
  let store: TabStore;

  beforeEach(() => {
    store = createTabStore();
    enableAndroidRuntime();
  });

  afterEach(() => {
    disableAndroidRuntime();
  });

  it('displays the simplified Lumark brand header and no old clutter', () => {
    render(<AndroidHomeView onOpenFile={vi.fn()} recentFiles={[]} />);

    expect(screen.getByTestId('android-home-brand')).toBeInTheDocument();
    expect(screen.getByTestId('app-logo')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Lumark' })).toBeInTheDocument();

    // Old EmptyState clutter must not be rendered on Android Home
    expect(screen.queryByRole('heading', { name: /open document/i })).toBeNull();
    expect(screen.queryByText(/drop markdown/i)).toBeNull();
    expect(screen.queryByRole('region', { name: /keyboard shortcuts/i })).toBeNull();
    expect(screen.queryByText(/preview diagrams/i)).toBeNull();
  });

  it('renders a single prominent Open File button in the bottom footer and invokes onOpenFile', () => {
    const onOpenFile = vi.fn();
    render(<AndroidHomeView onOpenFile={onOpenFile} recentFiles={[]} />);

    const scrollRegion = screen.getByTestId('android-home-scroll');
    const footer = screen.getByTestId('android-home-footer');
    const openButtons = screen.getAllByRole('button', { name: /open markdown file/i });
    expect(openButtons).toHaveLength(1);
    expect(footer).toContainElement(openButtons[0]);
    expect(scrollRegion).not.toContainElement(openButtons[0]);
    expect(
      scrollRegion.compareDocumentPosition(footer) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();

    fireEvent.click(openButtons[0]);
    expect(onOpenFile).toHaveBeenCalledTimes(1);
  });

  it('places the Lumark brand heading below the centered logo and keeps it fixed outside the recents scroll area', () => {
    render(<AndroidHomeView onOpenFile={vi.fn()} recentFiles={[]} />);

    const brand = screen.getByTestId('android-home-brand');
    const logo = screen.getByTestId('app-logo');
    const heading = screen.getByRole('heading', { level: 1, name: 'Lumark' });
    const scrollRegion = screen.getByTestId('android-home-scroll');

    expect(brand).toContainElement(logo);
    expect(brand).toContainElement(heading);
    expect(scrollRegion).not.toContainElement(brand);
    expect(
      logo.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    expect(
      brand.compareDocumentPosition(scrollRegion) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  it('keeps both the brand header and Open File button outside the scrollable Recent Files list', () => {
    const manyFiles = Array.from({ length: 25 }, (_, i) => ({
      filePath: `/data/user/0/com.lumark.app/files/docs/${String(i).padStart(16, '0')}/doc-${i}.md`,
      filename: `doc-${i}.md`,
    }));

    render(<AndroidHomeView onOpenFile={vi.fn()} recentFiles={manyFiles} />);

    const brand = screen.getByTestId('android-home-brand');
    const scrollRegion = screen.getByTestId('android-home-scroll');
    const footer = screen.getByTestId('android-home-footer');
    const openBtn = screen.getByTestId('android-home-open-btn');

    expect(scrollRegion).not.toContainElement(brand);
    expect(scrollRegion).toContainElement(screen.getByTestId('empty-recent-item-doc-24.md'));
    expect(footer).toContainElement(openBtn);
    expect(scrollRegion).not.toContainElement(openBtn);
  });

  it('hides the Ready status footer on Android Home while keeping desktop status footer unchanged', () => {
    const { unmount } = render(<AppShell store={store} recentFiles={[]} />);

    expect(screen.getByTestId('android-home-brand')).toBeInTheDocument();
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.queryByText('Ready')).toBeNull();

    unmount();

    disableAndroidRuntime();
    render(<AppShell store={store} recentFiles={[]} />);

    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.getByText('Ready')).toBeInTheDocument();
  });

  it('renders minimal empty state when no recent files exist', () => {
    render(<AndroidHomeView onOpenFile={vi.fn()} recentFiles={[]} />);

    expect(screen.getByTestId('android-no-recents')).toHaveTextContent('No recent files');
    expect(screen.queryByTestId('empty-clear-recents-btn')).toBeNull();
  });

  it('displays recent filenames and optional last-opened date without internal cache paths', () => {
    const onSelect = vi.fn();
    const onRemove = vi.fn();
    const cachePath = '/data/user/0/com.lumark.app/files/docs/a1b2c3d4e5f60708/notes.md';
    const todayIso = new Date().toISOString();

    render(
      <AndroidHomeView
        recentFiles={[
          {
            filePath: cachePath,
            filename: 'notes.md',
            lastOpenedAt: todayIso,
            exists: true,
          },
        ]}
        onSelectRecentFile={onSelect}
        onRemoveRecentFile={onRemove}
      />
    );

    expect(screen.getByText('notes.md')).toBeInTheDocument();
    expect(screen.getByText('Today')).toBeInTheDocument();
    // Internal Android cache path must never be visible in DOM text
    expect(screen.queryByText(cachePath)).toBeNull();

    // Selecting row invokes onSelectRecentFile with internal path
    fireEvent.click(screen.getByTestId('empty-recent-item-notes.md'));
    expect(onSelect).toHaveBeenCalledWith(cachePath);

    // Removing row does not trigger open
    onSelect.mockClear();
    fireEvent.click(screen.getByTestId('empty-remove-recent-notes.md'));
    expect(onRemove).toHaveBeenCalledWith(cachePath);
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('renders missing recent files gracefully with badge and still allows opening/removing', () => {
    const onSelect = vi.fn();
    const missingPath = '/data/user/0/com.lumark.app/files/docs/1111222233334444/deleted.md';

    render(
      <AndroidHomeView
        recentFiles={[
          {
            filePath: missingPath,
            filename: 'deleted.md',
            exists: false,
          },
        ]}
        onSelectRecentFile={onSelect}
      />
    );

    const item = screen.getByTestId('empty-recent-item-deleted.md');
    expect(item).toHaveClass('is-missing');
    expect(screen.getByTestId('empty-missing-badge')).toHaveTextContent('Missing on disk');

    fireEvent.click(item);
    expect(onSelect).toHaveBeenCalledWith(missingPath);
  });

  it('keeps independent files with identical filenames separate and supports long/RTL filenames', () => {
    const onSelect = vi.fn();
    const pathA = '/data/user/0/com.lumark.app/files/docs/aaaa000000000001/readme.md';
    const pathB = '/data/user/0/com.lumark.app/files/docs/bbbb000000000002/readme.md';
    const persianName = 'گزارش-فنی-خیلی-طولانی-برای-آزمایش-نمایش-راست-به-چپ-در-اندروید.md';
    const pathPersian = `/data/user/0/com.lumark.app/files/docs/cccc000000000003/${persianName}`;

    render(
      <AndroidHomeView
        recentFiles={[
          { filePath: pathA, filename: 'readme.md' },
          { filePath: pathB, filename: 'readme.md' },
          { filePath: pathPersian, filename: persianName },
        ]}
        onSelectRecentFile={onSelect}
      />
    );

    const items = screen.getAllByTestId('empty-recent-item-readme.md');
    expect(items).toHaveLength(2);

    fireEvent.click(items[0]);
    expect(onSelect).toHaveBeenLastCalledWith(pathA);

    fireEvent.click(items[1]);
    expect(onSelect).toHaveBeenLastCalledWith(pathB);

    const persianEl = screen.getByText(persianName);
    expect(persianEl).toBeInTheDocument();
    expect(persianEl).toHaveAttribute('dir', 'auto');
  });

  it('activates existing tab when selecting an already-open document from Home in AppShell', () => {
    const fileA = '/data/user/0/com.lumark.app/files/docs/aaa/a.md';
    const fileB = '/data/user/0/com.lumark.app/files/docs/bbb/b.md';

    render(
      <AppShell
        store={store}
        recentFiles={[
          { filePath: fileA, filename: 'a.md' },
          { filePath: fileB, filename: 'b.md' },
        ]}
        onSelectRecentFile={(path) => {
          const tab = store.openTab({ filePath: path });
          store.switchTab(tab.id);
        }}
      />
    );

    act(() => {
      store.openTab({ filePath: fileA, filename: 'a.md', content: 'Doc A' });
      store.openTab({ filePath: fileB, filename: 'b.md', content: 'Doc B' });
    });

    expect(store.getState().tabs).toHaveLength(2);

    // First Back from active document navigates to Home while keeping tabs
    act(() => {
      const handled = dispatchBackPress();
      expect(handled).toBe(true);
    });

    expect(store.getState().activeTabId).toBeNull();
    expect(store.getState().tabs).toHaveLength(2);
    expect(screen.getByTestId('android-home-brand')).toBeInTheDocument();

    // Selecting already-open recent file activates existing tab without duplicating
    fireEvent.click(screen.getByTestId('empty-recent-item-a.md'));
    expect(store.getState().tabs).toHaveLength(2);
    expect(store.getActiveTab()?.filePath).toBe(fileA);

    // Back from Home allows root exit handler (returns false)
    act(() => {
      expect(dispatchBackPress()).toBe(true); // Document -> Home
    });
    expect(store.getState().activeTabId).toBeNull();
    act(() => {
      expect(dispatchBackPress()).toBe(false); // Home -> root exit
    });
  });

  it('keeps desktop EmptyState completely unchanged when not on Android', () => {
    disableAndroidRuntime();

    render(<AppShell store={store} recentFiles={[]} />);

    expect(screen.queryByTestId('android-home-brand')).toBeNull();
    expect(screen.getByRole('heading', { level: 2, name: /open document/i })).toBeInTheDocument();
    expect(screen.getByText(/drop markdown \(\.md\) files here/i)).toBeInTheDocument();
    expect(screen.getByRole('region', { name: /keyboard shortcuts/i })).toBeInTheDocument();
    expect(screen.getByText(/no recent documents/i)).toBeInTheDocument();
  });

  it('renders Open File as a bottom primary action button after nav destinations and omits Offline-first label (P3.1.7)', () => {
    const onOpenFile = vi.fn();
    render(<AppShell store={store} onOpenFile={onOpenFile} recentFiles={[]} />);

    fireEvent.click(screen.getByTestId('android-menu-btn'));
    const drawer = screen.getByTestId('android-nav-drawer');
    const drawerOpenBtn = screen.getByTestId('drawer-item-open-file');
    const homeBtn = screen.getByTestId('drawer-item-home');
    const aboutBtn = screen.getByTestId('drawer-item-about');

    expect(drawerOpenBtn).toHaveTextContent('Open File');
    expect(drawerOpenBtn).toHaveClass('android-drawer-open-btn');
    expect(drawerOpenBtn).not.toHaveClass('active');
    expect(drawerOpenBtn).not.toHaveClass('android-drawer-item');
    // Home remains the active navigation destination
    expect(homeBtn).toHaveClass('active');

    // Offline-first label removed from drawer footer
    expect(drawer.textContent).not.toMatch(/offline-first/i);
    expect(drawer.textContent).toContain('Version 0.1.0');

    // Appears after navigation destinations (Home, Settings, About)
    expect(
      aboutBtn.compareDocumentPosition(drawerOpenBtn) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();

    // Matches the Home screen folder-open icon
    const homeOpenBtn = screen.getByTestId('android-home-open-btn');
    expect(drawerOpenBtn.querySelector('svg')).toHaveClass('icon-folder-open');
    expect(homeOpenBtn.querySelector('svg')).toHaveClass('icon-folder-open');

    // Visual action footer separates Open File from navigation items
    expect(drawer.querySelector('.android-drawer-action-footer')).not.toBeNull();

    // Closes drawer and invokes the same file-picker handler
    fireEvent.click(drawerOpenBtn);
    expect(screen.queryByTestId('android-nav-drawer')).toBeNull();
    expect(onOpenFile).toHaveBeenCalledTimes(1);
  });

  it('scopes global WebView blue tap-highlight removal to html.android-runtime', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const css = fs.readFileSync(path.resolve(__dirname, 'shell.css'), 'utf-8');
    expect(css).toMatch(/html\.android-runtime,\s*html\.android-runtime\s*\*\s*\{\s*-webkit-tap-highlight-color:\s*transparent;\s*\}/);
  });

  it('removes redundant top-bar Lumark identity on Home while keeping Search accessible (P3.2)', () => {
    render(<AppShell store={store} recentFiles={[]} />);

    // Single authoritative Lumark brand heading lives inside AndroidHomeView
    expect(screen.getByTestId('android-home-brand')).toBeInTheDocument();
    expect(screen.queryByTestId('app-brand-btn')).toBeNull();

    // Search action stays visible on Home
    const searchBtn = screen.getByTestId('android-search-btn');
    expect(searchBtn).toBeInTheDocument();
    expect(searchBtn).toHaveAttribute('aria-label', 'Search recent files');
  });

  it('filters Recent Files case-insensitively on Home, shows empty state, and restores list on clear (P3.2)', () => {
    const onSelect = vi.fn();
    render(
      <AppShell
        store={store}
        recentFiles={[
          { filePath: '/docs/Alpha-Guide.md', filename: 'Alpha-Guide.md' },
          { filePath: '/docs/beta-notes.md', filename: 'beta-notes.md' },
          { filePath: '/docs/gamma.md', filename: 'gamma.md' },
        ]}
        onSelectRecentFile={onSelect}
      />
    );

    // Open Home search via persistent top-bar search button
    fireEvent.click(screen.getByTestId('android-search-btn'));
    const input = screen.getByTestId('android-home-search-input');

    // Case-insensitive match
    fireEvent.change(input, { target: { value: 'ALPHA' } });
    expect(screen.getByTestId('empty-recent-item-Alpha-Guide.md')).toBeInTheDocument();
    expect(screen.queryByTestId('empty-recent-item-beta-notes.md')).toBeNull();
    expect(screen.queryByTestId('empty-recent-item-gamma.md')).toBeNull();

    // No matching entries state
    fireEvent.change(input, { target: { value: 'does-not-exist' } });
    expect(screen.getByTestId('android-no-matching-recents')).toHaveTextContent(
      'No matching recent files'
    );

    // Clear restores full list
    fireEvent.click(screen.getByTestId('android-home-search-clear'));
    expect(screen.getByTestId('empty-recent-item-Alpha-Guide.md')).toBeInTheDocument();
    expect(screen.getByTestId('empty-recent-item-beta-notes.md')).toBeInTheDocument();
    expect(screen.getByTestId('empty-recent-item-gamma.md')).toBeInTheDocument();

    // Selecting still works
    fireEvent.click(screen.getByTestId('empty-recent-item-beta-notes.md'));
    expect(onSelect).toHaveBeenCalledWith('/docs/beta-notes.md');
  });

  it('shows minimal startup surface instead of Home while Android startup restoration is in progress (P3.2)', () => {
    render(<AppShell store={store} isRestoring={true} recentFiles={[]} />);

    expect(screen.getByTestId('android-startup-surface')).toBeInTheDocument();
    expect(screen.queryByTestId('android-home-brand')).toBeNull();
    expect(screen.queryByTestId('android-home-recents')).toBeNull();
  });
});
