import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { MarkdownViewer } from '../rendering/MarkdownViewer';
import { TableOfContents, computeHeadingScrollTop } from './TableOfContents';
import { defaultToastStore } from '../notifications';
import { zoomController } from '../viewport/zoomController';
import { clearAllTabViewStates, saveTabViewState, getTabViewState } from '../tabs/tabViewState';

describe('Table of Contents Click Navigation & Native Scroll Alignment', () => {
  const originalMatchMedia = window.matchMedia;

  beforeEach(() => {
    window.matchMedia = vi.fn().mockImplementation((query) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
    localStorage.clear();
    zoomController.resetZoom();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    window.matchMedia = originalMatchMedia;
    localStorage.clear();
    zoomController.resetZoom();
  });

    it('scrolls document target into view with scrollIntoView behavior and synchronizes active outline state', () => {
      const markdown = `
# Getting Started

Welcome to the guide.

## Installation

Run the installer.

## Configuration

Set options.
`;

      render(
        <MarkdownViewer
          document={{ filename: 'guide.md', content: markdown }}
          showToc={true}
        />
      );

      const installLink = screen.getByTestId('toc-link-installation');
      expect(installLink).toBeInTheDocument();
      expect(installLink).not.toHaveClass('active');

      const installHeading = document.getElementById('installation')!;
      expect(installHeading).not.toBeNull();
      installHeading.scrollIntoView = vi.fn();
      const scrollSpy = vi.spyOn(installHeading, 'scrollIntoView');

      // Click Installation outline link
      fireEvent.click(installLink);

      // Verify target scrollIntoView called with smooth behavior and start block
      expect(scrollSpy).toHaveBeenCalledTimes(1);
      expect(scrollSpy).toHaveBeenCalledWith({
        behavior: 'smooth',
        block: 'start',
      });

      // Verify active class immediately updated
      expect(installLink).toHaveClass('active');
      expect(installLink).toHaveAttribute('aria-current', 'location');
    });

      it('invokes scrollIntoView reliably across different zoom levels', () => {
        const markdown = `
# Introduction

Paragraph.

## Deep Section

Deep content.
`;

        zoomController.setZoom(150);

        const { unmount } = render(
          <MarkdownViewer
            document={{ filename: 'zoom-test.md', content: markdown }}
            showToc={true}
          />
        );

        const deepHeading = document.getElementById('deep-section')!;
        deepHeading.scrollIntoView = vi.fn();
        const scrollSpy = vi.spyOn(deepHeading, 'scrollIntoView');

        const deepLink = screen.getByTestId('toc-link-deep-section');
        fireEvent.click(deepLink);

        expect(scrollSpy).toHaveBeenCalledTimes(1);
        expect(scrollSpy).toHaveBeenCalledWith({
          behavior: 'smooth',
          block: 'start',
        });

        unmount();

        // Zoom test at 75%
        zoomController.setZoom(75);

        render(
          <MarkdownViewer
            document={{ filename: 'zoom-test-2.md', content: markdown }}
            showToc={true}
          />
        );

        const deepHeading75 = document.getElementById('deep-section')!;
        deepHeading75.scrollIntoView = vi.fn();
        const scrollSpy75 = vi.spyOn(deepHeading75, 'scrollIntoView');

        const deepLink75 = screen.getByTestId('toc-link-deep-section');
        fireEvent.click(deepLink75);

        expect(scrollSpy75).toHaveBeenCalledTimes(1);
        expect(scrollSpy75).toHaveBeenCalledWith({
          behavior: 'smooth',
          block: 'start',
        });
      });

      it('respects prefers-reduced-motion with behavior auto', () => {
        window.matchMedia = vi.fn().mockImplementation((query) => ({
          matches: query === '(prefers-reduced-motion: reduce)',
          media: query,
          onchange: null,
          addListener: vi.fn(),
          removeListener: vi.fn(),
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
          dispatchEvent: vi.fn(),
        }));

        const markdown = `# Title\n\n## Next`;
        render(<MarkdownViewer document={{ filename: 'motion.md', content: markdown }} showToc={true} />);

        const nextHeading = document.getElementById('next')!;
        nextHeading.scrollIntoView = vi.fn();
        const scrollSpy = vi.spyOn(nextHeading, 'scrollIntoView');

        fireEvent.click(screen.getByTestId('toc-link-next'));

        expect(scrollSpy).toHaveBeenCalledWith({
          behavior: 'auto',
          block: 'start',
        });
      });

      it('triggers diagnostic toast notification when localStorage.debugOutline is enabled', async () => {
        localStorage.setItem('debugOutline', '1');
        const toastSpy = vi.spyOn(defaultToastStore, 'showInfo');

        const markdown = `# Title\n\n## Section One`;
        render(<MarkdownViewer document={{ filename: 'diag.md', content: markdown }} showToc={true} />);

        const sectionHeading = document.getElementById('section-one')!;
        sectionHeading.scrollIntoView = vi.fn();

        fireEvent.click(screen.getByTestId('toc-link-section-one'));

        await waitFor(() => {
          expect(toastSpy).toHaveBeenCalledTimes(1);
          expect(toastSpy.mock.calls[0][0]).toContain('[Outline Debug]');
          expect(toastSpy.mock.calls[0][0]).toContain('Target: "section-one"');
          expect(toastSpy.mock.calls[0][0]).toContain('scrollIntoView dispatched');
        });
      });

        it('ensures target heading is strictly contained in .markdown-content and not .markdown-viewport directly', () => {
          const markdown = `# Title\n\n## Custom Offset Heading`;
          render(<MarkdownViewer document={{ filename: 'offset.md', content: markdown }} showToc={true} />);

          const targetHeading = document.getElementById('custom-offset-heading')!;
          targetHeading.scrollIntoView = vi.fn();
          const scrollSpy = vi.spyOn(targetHeading, 'scrollIntoView');

          const contentScroller = screen.getByTestId('markdown-content');
          expect(contentScroller).toBeInTheDocument();
          expect(contentScroller.contains(targetHeading)).toBe(true);

          fireEvent.click(screen.getByTestId('toc-link-custom-offset-heading'));

          expect(scrollSpy).toHaveBeenCalledWith({
            behavior: 'smooth',
            block: 'start',
          });
        });

  it('mutes intermediate scroll and intersection events during programmatic click-to-jump (Bug 7)', () => {
    const markdown = `
# Section 1
Content 1

## Section 2
Content 2

## Section 3
Content 3

## Section 4
Content 4
`;

    render(<MarkdownViewer document={{ filename: 'mute-test.md', content: markdown }} showToc={true} />);

    const link4 = screen.getByTestId('toc-link-section-4');
    const link2 = screen.getByTestId('toc-link-section-2');
    const heading4 = document.getElementById('section-4')!;
    heading4.scrollIntoView = vi.fn();

    // Click section 4
    fireEvent.click(link4);

    // Immediately section 4 must be active
    expect(link4).toHaveClass('active');
    expect(link2).not.toHaveClass('active');

    // Simulate intermediate scroll events on .markdown-content while smooth scroll is animating
    const content = screen.getByTestId('markdown-content');
    fireEvent.scroll(content);

    // Section 4 must still remain active (not cleared to null or intermediate items)
    expect(link4).toHaveClass('active');
    expect(link2).not.toHaveClass('active');

    // Dispatch scrollend event to complete the programmatic scroll
    fireEvent(content, new Event('scrollend'));

    // Section 4 is still active
    expect(link4).toHaveClass('active');
  });

  it('scrolls the TOC rail back to top (scrollTop=0) when first heading becomes active (Bug 5)', () => {
    const markdown = `
# First Title
Intro

## Second Title
More content
`;

    render(<MarkdownViewer document={{ filename: 'scroll-top.md', content: markdown }} showToc={true} />);

    const rail = screen.getByTestId('toc-sidebar');
    const scrollToSpy = vi.fn();
    rail.scrollTo = scrollToSpy;

    // Simulate clicking second section
    const link2 = screen.getByTestId('toc-link-second-title');
    const heading2 = document.getElementById('second-title')!;
    heading2.scrollIntoView = vi.fn();
    fireEvent.click(link2);

    expect(link2).toHaveClass('active');

    // Simulate clicking first section
    const link1 = screen.getByTestId('toc-link-first-title');
    const heading1 = document.getElementById('first-title')!;
    heading1.scrollIntoView = vi.fn();
    fireEvent.click(link1);

    expect(link1).toHaveClass('active');
    expect(scrollToSpy).toHaveBeenCalledWith({
      top: 0,
      behavior: 'smooth',
    });
  });

  it('scrolls the markdown container directly both downward and upward including nested headings (P3.1.7)', () => {
    const markdown = `
# Top Heading
Intro

## Nested Section
Middle

### Deep Heading
Details

## Bottom Heading
End
`;

    render(<MarkdownViewer document={{ filename: 'bidir.md', content: markdown }} showToc={true} />);

    const content = screen.getByTestId('markdown-content');
    Object.defineProperty(content, 'scrollHeight', { value: 2400, configurable: true });
    Object.defineProperty(content, 'clientHeight', { value: 600, configurable: true });
    let currentScrollTop = 0;
    Object.defineProperty(content, 'scrollTop', {
      get: () => currentScrollTop,
      set: (v: number) => {
        currentScrollTop = v;
      },
      configurable: true,
    });
    const scrollToSpy = vi.fn(({ top }: { top: number }) => {
      currentScrollTop = top;
    });
    content.scrollTo = scrollToSpy as unknown as typeof content.scrollTo;

    content.getBoundingClientRect = () =>
      ({ top: 0, bottom: 600, left: 0, right: 400, width: 400, height: 600, x: 0, y: 0, toJSON: () => ({}) } as DOMRect);

    const topHeading = document.getElementById('top-heading')!;
    const deepHeading = document.getElementById('deep-heading')!;
    const bottomHeading = document.getElementById('bottom-heading')!;

    topHeading.getBoundingClientRect = () =>
      ({ top: 40 - currentScrollTop, bottom: 80 - currentScrollTop, left: 0, right: 400, width: 400, height: 40, x: 0, y: 0, toJSON: () => ({}) } as DOMRect);
    deepHeading.getBoundingClientRect = () =>
      ({ top: 900 - currentScrollTop, bottom: 940 - currentScrollTop, left: 0, right: 400, width: 400, height: 40, x: 0, y: 0, toJSON: () => ({}) } as DOMRect);
    bottomHeading.getBoundingClientRect = () =>
      ({ top: 1700 - currentScrollTop, bottom: 1740 - currentScrollTop, left: 0, right: 400, width: 400, height: 40, x: 0, y: 0, toJSON: () => ({}) } as DOMRect);

    // 1. Navigate top -> bottom
    fireEvent.click(screen.getByTestId('toc-link-bottom-heading'));
    expect(scrollToSpy).toHaveBeenLastCalledWith({ top: 1700, behavior: 'smooth' });
    expect(currentScrollTop).toBe(1700);

    // 2. Navigate bottom -> nested deep heading (upward)
    fireEvent.click(screen.getByTestId('toc-link-deep-heading'));
    expect(scrollToSpy).toHaveBeenLastCalledWith({ top: 900, behavior: 'smooth' });
    expect(currentScrollTop).toBe(900);

    // 3. Navigate deep heading -> top heading (upward)
    fireEvent.click(screen.getByTestId('toc-link-top-heading'));
    expect(scrollToSpy).toHaveBeenLastCalledWith({ top: 40, behavior: 'smooth' });
    expect(currentScrollTop).toBe(40);

    // 4. Repeated click on same heading scrolls reliably again
    currentScrollTop = 500;
    fireEvent.click(screen.getByTestId('toc-link-top-heading'));
    expect(scrollToSpy).toHaveBeenLastCalledWith({ top: 40, behavior: 'smooth' });
  });

  describe('P3.1.8 Android TOC sheet scroll & zoom regression tests', () => {
    beforeEach(() => {
      clearAllTabViewStates();
      document.documentElement.classList.add('android-runtime');
      (window as unknown as { _wails?: { environment?: { OS?: string } } })._wails = {
        environment: { OS: 'android' },
      };
    });

    afterEach(() => {
      document.documentElement.classList.remove('android-runtime');
      delete (window as unknown as { _wails?: unknown })._wails;
      clearAllTabViewStates();
      vi.useRealTimers();
    });

    it('scrolls TOC list downward, upward, and retains list scroll position across close/reopen', () => {
      const items = Array.from({ length: 40 }, (_, i) => ({
        id: `heading-${i + 1}`,
        text: `Heading ${i + 1}`,
        level: 2 as const,
      }));
      const savedScrolls: number[] = [];

      const { rerender } = render(
        <TableOfContents
          items={items}
          isOpen={true}
          autoScrollActiveItem={false}
          initialScrollTop={0}
          onScrollTopChange={(top) => savedScrolls.push(top)}
        />
      );

      const rail = screen.getByTestId('toc-sidebar');
      Object.defineProperty(rail, 'scrollHeight', { value: 2200, configurable: true });
      Object.defineProperty(rail, 'clientHeight', { value: 420, configurable: true });

      // Scroll downward
      rail.scrollTop = 900;
      fireEvent.scroll(rail);
      expect(savedScrolls[savedScrolls.length - 1]).toBe(900);

      // Scroll upward
      rail.scrollTop = 320;
      fireEvent.scroll(rail);
      expect(savedScrolls[savedScrolls.length - 1]).toBe(320);

      // Close and reopen: scroll position is retained
      rerender(
        <TableOfContents
          items={items}
          isOpen={false}
          autoScrollActiveItem={false}
          initialScrollTop={320}
          onScrollTopChange={(top) => savedScrolls.push(top)}
        />
      );
      expect(screen.queryByTestId('toc-sidebar')).toBeNull();

      rerender(
        <TableOfContents
          items={items}
          isOpen={true}
          autoScrollActiveItem={false}
          initialScrollTop={320}
          onScrollTopChange={(top) => savedScrolls.push(top)}
        />
      );
      expect(screen.getByTestId('toc-sidebar').scrollTop).toBe(320);
    });

    it('does not snap document scrollTop back when Android TOC sheet closes after heading click', async () => {
      vi.useFakeTimers();
      const rafCallbacks: FrameRequestCallback[] = [];
      vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
        rafCallbacks.push(cb);
        return rafCallbacks.length;
      });

      const sections = Array.from({ length: 12 }, (_, i) => `## Section ${i + 1}\n\nParagraph ${i + 1}.`).join('\n\n');
      const markdown = `# Top Title\n\n${sections}`;
      saveTabViewState('tab-android-1', { scrollTop: 2200, tocScrollTop: 180 });

      render(
        <MarkdownViewer
          tabId="tab-android-1"
          document={{ filename: 'long.md', content: markdown }}
        />
      );

      const content = screen.getByTestId('markdown-content');
      Object.defineProperty(content, 'scrollHeight', { value: 3600, configurable: true });
      Object.defineProperty(content, 'clientHeight', { value: 600, configurable: true });

      let currentScrollTop = 2200;
      Object.defineProperty(content, 'scrollTop', {
        get: () => currentScrollTop,
        set: (v: number) => {
          currentScrollTop = v;
        },
        configurable: true,
      });

      // Simulate smooth scroll: scrollTo records target without updating scrollTop immediately
      const scrollToSpy = vi.fn();
      content.scrollTo = scrollToSpy as unknown as typeof content.scrollTo;
      content.getBoundingClientRect = () =>
        ({ top: 0, bottom: 600, left: 0, right: 400, width: 400, height: 600, x: 0, y: 0, toJSON: () => ({}) } as DOMRect);

      const topHeading = document.getElementById('top-title')!;
      topHeading.getBoundingClientRect = () =>
        ({ top: 20 - currentScrollTop, bottom: 60 - currentScrollTop, left: 0, right: 400, width: 400, height: 40, x: 0, y: 0, toJSON: () => ({}) } as DOMRect);

      // Flush initial mount rAF
      act(() => {
        rafCallbacks.splice(0).forEach((cb) => cb(0));
      });
      expect(currentScrollTop).toBe(2200);

      // Open contextual toolbar -> open Contents sheet
      fireEvent.click(screen.getByTestId('markdown-viewport'));
      fireEvent.click(screen.getByTestId('ctx-toc-btn'));
      expect(screen.getByTestId('toc-mobile-sheet')).toBeInTheDocument();

      // Tap first heading (upward navigation from bottom)
      fireEvent.click(screen.getByTestId('toc-link-top-title'));
      expect(scrollToSpy).toHaveBeenLastCalledWith({ top: 20, behavior: 'smooth' });

      // Sheet closes via setTimeout(..., 0)
      act(() => {
        vi.advanceTimersByTime(10);
      });
      expect(screen.queryByTestId('toc-mobile-sheet')).toBeNull();

      // Flush any rAF queued when sheet closed — MUST NOT restore old scrollTop (2200)!
      act(() => {
        rafCallbacks.splice(0).forEach((cb) => cb(16));
      });
      // Since no restore rAF ran when closing the TOC sheet, scrollTop was never forced back.
      expect(scrollToSpy).toHaveBeenCalledTimes(1);
      expect(getTabViewState('tab-android-1')?.tocScrollTop).toBe(180);
    });

    it('computes accurate scroll positions at 50%, 100%, and 250% zoom and clamps bounds', () => {
      const root = document.createElement('main');
      const target = document.createElement('h2');
      Object.defineProperty(root, 'scrollHeight', { value: 3000, configurable: true });
      Object.defineProperty(root, 'clientHeight', { value: 600, configurable: true });
      Object.defineProperty(root, 'scrollTop', { value: 400, configurable: true });
      root.getBoundingClientRect = () =>
        ({ top: 100, bottom: 700, left: 0, right: 400, width: 400, height: 600, x: 0, y: 100, toJSON: () => ({}) } as DOMRect);

      // Suppose target is 600 layout px below container top -> scaled by zoom in viewport rects
      const layoutDelta = 600;
      for (const zoom of [0.5, 1.0, 2.5]) {
        target.getBoundingClientRect = () =>
          ({ top: 100 + layoutDelta * zoom, bottom: 140 + layoutDelta * zoom, left: 0, right: 400, width: 400, height: 40, x: 0, y: 0, toJSON: () => ({}) } as DOMRect);
        expect(computeHeadingScrollTop(root, target, zoom)).toBeCloseTo(1000, 5);
      }

      // Clamps below 0
      target.getBoundingClientRect = () =>
        ({ top: -900, bottom: -860, left: 0, right: 400, width: 400, height: 40, x: 0, y: 0, toJSON: () => ({}) } as DOMRect);
      expect(computeHeadingScrollTop(root, target, 1)).toBe(0);

      // Clamps to max scroll (3000 - 600 = 2400)
      target.getBoundingClientRect = () =>
        ({ top: 5000, bottom: 5040, left: 0, right: 400, width: 400, height: 40, x: 0, y: 0, toJSON: () => ({}) } as DOMRect);
      expect(computeHeadingScrollTop(root, target, 1)).toBe(2400);
    });

    it('handles missing heading IDs safely without throwing', () => {
      render(
        <TableOfContents
          items={[{ id: 'does-not-exist', text: 'Missing Heading', level: 2 }]}
          isOpen={true}
          autoScrollActiveItem={false}
        />
      );
      expect(() => fireEvent.click(screen.getByTestId('toc-link-does-not-exist'))).not.toThrow();
    });
  });
});
