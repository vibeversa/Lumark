import React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import rehypeRaw from 'rehype-raw';
import rehypeSanitize from 'rehype-sanitize';
import { SANITY_HTML_SCHEMA } from './security/htmlSanitizer';
import { rehypeScopedCss } from './security/cssSanitizer';
import { rehypeAutoDirection } from '../direction/autoDirectionPlugin';
import {
  useDirectionPreference,
  detectDocumentDirection,
  applyDominanceDirection,
  type DirectionPreference,
} from '../direction/autoDirection';
import { remarkStrictMath, escapeCurrencyDollars } from './utils/remark-strict-math';
import { STRICT_KATEX_OPTIONS } from './katex-adapter';
import { CodeBlock } from './components/CodeBlock';
import { Heading } from './components/Heading';
import { MarkdownImage } from './components/MarkdownImage';
import { MarkdownLink } from './components/MarkdownLink';
import { MermaidBlock } from './components/MermaidBlock';
import { copyToClipboard } from './clipboard';
import { SlugTracker, SlugContext } from './utils/slugify';
import { TableOfContents } from '../navigation/TableOfContents';
import { useTableOfContents } from '../navigation/useTableOfContents';
import { useTocToggle } from '../navigation/useTocToggle';
import { SearchBar } from '../navigation/SearchBar';
import { useSearch } from '../navigation/useSearch';
import { Icon } from '../../components/Icon';
import { ZoomController, useZoom, DEFAULT_ZOOM } from '../viewport/zoomController';
import { usePinchZoom } from '../viewport/usePinchZoom';
import { useSelectionCopy } from '../viewport/selectionCopy';
import { usePrint } from '../viewport/printController';
import { ReadingScrollbar } from '../viewport/ReadingScrollbar';
import { AndroidReadingProgressBar } from '../viewport/AndroidReadingProgressBar';
import { useSettings } from '../preferences';
import { getTabViewState, saveTabViewState } from '../tabs/tabViewState';
import { isAndroidRuntime } from '../../utils/platform';
import { registerBackHandler } from '../../utils/androidBack';
import { useExpandableSheet } from '../../utils/useExpandableSheet';
import '../../styles/katex.css';
import './markdown.css';

export interface DocumentInfo {
  filePath?: string;
  filename?: string;
  dir?: string;
  content: string;
}

export interface MarkdownViewerProps {
  tabId?: string;
  document?: DocumentInfo;
  content?: string;
  className?: string;
  directionPreference?: DirectionPreference;
  onOpenDocument?: (filePath: string, anchor?: string) => void;
  onOpenExternalUrl?: (url: string) => Promise<void> | void;
  onNavigateAnchor?: (anchor: string) => void;
  showToc?: boolean;
  onToggleToc?: () => void;
  onPrint?: () => void;
  dominanceBidi?: boolean;
}

interface MarkdownContentBodyProps {
  content: string;
  slugTracker: SlugTracker;
  activePref: DirectionPreference;
  docDir?: string;
  documentDirection?: 'rtl' | 'ltr';
  dominanceBidi?: boolean;
  onOpenDocument?: (filePath: string, anchor?: string) => void;
  onOpenExternalUrl?: (url: string) => Promise<void> | void;
  onNavigateAnchor?: (anchor: string) => void;
}

interface MarkdownDocContextValue {
  docDir?: string;
  onOpenDocument?: (filePath: string, anchor?: string) => void;
  onOpenExternalUrl?: (url: string) => Promise<void> | void;
  onNavigateAnchor?: (anchor: string) => void;
}

const MarkdownDocContext = React.createContext<MarkdownDocContextValue>({});

