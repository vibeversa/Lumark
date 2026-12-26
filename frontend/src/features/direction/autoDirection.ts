/**
 * Unicode Automatic Direction Detection Engine (US-017 / FR-DIR-001)
 *
 * Implements block-level automatic text direction detection based on
 * the Unicode Bidirectional Algorithm (UBA / UAX #9 Rule P2):
 * 1. Skips leading neutral and weak characters (spaces, punctuation, digits, emojis, symbols).
 * 2. Finds the first strong directional character.
 * 3. Arabic, Persian, Hebrew, Syriac, Thaana, N'Ko, Samaritan, Mandaic letters resolve to 'rtl'.
 * 4. Latin, Greek, Cyrillic, CJK, and other script letters resolve to 'ltr'.
 * 5. If no strong directional character is found, resolves to the configured fallback (default 'ltr').
 */

import React from 'react';

export type Direction = 'rtl' | 'ltr';

// Regular expression matching strong Right-to-Left scripts (Arabic, Hebrew, Syriac, Thaana, N'Ko, Samaritan, Mandaic)
export const RTL_SCRIPT_REGEX =
  /[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}\p{Script=Samaritan}\p{Script=Mandaic}]/u;

// Regular expression matching any Unicode Letter
export const UNICODE_LETTER_REGEX = /\p{L}/u;

// Regular expression matching short prefixes and bullets (e.g., "Phase 6", "1.", "8.", "○", "•", "-")
export const SHORT_PREFIX_OR_BULLET_REGEX =
  /^\s*[\p{Emoji}\p{Symbol}]*\s*(?:[•○●\-\*\+–—►▪▸✓✔]|(?:\d+[\.\)]\s*)?(?:Phase|Step|Part|Section|Chapter|Level|Release|Task|Epic|Sprint)\b|\d+[\.\)]|#+)/iu;

// Regular expression matching bullet point markers, numbered list prefixes, and markdown headings
export const LIST_MARKER_REGEX =
  /^\s*(?:[\p{Emoji}\p{Symbol}\s]|[•○●\-\*\+–—►▪▸✓✔]|\d+[\.\)]|#+)+/u;

/**
 * Strips bullet markers, list numbering, and markdown hash prefixes from text.
 */
export function stripListMarkers(text: string): string {
  return text.replace(LIST_MARKER_REGEX, '');
}

export const ARABIC_PERSIAN_UNICODE_REGEX =
  /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/g;

export const LTR_LATIN_ALPHABET_REGEX = /[a-zA-Z]/g;

const URL_REGEX = /https?:\/\/\S+|www\.\S+/gi;
const FILE_PATH_REGEX = /(?:^|\s)(?:\.{0,2}\/|~\/|[A-Za-z]:\\)[\w.\-/\\]+/g;
const EMAIL_REGEX = /(?<![a-zA-Z0-9._%+-])[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const RTL_WORD_REGEX = /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]+/;
const LTR_WORD_REGEX = /[a-zA-Z]+/;

/**
 * Threshold ratio of Persian/Arabic words required to classify a mixed block as RTL.
 * Per UX bidi guidelines, ~30% Persian words indicates an RTL sentence even when
 * starting with Latin technical terms (e.g. "React یک کتابخانه...").
 */
export const RTL_WORD_THRESHOLD = 0.3;

/**
 * Removes URLs, emails, and file paths so technical tokens do not skew direction detection.
 */
export function stripNonProseTokens(text: string): string {
  let result = text.replace(URL_REGEX, ' ');
  if (result.includes('@')) {
    result = result.replace(EMAIL_REGEX, ' ');
  }
  return result.replace(FILE_PATH_REGEX, ' ');
}

/**
 * Detects overall document direction by majority of prose blocks, ignoring YAML front matter,
 * fenced code blocks, inline code, URLs, and file paths.
 */