const MarkdownH1 = (props: React.ComponentProps<'h1'>) => <Heading level={1} {...props} />;
const MarkdownH2 = (props: React.ComponentProps<'h2'>) => <Heading level={2} {...props} />;
const MarkdownH3 = (props: React.ComponentProps<'h3'>) => <Heading level={3} {...props} />;
const MarkdownH4 = (props: React.ComponentProps<'h4'>) => <Heading level={4} {...props} />;
const MarkdownH5 = (props: React.ComponentProps<'h5'>) => <Heading level={5} {...props} />;
const MarkdownH6 = (props: React.ComponentProps<'h6'>) => <Heading level={6} {...props} />;
const MarkdownCode = (props: React.ComponentProps<'code'>) => <code dir="ltr" {...props} />;
const MarkdownStyle = ({ children, ...props }: React.ComponentProps<'style'>) => {
  const cssText =
    typeof children === 'string'
      ? children
      : Array.isArray(children)
        ? children.join('')
        : String(children ?? '');
  return <style dangerouslySetInnerHTML={{ __html: cssText }} {...props} />;
};
const MarkdownTable = (props: React.ComponentProps<'table'>) => (
  <div className="table-wrapper" role="region" tabIndex={0} aria-label="Table">
    <table {...props} />
  </div>
);
const MarkdownImg = (props: any) => {
  const { docDir } = React.useContext(MarkdownDocContext);
  return <MarkdownImage docDir={docDir} {...props} />;
};
const MarkdownA = (props: any) => {
  const { docDir, onOpenDocument, onOpenExternalUrl, onNavigateAnchor } =
    React.useContext(MarkdownDocContext);
  return (
    <MarkdownLink
      docDir={docDir}
      onOpenMarkdown={onOpenDocument}
      onOpenExternal={onOpenExternalUrl}
      onNavigateAnchor={onNavigateAnchor}
      {...props}
    />
  );
};
const MarkdownPre = ({ children, node, ...props }: any) => {
  if (React.isValidElement(children)) {
    const codeProps = children.props as { className?: string; children?: React.ReactNode };
    const rawCode =
      typeof codeProps.children === 'string'
        ? codeProps.children
        : String(codeProps.children ?? '');
    const match = /language-([a-zA-Z0-9_+-]+)/.exec(codeProps.className || '');
    const language = match ? match[1] : undefined;
    if (language?.toLowerCase() === 'mermaid') {
      return <MermaidBlock rawCode={rawCode} />;
    }
    return <CodeBlock rawCode={rawCode} language={language} />;
  }
  return (
    <pre dir="ltr" {...props}>
      {children}
    </pre>
  );
};

const MARKDOWN_COMPONENTS = {
  h1: MarkdownH1,
  h2: MarkdownH2,
  h3: MarkdownH3,
  h4: MarkdownH4,
  h5: MarkdownH5,
  h6: MarkdownH6,
  code: MarkdownCode,
  style: MarkdownStyle,
  table: MarkdownTable,
  img: MarkdownImg,
  a: MarkdownA,
  pre: MarkdownPre,
} as const;

const MarkdownContentBody = React.memo(
  React.forwardRef<HTMLElement, MarkdownContentBodyProps>(
    (
      {
        content,
        slugTracker,
        activePref,
        docDir,
        documentDirection = 'ltr',
        dominanceBidi = false,
        onOpenDocument,
        onOpenExternalUrl,
        onNavigateAnchor,
      },
      ref
    ) => {
      const innerRef = React.useRef<HTMLElement | null>(null);

      const setRefs = React.useCallback(
        (node: HTMLElement | null) => {
          innerRef.current = node;
          if (typeof ref === 'function') {
            ref(node);
          } else if (ref) {
            (ref as React.MutableRefObject<HTMLElement | null>).current = node;
          }
        },
        [ref]
      );

      React.useEffect(() => {
        if (dominanceBidi && innerRef.current) {
          applyDominanceDirection(innerRef.current, documentDirection);
        }
      }, [content, documentDirection, dominanceBidi]);

      const docContextValue = React.useMemo<MarkdownDocContextValue>(
        () => ({
          docDir,
          onOpenDocument,
          onOpenExternalUrl,
          onNavigateAnchor,
        }),
        [docDir, onOpenDocument, onOpenExternalUrl, onNavigateAnchor]
      );

      return (
        <main
          ref={setRefs}
          className="markdown-content"
          data-testid="markdown-content"
          tabIndex={0}
          dir={activePref !== 'auto' ? activePref : undefined}
          style={{
            ['--default-contextmenu' as string]: 'show',
            outline: 'none',
          }}
        >
          {content ? (
            <div className="document-wrapper markdown-body">
              <SlugContext.Provider value={slugTracker}>
                <MarkdownDocContext.Provider value={docContextValue}>
                  <ReactMarkdown
                    remarkPlugins={[remarkGfm, remarkMath, remarkStrictMath]}
                    rehypePlugins={[
                      rehypeRaw,
                      [rehypeSanitize, SANITY_HTML_SCHEMA],
                      rehypeScopedCss,
                      [rehypeKatex, STRICT_KATEX_OPTIONS],
                      [rehypeAutoDirection, { userPreference: activePref }],
                    ]}
                    urlTransform={(url) => url}
                    components={MARKDOWN_COMPONENTS}
                  >
                    {content}
                  </ReactMarkdown>
                </MarkdownDocContext.Provider>
              </SlugContext.Provider>
            </div>
          ) : null}
        </main>
      );
    }
  )
);
MarkdownContentBody.displayName = 'MarkdownContentBody';