export function detectDocumentDirection(
  markdown: string,
  fallback: Direction = 'ltr'
): Direction {
  if (!markdown) return fallback;

  // 1. Strip YAML front matter
  let cleaned = markdown.replace(/^---\s*\r?\n[\s\S]*?\r?\n---\s*(?:\r?\n|$)/, '');
  // 2. Strip fenced code blocks (``` or ~~~)
  cleaned = cleaned.replace(/(^|\r?\n)(```|~~~)[\s\S]*?\2(?=\r?\n|$)/g, '\n');
  // 3. Strip inline code spans
  cleaned = cleaned.replace(/`[^`\n]+`/g, ' ');
  // 4. Split into non-empty lines/blocks
  const rawBlocks = cleaned
    .split(/\r?\n+/)
    .map((line) => line.replace(/^\s{0,3}(?:#{1,6}\s+|>\s*|[-*+]\s+|\d+[.)]\s+)/, '').trim())
    .filter(Boolean);

  let rtlBlocks = 0;
  let ltrBlocks = 0;

  for (const block of rawBlocks) {
    const prose = stripNonProseTokens(stripHtmlTags(block));
    const hasRtl = ARABIC_PERSIAN_UNICODE_REGEX.test(prose);
    ARABIC_PERSIAN_UNICODE_REGEX.lastIndex = 0;
    const hasLtr = LTR_LATIN_ALPHABET_REGEX.test(prose);
    LTR_LATIN_ALPHABET_REGEX.lastIndex = 0;

    if (!hasRtl && !hasLtr) continue;

    const dir = getTextDirection(prose, fallback);
    if (dir === 'rtl') rtlBlocks++;
    else ltrBlocks++;
  }

  if (rtlBlocks > ltrBlocks) return 'rtl';
  if (ltrBlocks > rtlBlocks) return 'ltr';
  return fallback;
}

export const STRUCTURAL_BLOCK_TAGS = new Set([
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'heading',
  'li',
  'list-item',
  'td',
  'th',
  'cell',
  'table-cell',
]);

export const LIST_CONTAINER_TAGS = new Set([
  'ul',
  'ol',
  'list',
]);

export const HEADING_TAGS = new Set([
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'heading',
]);

export const SHORT_BLOCK_TAGS = new Set([
  'li',
  'td',
  'th',
  'list-item',
  'cell',
  'table-cell',
]);

export const LONG_BLOCK_TAGS = new Set([
  'p',
  'blockquote',
  'paragraph',
]);

export interface DetectDirectionOptions {
  fallback?: Direction | null;
  stripHtml?: boolean;
}

/**
 * Strips HTML tags from text while preserving inner character sequences.
 */
export function stripHtmlTags(text: string): string {
  return text.replace(/<[^>]*>/g, '');
}

/**
 * Detects the direction of a text string based on the first strong directional character.
 *
 * @param text The input text string to evaluate.
 * @param options Configuration options for fallback direction and HTML tag stripping.
 * @returns 'rtl' if the first strong character is RTL, 'ltr' if LTR, or fallback if neither.
 */
export function detectFirstStrongDirection(
  text: string,
  options?: DetectDirectionOptions
): Direction | null {
  const fallback = options?.fallback !== undefined ? options.fallback : null;
  const shouldStripHtml = options?.stripHtml !== false;
  const cleanText = shouldStripHtml ? stripHtmlTags(text) : text;

  // Iterate over full Unicode code points (properly handling surrogate pairs / astral plane characters)
  for (const char of cleanText) {
    if (UNICODE_LETTER_REGEX.test(char)) {
      return RTL_SCRIPT_REGEX.test(char) ? 'rtl' : 'ltr';
    }
  }

  return fallback;
}

/**
 * Smart Direction Detection Utility using character dominance counting with
 * block-type differentiation and document base direction awareness.
 *
 * @param text The input text string to evaluate.
 * @param docDefaultDir The document's default direction ('rtl' | 'ltr') when counts tie or both are 0.
 * @param tag Optional HTML tag name or block type (e.g. 'p', 'h1'-'h6', 'li', 'td', 'th', 'blockquote').
 * @returns 'rtl' if RTL characters dominate or document default prevails, 'ltr' otherwise.
 */
export function getTextDirection(
  text: string,
  docDefaultDir: Direction = 'ltr',
  tag?: string
): Direction {
  const safeText = text || '';
  const cleanText = stripNonProseTokens(stripListMarkers(safeText));
  const rtlChars = (cleanText.match(ARABIC_PERSIAN_UNICODE_REGEX) || []).length;
  const ltrChars = (cleanText.match(LTR_LATIN_ALPHABET_REGEX) || []).length;
  const normalizedTag = (tag || '').toLowerCase().trim();

  // No strong directional characters -> fall back to document/container default
  if (rtlChars === 0 && ltrChars === 0) {
    return docDefaultDir;
  }

  // 1. List Containers (ul, ol)
  if (LIST_CONTAINER_TAGS.has(normalizedTag)) {
    if (rtlChars > 0 && ltrChars === 0) return 'rtl';
    if (ltrChars > 0 && rtlChars === 0) return 'ltr';
  }

  // 2. Word-ratio check (~30% Persian/Arabic words -> RTL)
  const words = cleanText
    .split(/\s+/)
    .map((w) => w.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, ''))
    .filter(Boolean);

  let rtlWords = 0;
  let ltrWords = 0;
  for (const w of words) {
    if (RTL_WORD_REGEX.test(w)) rtlWords++;
    else if (LTR_WORD_REGEX.test(w)) ltrWords++;
  }
  const totalWords = rtlWords + ltrWords;
  if (totalWords > 0) {
    if (rtlWords / totalWords >= RTL_WORD_THRESHOLD) {
      return 'rtl';
    }
    return 'ltr';
  }

  if (rtlChars > ltrChars) return 'rtl';
  if (ltrChars > rtlChars) return 'ltr';
  return docDefaultDir;
}

/**
 * Extracts prose text from a block element, ignoring text inside <pre> and <code>
 * blocks to prevent non-prose code syntax from distorting prose bidi dominance.
 */
function getBlockProseText(element: HTMLElement): string {
  if (element.querySelector('pre, code')) {
    const clone = element.cloneNode(true) as HTMLElement;
    const codeNodes = clone.querySelectorAll('pre, code');
    codeNodes.forEach((node) => node.remove());
    const stripped = clone.textContent || '';
    if (stripped.trim().length > 0) {
      return stripped;
    }
  }
  return element.textContent || '';
}

/**
 * Extracts prose text from a list element (<ul> or <ol>) by combining the text of its
 * direct <li> children, while ignoring nested lists (<ol>, <ul>) and code (<pre>, <code>).
 */
export function getListProseText(listEl: HTMLElement): string {
  const directLis = Array.from(listEl.children).filter(
    (child): child is HTMLElement => child.tagName.toLowerCase() === 'li'
  );
  const targetLis = directLis.length > 0 ? directLis : Array.from(listEl.querySelectorAll('li'));

  if (targetLis.length === 0) {
    return getBlockProseText(listEl);
  }

  return targetLis
    .map((li) => {
      const clone = li.cloneNode(true) as HTMLElement;
      clone.querySelectorAll('ul, ol, pre, code').forEach((node) => node.remove());
      return clone.textContent || '';
    })
    .join(' ');
}

const BLOCK_CHILD_TAGS = new Set(['ul', 'ol', 'blockquote', 'pre', 'div', 'table']);

function isExplicitAuthorDir(el: HTMLElement): Direction | null {
  const raw = el.getAttribute('dir');
  if ((raw === 'ltr' || raw === 'rtl') && !el.hasAttribute('data-bidi-auto')) {
    return raw;
  }
  return null;
}

function getDirectLiProseText(li: HTMLElement): string {
  const clone = li.cloneNode(true) as HTMLElement;
  clone.querySelectorAll('ul, ol, blockquote, pre, code').forEach((node) => node.remove());
  return clone.textContent || '';
}

function unwrapBdiWrapper(li: HTMLElement): void {
  const wrappers = Array.from(li.querySelectorAll(':scope > bdi[data-bidi-wrap="true"]'));
  for (const wrapper of wrappers) {
    while (wrapper.firstChild) {
      li.insertBefore(wrapper.firstChild, wrapper);
    }
    wrapper.remove();
  }
}

function wrapLiInlineContent(li: HTMLElement, dir: Direction): void {
  const existing = li.querySelector(':scope > bdi[data-bidi-wrap="true"]');
  if (existing && existing.getAttribute('dir') === dir) {
    return;
  }
  unwrapBdiWrapper(li);

  const nodesToWrap: ChildNode[] = [];
  for (const child of Array.from(li.childNodes)) {
    if (child.nodeType === Node.ELEMENT_NODE) {
      const childEl = child as HTMLElement;
      const childTag = childEl.tagName.toLowerCase();
      if (BLOCK_CHILD_TAGS.has(childTag)) {
        break;
      }
      if (childTag === 'input' && (childEl as HTMLInputElement).type === 'checkbox') {
        continue;
      }
    }
    nodesToWrap.push(child);
  }

  const hasMeaningfulContent = nodesToWrap.some((n) => (n.textContent || '').trim().length > 0);
  if (!hasMeaningfulContent) return;

  const bdi = li.ownerDocument.createElement('bdi');
  bdi.setAttribute('dir', dir);
  bdi.setAttribute('data-bidi-wrap', 'true');
  const firstNode = nodesToWrap[0];
  li.insertBefore(bdi, firstNode);
  for (const node of nodesToWrap) {
    bdi.appendChild(node);
  }
}

function resolveListContainerDirection(listEl: HTMLElement, docDefaultDir: Direction): Direction {
  const explicit = isExplicitAuthorDir(listEl);
  if (explicit) return explicit;

  // Nested sub-lists always inherit parent list layout/direction to preserve hierarchy.
  const parentList = listEl.parentElement?.closest('ul, ol') as HTMLElement | null;
  if (parentList) {
    const parentDir = parentList.getAttribute('dir');
    if (parentDir === 'rtl' || parentDir === 'ltr') {
      return parentDir;
    }
  }

  // Top-level list: majority of direct <li> children; ties fall back to document direction.
  const directLis = Array.from(listEl.children).filter(
    (child): child is HTMLElement => child.tagName.toLowerCase() === 'li'
  );
  let rtlCount = 0;
  let ltrCount = 0;
  for (const li of directLis) {
    const liText = stripNonProseTokens(getDirectLiProseText(li));
    const rtlChars = (liText.match(ARABIC_PERSIAN_UNICODE_REGEX) || []).length;
    const ltrChars = (liText.match(LTR_LATIN_ALPHABET_REGEX) || []).length;
    if (rtlChars === 0 && ltrChars === 0) continue;
    const dir = getTextDirection(liText, docDefaultDir, 'li');
    if (dir === 'rtl') rtlCount++;
    else ltrCount++;
  }
  if (rtlCount > ltrCount) return 'rtl';
  if (ltrCount > rtlCount) return 'ltr';
  return docDefaultDir;
}

function resolveTableDirection(tableEl: HTMLElement, docDefaultDir: Direction): Direction {
  const explicit = isExplicitAuthorDir(tableEl);
  if (explicit) return explicit;

  const rows = Array.from(tableEl.querySelectorAll('tr'));
  let rtlRows = 0;
  let ltrRows = 0;
  for (const row of rows) {
    const rowText = stripNonProseTokens(getBlockProseText(row as HTMLElement));
    const rtlChars = (rowText.match(ARABIC_PERSIAN_UNICODE_REGEX) || []).length;
    const ltrChars = (rowText.match(LTR_LATIN_ALPHABET_REGEX) || []).length;
    if (rtlChars === 0 && ltrChars === 0) continue;
    const weight = row.parentElement?.tagName.toLowerCase() === 'thead' ? 2 : 1;
    const dir = getTextDirection(rowText, docDefaultDir, 'tr');
    if (dir === 'rtl') rtlRows += weight;
    else ltrRows += weight;
  }
  if (rtlRows > ltrRows) return 'rtl';
  if (ltrRows > rtlRows) return 'ltr';
  return docDefaultDir;
}

/**
 * Applies UX bidi rules across block containers while separating:
 * 1. Container layout (lists, nested sub-lists, tables, blockquotes inside lists)
 * 2. Text direction per block (paragraphs, headings, standalone blockquotes, cells, <bdi> inside <li>)
 * 3. Alignment (paragraphs independent; headings follow document; list items follow container)
 *
 * Strictly respects explicit author `dir` attributes and never touches <pre>/<code> internals.
 */
export function applyDominanceDirection(
  container: HTMLElement,
  docDefaultDir: Direction = 'ltr'
): void {
  const blockSelector = 'ul, ol, li, table, td, th, blockquote, h1, h2, h3, h4, h5, h6, p';
  const blockElements = container.querySelectorAll<HTMLElement>(blockSelector);

  blockElements.forEach((el) => {
    const tag = el.tagName.toLowerCase();
    if (tag === 'code' || tag === 'pre' || el.closest('pre, code')) {
      return;
    }

    // Never overwrite explicit author `dir="ltr"` / `dir="rtl"`
    const explicitDir = isExplicitAuthorDir(el);
    if (explicitDir) {
      if (tag === 'p' || tag === 'blockquote' || tag === 'ul' || tag === 'ol') {
        el.style.textAlign = explicitDir === 'rtl' ? 'right' : 'left';
      }
      return;
    }

    // 1. List containers (<ul>, <ol>)
    if (tag === 'ul' || tag === 'ol') {
      const listDir = resolveListContainerDirection(el, docDefaultDir);
      el.setAttribute('dir', listDir);
      el.setAttribute('data-bidi-auto', 'true');
      el.style.textAlign = listDir === 'rtl' ? 'right' : 'left';
      return;
    }

    // 2. List items (<li>)
    // Never place `dir` on <li> itself (that moves bullets/numbers to the opposite side).
    // Wrap opposite-direction inline content in `<bdi dir="...">`.
    if (tag === 'li') {
      if (el.hasAttribute('dir')) {
        el.removeAttribute('dir');
      }
      el.style.textAlign = '';
      const parentList = el.closest('ul, ol') as HTMLElement | null;
      const parentDirAttr = parentList?.getAttribute('dir');
      const parentDir: Direction =
        parentDirAttr === 'rtl' || parentDirAttr === 'ltr' ? parentDirAttr : docDefaultDir;

      const liText = stripNonProseTokens(getDirectLiProseText(el));
      const rtlChars = (liText.match(ARABIC_PERSIAN_UNICODE_REGEX) || []).length;
      const ltrChars = (liText.match(LTR_LATIN_ALPHABET_REGEX) || []).length;
      if (rtlChars > 0 || ltrChars > 0) {
        const liDir = getTextDirection(liText, parentDir, 'li');
        if (liDir !== parentDir) {
          wrapLiInlineContent(el, liDir);
        } else {
          unwrapBdiWrapper(el);
        }
      } else {
        unwrapBdiWrapper(el);
      }
      return;
    }

    // 3. Tables (<table>)
    if (tag === 'table') {
      const tableDir = resolveTableDirection(el, docDefaultDir);
      el.setAttribute('dir', tableDir);
      el.setAttribute('data-bidi-auto', 'true');
      const wrapper = el.parentElement;
      if (wrapper?.classList.contains('table-wrapper') && !isExplicitAuthorDir(wrapper)) {
        wrapper.setAttribute('dir', tableDir);
        wrapper.setAttribute('data-bidi-auto', 'true');
      }
      return;
    }

    // 4. Table cells (<td>, <th>)
    // Never place auto `dir` on <th>/<td> (that breaks consistent column alignment).
    // Inherit column/table alignment from <table> and isolate opposite-direction content with <bdi>.
    if (tag === 'td' || tag === 'th') {
      if (el.hasAttribute('dir')) {
        el.removeAttribute('dir');
        el.removeAttribute('data-bidi-auto');
      }

      const tableEl = el.closest('table') as HTMLElement | null;
      const tableDirAttr = tableEl?.getAttribute('dir');
      const tableDir: Direction =
        tableDirAttr === 'rtl' || tableDirAttr === 'ltr' ? tableDirAttr : docDefaultDir;

      // Per UX bidi rules, GFM :--- / ---: mean logical start/end inside RTL tables.
      if (tableDir === 'rtl' && !el.hasAttribute('data-align-mapped')) {
        const inlineAlign = el.style.textAlign;
        if (inlineAlign === 'left') {
          el.style.textAlign = 'start';
          el.setAttribute('data-align-mapped', 'true');
        } else if (inlineAlign === 'right') {
          el.style.textAlign = 'end';
          el.setAttribute('data-align-mapped', 'true');
        }
      }

      const cellText = stripNonProseTokens(getBlockProseText(el));
      const rtlChars = (cellText.match(ARABIC_PERSIAN_UNICODE_REGEX) || []).length;
      const ltrChars = (cellText.match(LTR_LATIN_ALPHABET_REGEX) || []).length;
      if (rtlChars > 0 || ltrChars > 0) {
        const cellDir = getTextDirection(cellText, tableDir, tag);
        if (cellDir !== tableDir) {
          wrapLiInlineContent(el, cellDir);
        } else {
          unwrapBdiWrapper(el);
        }
      } else {
        unwrapBdiWrapper(el);
      }
      return;
    }

    // 5. Blockquotes (<blockquote>)
    if (tag === 'blockquote') {
      const parentList = el.closest('ul, ol') as HTMLElement | null;
      if (parentList) {
        const parentDirAttr = parentList.getAttribute('dir');
        const listDir: Direction =
          parentDirAttr === 'rtl' || parentDirAttr === 'ltr' ? parentDirAttr : docDefaultDir;
        el.setAttribute('dir', listDir);
        el.setAttribute('data-bidi-auto', 'true');
        el.style.textAlign = listDir === 'rtl' ? 'right' : 'left';
      } else {
        const text = getBlockProseText(el);
        const bqDir = getTextDirection(text, docDefaultDir, tag);
        el.setAttribute('dir', bqDir);
        el.setAttribute('data-bidi-auto', 'true');
        el.style.textAlign = bqDir === 'rtl' ? 'right' : 'left';
      }
      return;
    }

    // 6. Headings (<h1>–<h6>): text dir from content, alignment from document direction
    if (HEADING_TAGS.has(tag)) {
      const text = getBlockProseText(el);
      const headingDir = getTextDirection(text, docDefaultDir, tag);
      el.setAttribute('dir', headingDir);
      el.setAttribute('data-bidi-auto', 'true');
      el.style.textAlign = docDefaultDir === 'rtl' ? 'right' : 'left';
      return;
    }

    // 7. Paragraphs (<p>): independent text dir and alignment from own content
    if (tag === 'p') {
      const text = getBlockProseText(el);
      const pDir = getTextDirection(text, docDefaultDir, tag);
      el.setAttribute('dir', pDir);
      el.setAttribute('data-bidi-auto', 'true');
      el.style.textAlign = pDir === 'rtl' ? 'right' : 'left';
    }
  });
}

/**
 * React hook that applies dominance-based text direction and alignment to block-level elements
 * via a post-render DOM sweep on the referenced container.
 *
 * @param containerRef Ref pointing to the container element containing rendered Markdown.
 * @param docDefaultDir The document default direction ('rtl' | 'ltr').
 * @param enabled Whether dominance-based bidi resolution is active. Defaults to true.
 */
export function useDominanceDirection(
  containerRef: React.RefObject<HTMLElement | null>,
  docDefaultDir: Direction = 'ltr',
  enabled: boolean = true
): void {
  React.useEffect(() => {
    if (!enabled || !containerRef.current) return;
    applyDominanceDirection(containerRef.current, docDefaultDir);
  }, [containerRef, docDefaultDir, enabled]);
}

/**
 * Checks if a text string has RTL direction based on first strong character.
 */
export function isRtlText(text: string): boolean {
  return detectFirstStrongDirection(text) === 'rtl';
}

export { rehypeAutoDirection, DEFAULT_AUTO_DIR_TAGS } from './autoDirectionPlugin';
export type { RehypeAutoDirectionOptions } from './autoDirectionPlugin';

export {
  getActiveDirectionPreference,
  setActiveDirectionPreference,
  resetDirectionPreference,
  subscribeDirectionPreference,
  useDirectionPreference,
} from './directionPreferences';
export type { DirectionPreference } from './directionPreferences';