export const MarkdownViewer: React.FC<MarkdownViewerProps> = ({
  tabId,
  document,
  content: rawContent,
  className = '',
  directionPreference,
  onOpenDocument,
  onOpenExternalUrl,
  onNavigateAnchor,
  showToc,
  onToggleToc,
  onPrint,
  dominanceBidi = false,
}) => {
  const [hookPref] = useDirectionPreference();
  const activePref = directionPreference ?? hookPref;

  const rawMarkdown = document ? document.content : (rawContent ?? '');
  const content = React.useMemo(() => escapeCurrencyDollars(rawMarkdown), [rawMarkdown]);
  const filename = document?.filename;
  const filePath = document?.filePath;

  const { settings } = useSettings();
  const isAndroid = isAndroidRuntime();
  const savedViewState = React.useMemo(() => getTabViewState(tabId), [tabId]);
  const [isAndroidToolbarOpen, setIsAndroidToolbarOpen] = React.useState(false);
  const [keyboardOffsetPx, setKeyboardOffsetPx] = React.useState(0);
  const lastScrollTopRef = React.useRef<number>(savedViewState?.scrollTop ?? 0);
  const isDocument = Boolean(document);
  const globalTocDefault = isDocument
    ? isAndroid
      ? false
      : settings.showTableOfContents ?? settings.showToc ?? true
    : false;

  // Read global setting once during initial state setup of a tab
  const initialGlobalTocRef = React.useRef(savedViewState?.tocOpen ?? globalTocDefault);

  const tocData = useTableOfContents({ markdown: rawMarkdown });
  const [tocCounterText, setTocCounterText] = React.useState('');
  const initialTocOpen = showToc !== undefined ? showToc : initialGlobalTocRef.current;

  const tocToggle = useTocToggle({
    initialOpen: initialTocOpen,
    hasHeadings: tocData.hasHeadings,
    onToggle: () => onToggleToc?.(),
  });

  // When controlled showToc prop changes, synchronize
  React.useEffect(() => {
    if (showToc !== undefined) {
      tocToggle.setIsOpen(showToc);
    }
  }, [showToc, tocToggle]);

  // When document changes (new document mounted), initialize per-document TOC state to global default
  const prevDocRef = React.useRef<string | undefined>(filePath);
  React.useEffect(() => {
    if (filePath !== prevDocRef.current) {
      prevDocRef.current = filePath;
      if (showToc === undefined) {
        tocToggle.setIsOpen(globalTocDefault);
      }
    }
  }, [filePath, globalTocDefault, showToc, tocToggle]);

  // Responsive TOC: hide automatically on narrow viewports (< 1240px) without touching manual setting
  const [isNarrowScreen, setIsNarrowScreen] = React.useState<boolean>(() => {
    if (typeof window !== 'undefined' && window.matchMedia) {
      return window.matchMedia('(max-width: 1240px)').matches;
    }
    return false;
  });

  React.useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mediaQuery = window.matchMedia('(max-width: 1240px)');
    const handleMediaChange = (e: MediaQueryListEvent) => {
      setIsNarrowScreen(e.matches);
    };
    setIsNarrowScreen(mediaQuery.matches);
    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', handleMediaChange);
      return () => mediaQuery.removeEventListener('change', handleMediaChange);
    } else {
      mediaQuery.addListener(handleMediaChange);
      return () => mediaQuery.removeListener(handleMediaChange);
    }
  }, []);

  const userWantsToc =
    showToc !== undefined
      ? showToc && tocData.hasHeadings
      : tocToggle.isOpen && tocData.hasHeadings;

  const isTocOpen = userWantsToc && (isAndroid || !isNarrowScreen);

  const docDir = React.useMemo(() => {
    if (activePref === 'rtl' || activePref === 'ltr') {
      return activePref;
    }
    return detectDocumentDirection(rawMarkdown, 'ltr');
  }, [activePref, rawMarkdown]);

  const contentRef = React.useRef<HTMLElement | null>(null);
  const search = useSearch({ containerRef: contentRef, docDir });
  useSelectionCopy({ containerRef: contentRef });

  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      // Ctrl+F or Cmd+F
      if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'f' || e.code === 'KeyF')) {
        e.preventDefault();
        if (search.isOpen) {
          search.closeSearch();
        } else {
          search.openSearch();
        }
      } else if ((e.key === 'F3' || e.code === 'F3') && search.isOpen) {
        e.preventDefault();
        if (e.shiftKey) {
          search.prevMatch();
        } else {
          search.nextMatch();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [search]);

  // Allow the Android top app bar search button to toggle in-document search
  React.useEffect(() => {
    if (!isAndroid) return;
    const handleToggleSearch = () => {
      if (search.isOpen) {
        search.closeSearch();
      } else {
        setIsAndroidToolbarOpen(false);
        tocToggle.close();
        search.openSearch();
      }
    };
    const handleToggleToolbar = () => {
      setIsAndroidToolbarOpen((prev) => !prev);
    };
    const handleCloseOverlays = () => {
      setIsAndroidToolbarOpen(false);
      tocToggle.close();
      if (search.isOpen) {
        search.closeSearch();
      }
    };
    window.addEventListener('lumark:toggle-search', handleToggleSearch);
    window.addEventListener('lumark:toggle-toolbar', handleToggleToolbar);
    window.addEventListener('lumark:close-doc-overlays', handleCloseOverlays);
    return () => {
      window.removeEventListener('lumark:toggle-search', handleToggleSearch);
      window.removeEventListener('lumark:toggle-toolbar', handleToggleToolbar);
      window.removeEventListener('lumark:close-doc-overlays', handleCloseOverlays);
    };
  }, [isAndroid, search, tocToggle.close]);

  // Track Android soft keyboard height via visualViewport so bottom SearchBar stays visible
  React.useEffect(() => {
    if (!isAndroid || typeof window === 'undefined' || !window.visualViewport) return;
    const vv = window.visualViewport;
    const updateOffset = () => {
      const overlap = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
      setKeyboardOffsetPx(overlap);
    };
    updateOffset();
    vv.addEventListener('resize', updateOffset);
    vv.addEventListener('scroll', updateOffset);
    return () => {
      vv.removeEventListener('resize', updateOffset);
      vv.removeEventListener('scroll', updateOffset);
    };
  }, [isAndroid]);

  // Track overlay states in refs so toggling TOC/Search never re-runs tab scroll restoration.
  const isSearchOpenRef = React.useRef(search.isOpen);
  isSearchOpenRef.current = search.isOpen;
  const isTocOpenRef = React.useRef(isTocOpen);
  isTocOpenRef.current = isTocOpen;

  // Persist and restore per-tab reading scroll position across Home / tab switches only.
  // Never re-run when overlays (TOC sheet, Search bar) open or close, because closing the
  // Android TOC sheet immediately after calling scrollTo({ behavior: 'smooth' }) would
  // otherwise save the pre-scroll offset and snap the document back to the old position.
  React.useEffect(() => {
    const el = contentRef.current;
    if (!tabId || !el) return;

    const saved = getTabViewState(tabId);
    if (saved && saved.scrollTop > 0) {
      requestAnimationFrame(() => {
        if (contentRef.current) {
          contentRef.current.scrollTop = saved.scrollTop;
          lastScrollTopRef.current = saved.scrollTop;
        }
      });
    }

    const handleScroll = () => {
      const nextTop = el.scrollTop;
      saveTabViewState(tabId, { scrollTop: nextTop });
      // On Android, hide contextual reading toolbar during meaningful scrolling
      if (isAndroid && !isSearchOpenRef.current && !isTocOpenRef.current) {
        if (Math.abs(nextTop - lastScrollTopRef.current) > 24) {
          setIsAndroidToolbarOpen(false);
          lastScrollTopRef.current = nextTop;
        }
      } else {
        lastScrollTopRef.current = nextTop;
      }
    };

    el.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      saveTabViewState(tabId, { scrollTop: el.scrollTop });
      el.removeEventListener('scroll', handleScroll);
    };
  }, [tabId, isAndroid]);

  // Dismiss SearchBar, mobile TOC bottom sheet, or contextual toolbar on Android Back
  React.useEffect(() => {
    if (!isAndroid || !search.isOpen) return;
    return registerBackHandler(() => {
      search.closeSearch();
      return true;
    }, 120);
  }, [isAndroid, search.isOpen, search.closeSearch]);

  React.useEffect(() => {
    if (!isAndroid || !isTocOpen) return;
    return registerBackHandler(() => {
      tocToggle.close();
      return true;
    }, 140);
  }, [isAndroid, isTocOpen, tocToggle.close]);

  React.useEffect(() => {
    if (!isAndroid || !isAndroidToolbarOpen || search.isOpen || isTocOpen) return;
    return registerBackHandler(() => {
      setIsAndroidToolbarOpen(false);
      return true;
    }, 90);
  }, [isAndroid, isAndroidToolbarOpen, search.isOpen, isTocOpen]);

  // On Android, keep zoom state isolated per tab/document so switching tabs
  // or navigating Home -> Document restores each document's zoom independently.
  // Desktop continues using the global zoomController singleton unchanged.
  const tabZoomController = React.useMemo(() => {
    if (!isAndroid) return undefined;
    const saved = getTabViewState(tabId)?.zoom;
    const defaultFromSettings =
      typeof settings.defaultZoom === 'number' && !Number.isNaN(settings.defaultZoom)
        ? Math.round(settings.defaultZoom * 100)
        : DEFAULT_ZOOM;
    const ctrl = new ZoomController(typeof saved === 'number' ? saved : defaultFromSettings);
    return ctrl;
  }, [isAndroid, tabId]);

  React.useEffect(() => {
    if (!isAndroid || !tabId || !tabZoomController) return;
    const unsubscribe = tabZoomController.subscribe((newZoom) => {
      saveTabViewState(tabId, { zoom: newZoom });
    });
    return unsubscribe;
  }, [isAndroid, tabId, tabZoomController]);

  const { zoom, zoomFactor, zoomIn, zoomOut, resetZoom, canZoomIn, canZoomOut } = useZoom({
    controller: tabZoomController,
    enableShortcuts: true,
  });
  usePrint({ enableShortcuts: true });

  const [isFocusMode, setIsFocusMode] = React.useState<boolean>(() => {
    return typeof window !== 'undefined' && window.document.body.classList.contains('focus-mode');
  });

  React.useEffect(() => {
    const handleFocusChange = () => {
      setIsFocusMode(typeof window !== 'undefined' && window.document.body.classList.contains('focus-mode'));
    };
    window.addEventListener('focus-mode-change', handleFocusChange);
    return () => window.removeEventListener('focus-mode-change', handleFocusChange);
  }, []);

  const toggleFocusMode = React.useCallback(() => {
    if (typeof window !== 'undefined') {
      const active = window.document.body.classList.toggle('focus-mode');
      setIsFocusMode(active);
      window.dispatchEvent(new CustomEvent('focus-mode-change'));
    }
  }, []);

  const [copySourceStatus, setCopySourceStatus] = React.useState<'idle' | 'copied' | 'error'>('idle');
  const copySourceTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(() => {
    return () => {
      if (copySourceTimerRef.current) {
        clearTimeout(copySourceTimerRef.current);
      }
    };
  }, []);

  const handleCopySource = React.useCallback(async () => {
    try {
      await copyToClipboard(rawMarkdown);
      setCopySourceStatus('copied');
    } catch {
      setCopySourceStatus('error');
    }

    if (copySourceTimerRef.current) {
      clearTimeout(copySourceTimerRef.current);
    }
    copySourceTimerRef.current = setTimeout(() => {
      setCopySourceStatus('idle');
    }, 2000);
  }, [rawMarkdown]);

  const slugTracker = React.useMemo(() => new SlugTracker(), [content]);

  const viewportRef = React.useRef<HTMLDivElement | null>(null);
  const viewportBodyRef = React.useRef<HTMLDivElement | null>(null);
  const { wasRecentlyPinching } = usePinchZoom({
    containerRef: viewportBodyRef,
    controller: tabZoomController,
    enabled: isAndroid,
  });

  const resolvedTocPosition: 'left' | 'right' = React.useMemo(() => {
    const pos = settings.tocPosition ?? 'auto';
    if (pos === 'left') return 'left';
    if (pos === 'right') return 'right';
    return docDir === 'rtl' ? 'right' : 'left';
  }, [settings.tocPosition, docDir]);

  const resolvedScrollbarPosition: 'left' | 'right' =
    resolvedTocPosition === 'left' ? 'right' : 'left';

  const resolvedContentWidth: 'narrow' | 'medium' | 'wide' =
    settings.readingWidth === 'narrow' || settings.readingWidth === 'wide'
      ? settings.readingWidth
      : 'medium';

  const handleViewportWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (
      contentRef.current &&
      e.target !== contentRef.current &&
      !contentRef.current.contains(e.target as Node)
    ) {
      contentRef.current.scrollTop += e.deltaY;
    }
  };

  const tocSheet = useExpandableSheet({
    isOpen: isAndroid && isTocOpen,
    onDismiss: tocToggle.close,
  });

  const handleViewportClick = React.useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (!isAndroid || search.isOpen || isTocOpen) return;
      if (wasRecentlyPinching()) return;
      const target = e.target as HTMLElement | null;
      if (!target) return;
      // Ignore taps on interactive controls, links, code copy buttons, or active text selections
      if (
        target.closest(
          'a, button, input, textarea, select, summary, .android-contextual-toolbar, .search-bar-floating, .toc-sheet-backdrop, .code-copy-button'
        )
      ) {
        return;
      }
      const selection = typeof window !== 'undefined' ? window.getSelection() : null;
      if (selection && selection.toString().trim().length > 0) {
        return;
      }
      setIsAndroidToolbarOpen((prev) => !prev);
    },
    [isAndroid, search.isOpen, isTocOpen, wasRecentlyPinching]
  );

  return (
    <div
      ref={viewportRef}
      className={`markdown-viewport ${className}`.trim()}
      data-testid="markdown-viewport"
      data-content-width={resolvedContentWidth}
      data-toc-open={isTocOpen ? 'true' : 'false'}
      data-android-toolbar-open={isAndroid && isAndroidToolbarOpen ? 'true' : 'false'}
      onWheel={handleViewportWheel}
      onClick={handleViewportClick}
    >
      {Boolean(filename || filePath) && !isAndroid && (
        <div className="floating-toolbar-container" data-testid="document-header">
          {/* Visually hidden document metadata for accessibility and document identification */}
          <span
            style={{
              position: 'absolute',
              width: '1px',
              height: '1px',
              padding: 0,
              margin: '-1px',
              overflow: 'hidden',
              clip: 'rect(0, 0, 0, 0)',
              whiteSpace: 'nowrap',
              borderWidth: 0,
            }}
          >
            <h1 className="file-name doc-filename" id="pillFileName">
              {filename || 'Untitled Document'}
            </h1>
            {filePath && <span>{filePath}</span>}
          </span>

          <div className="floating-pill" role="toolbar" aria-label="Document controls">
            <div
              className="zoom-controls doc-zoom-controls"
              data-testid="doc-zoom-controls"
              role="group"
              aria-label="Zoom controls"
            >
              <button
                type="button"
                className="pill-icon-btn doc-zoom-btn"
                id="zoomOutBtn"
                onClick={zoomOut}
                disabled={!canZoomOut}
                aria-label="Zoom out (Ctrl+-)"
                title="Zoom Out (Ctrl+-)"
                data-testid="doc-zoom-out"
              >
                <Icon name="minus" size={14} strokeWidth={2} />
              </button>
              <button
                type="button"
                className="zoom-readout doc-zoom-display-btn"
                id="zoomReadout"
                onClick={resetZoom}
                aria-label={`Current zoom ${zoom}%. Click to reset (Ctrl+0)`}
                title="Reset zoom to 100% (Ctrl+0)"
                data-testid="doc-zoom-reset"
              >
                {zoom}%
              </button>
              <button
                type="button"
                className="pill-icon-btn doc-zoom-btn"
                id="zoomInBtn"
                onClick={zoomIn}
                disabled={!canZoomIn}
                aria-label="Zoom in (Ctrl+=)"
                title="Zoom In (Ctrl++)"
                data-testid="doc-zoom-in"
              >
                <Icon name="plus" size={14} strokeWidth={2} />
              </button>
            </div>

            <button
              type="button"
              className={`pill-icon-btn doc-search-toggle-btn ${search.isOpen ? 'active' : ''}`}
              id="findToggleBtn"
              onClick={() => (search.isOpen ? search.closeSearch() : search.openSearch())}
              aria-label="Find in Document (Ctrl+F)"
              title="Find in Document (Ctrl+F)"
              aria-expanded={search.isOpen}
              data-testid="doc-search-toggle"
            >
              <Icon name="search" size={14} strokeWidth={1.9} />
            </button>

            <button
              type="button"
              className={`pill-icon-btn doc-toc-toggle-btn ${isTocOpen ? 'active' : ''}`}
              id="outlineToggleBtn"
              onClick={tocToggle.toggle}
              disabled={!tocData.hasHeadings}
              aria-label="Toggle Outline Scrollspy (Ctrl+L)"
              title={
                tocData.hasHeadings
                  ? 'Toggle Outline Scrollspy (Ctrl+L)'
                  : 'No headings in document'
              }
              aria-expanded={isTocOpen}
              data-testid="doc-toc-toggle"
            >
              <Icon name="outline" size={14} strokeWidth={1.9} />
            </button>

            <button
              type="button"
              className={`pill-icon-btn doc-copy-source-btn ${
                copySourceStatus === 'copied'
                  ? 'copied'
                  : copySourceStatus === 'error'
                    ? 'error'
                    : ''
              }`}
              id="copySourceBtn"
              onClick={handleCopySource}
              disabled={!rawMarkdown}
              aria-label={
                copySourceStatus === 'copied'
                  ? 'Source Markdown copied to clipboard'
                  : copySourceStatus === 'error'
                    ? 'Failed to copy source Markdown'
                    : 'Copy source Markdown'
              }
              title={
                copySourceStatus === 'copied'
                  ? 'Copied!'
                  : copySourceStatus === 'error'
                    ? 'Failed to copy'
                    : 'Copy source Markdown'
              }
              data-testid="doc-copy-source-btn"
            >
              <Icon
                name={
                  copySourceStatus === 'copied'
                    ? 'check'
                    : copySourceStatus === 'error'
                      ? 'close'
                      : 'copy'
                }
                size={14}
                strokeWidth={copySourceStatus === 'idle' ? 1.9 : 2.3}
              />
            </button>

            <button
              type="button"
              className={`pill-icon-btn doc-focus-btn ${isFocusMode ? 'active' : ''}`}
              id="focusModeBtn"
              onClick={toggleFocusMode}
              title="Enter Focus Mode (Distraction-Free)"
              aria-label="Enter Focus Mode"
              data-testid="doc-focus-toggle"
            >
              <Icon name="focus" size={14} strokeWidth={1.9} />
            </button>
          </div>

          <SearchBar
            className={isTocOpen ? 'has-toc-open' : ''}
            isOpen={search.isOpen}
            query={search.query}
            onQueryChange={search.setQuery}
            currentIndex={search.currentIndex}
            totalMatches={search.totalMatches}
            onNext={search.nextMatch}
            onPrevious={search.prevMatch}
            onClose={search.closeSearch}
            caseSensitive={search.caseSensitive}
            onToggleCaseSensitive={search.toggleCaseSensitive}
            dir={docDir}
            docDir={docDir}
          />
        </div>
      )}

      {isAndroid && Boolean(filename || filePath) && (
        <>
          {search.isOpen && (
            <div
              className="android-search-dock"
              style={keyboardOffsetPx > 0 ? { bottom: `${keyboardOffsetPx}px` } : undefined}
              data-testid="android-search-dock"
            >
              <SearchBar
                className="android-search-bar"
                isOpen={search.isOpen}
                query={search.query}
                onQueryChange={search.setQuery}
                currentIndex={search.currentIndex}
                totalMatches={search.totalMatches}
                onNext={search.nextMatch}
                onPrevious={search.prevMatch}
                onClose={search.closeSearch}
                caseSensitive={search.caseSensitive}
                onToggleCaseSensitive={search.toggleCaseSensitive}
                dir={docDir}
                docDir={docDir}
              />
            </div>
          )}

          {isAndroidToolbarOpen && !search.isOpen && !isTocOpen && (
            <div
              className="android-contextual-toolbar"
              role="toolbar"
              aria-label="Reading tools"
              dir="ltr"
              onClick={(e) => e.stopPropagation()}
              data-testid="android-contextual-toolbar"
            >
              <button
                type="button"
                className={`android-ctx-btn ${isTocOpen ? 'active' : ''}`}
                disabled={!tocData.hasHeadings}
                onClick={() => {
                  setIsAndroidToolbarOpen(false);
                  tocToggle.open();
                }}
                aria-label="Table of Contents"
                data-testid="ctx-toc-btn"
              >
                <Icon name="outline" size={18} strokeWidth={2} />
                <span>Contents</span>
              </button>

              <div
                className="android-ctx-zoom-group"
                role="group"
                aria-label="Document zoom"
                data-testid="ctx-zoom-group"
              >
                <button
                  type="button"
                  className="android-ctx-zoom-btn"
                  onClick={zoomOut}
                  disabled={!canZoomOut}
                  aria-label="Zoom out"
                  data-testid="ctx-zoom-out"
                >
                  <Icon name="minus" size={16} strokeWidth={2.2} />
                </button>
                <button
                  type="button"
                  className="android-ctx-zoom-readout"
                  onClick={resetZoom}
                  aria-label={`Zoom ${zoom}%. Tap to reset to default`}
                  data-testid="ctx-zoom-reset"
                >
                  {zoom}%
                </button>
                <button
                  type="button"
                  className="android-ctx-zoom-btn"
                  onClick={zoomIn}
                  disabled={!canZoomIn}
                  aria-label="Zoom in"
                  data-testid="ctx-zoom-in"
                >
                  <Icon name="plus" size={16} strokeWidth={2.2} />
                </button>
              </div>

              <div className="android-ctx-spacer" aria-hidden="true" />

              {onPrint && (
                <button
                  type="button"
                  className="android-ctx-btn"
                  onClick={() => {
                    setIsAndroidToolbarOpen(false);
                    onPrint();
                  }}
                  aria-label="Print document"
                  data-testid="ctx-print-btn"
                >
                  <Icon name="printer" size={18} strokeWidth={2} />
                  <span>Print</span>
                </button>
              )}

              <button
                type="button"
                className={`android-ctx-btn ${isFocusMode ? 'active' : ''}`}
                onClick={() => {
                  setIsAndroidToolbarOpen(false);
                  toggleFocusMode();
                }}
                aria-label="Full screen"
                data-testid="ctx-focus-btn"
              >
                <Icon name="focus" size={18} strokeWidth={2} />
                <span>Full</span>
              </button>
            </div>
          )}
        </>
      )}

      <div
        ref={viewportBodyRef}
        className="markdown-viewport-body"
        data-testid="markdown-viewport-body"
        style={{
          zoom: zoomFactor,
          ['--current-zoom' as string]: zoomFactor,
          ['--md-zoom' as string]: zoomFactor,
        }}
      >
        <MarkdownContentBody
          ref={contentRef}
          content={content}
          slugTracker={slugTracker}
          activePref={activePref}
          docDir={document?.dir}
          documentDirection={docDir}
          dominanceBidi={dominanceBidi}
          onOpenDocument={onOpenDocument}
          onOpenExternalUrl={onOpenExternalUrl}
          onNavigateAnchor={onNavigateAnchor}
        />
      </div>

      {isTocOpen &&
        (isAndroid ? (
          <div
            className="toc-sheet-backdrop"
            onClick={tocToggle.close}
            role="presentation"
            data-testid="toc-sheet-backdrop"
          >
            <div
              className={`toc-sheet ${tocSheet.isExpanded ? 'is-expanded' : ''}`}
              style={tocSheet.sheetStyle}
              role="dialog"
              aria-modal="true"
              aria-label="Table of Contents"
              onClick={(e) => e.stopPropagation()}
              data-testid="toc-mobile-sheet"
              data-expanded={tocSheet.isExpanded ? 'true' : 'false'}
            >
              <div
                className="toc-sheet-drag-header"
                {...tocSheet.handleProps}
                onDoubleClick={tocSheet.toggleExpanded}
                data-testid="toc-sheet-drag-handle"
              >
                <div className="toc-sheet-drag-zone">
                  <div className="toc-sheet-handle" aria-hidden="true" />
                </div>
                <div className="toc-sheet-header">
                  <div className="toc-sheet-title-group">
                    <span className="toc-sheet-title">Table of Contents</span>
                  </div>
                  <div className="toc-sheet-header-actions">
                    {tocData.items.length > 0 && tocCounterText && (
                      <span
                        className="toc-sheet-counter"
                        dir="ltr"
                        data-testid="toc-sheet-counter"
                      >
                        {tocCounterText}
                      </span>
                    )}
                    <button
                      type="button"
                      className="toc-sheet-close-btn"
                      onClick={tocToggle.close}
                      aria-label="Close Table of Contents"
                      data-testid="toc-sheet-close-btn"
                    >
                      <Icon name="close" size={18} />
                    </button>
                  </div>
                </div>
              </div>
              <TableOfContents
                items={tocData.items}
                tree={tocData.tree}
                isOpen={isTocOpen}
                position={resolvedTocPosition}
                onClose={tocToggle.close}
                onSelectHeading={(id) => {
                  onNavigateAnchor?.(id);
                  setTimeout(() => tocToggle.close(), 0);
                }}
                containerRef={contentRef}
                zoomFactor={zoomFactor}
                className="toc-in-sheet"
                autoScrollActiveItem={false}
                hideCounter={true}
                onCounterChange={setTocCounterText}
                initialScrollTop={getTabViewState(tabId)?.tocScrollTop ?? 0}
                onScrollTopChange={(scrollTop) => saveTabViewState(tabId, { tocScrollTop: scrollTop })}
              />
            </div>
          </div>
        ) : (
          <TableOfContents
            items={tocData.items}
            tree={tocData.tree}
            isOpen={isTocOpen}
            position={resolvedTocPosition}
            onClose={tocToggle.close}
            onSelectHeading={onNavigateAnchor}
            containerRef={contentRef}
            zoomFactor={zoomFactor}
          />
        ))}

      {isAndroid ? (
        <AndroidReadingProgressBar
          viewportRef={contentRef}
          contentKey={`${tabId ?? ''}:${zoomFactor}:${content.length}`}
          keyboardOffsetPx={keyboardOffsetPx}
        />
      ) : (
        <ReadingScrollbar
          viewportRef={contentRef}
          side={resolvedScrollbarPosition}
        />
      )}
    </div>
  );
};

export default MarkdownViewer;
