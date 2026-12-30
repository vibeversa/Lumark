import { TabItem } from './types';

/**
 * Normalizes a file path by converting backslashes to forward slashes,
 * collapsing redundant slashes, resolving `.` and `..` segments safely,
 * and stripping trailing slashes. Preserves Unicode/Persian filenames and
 * POSIX case sensitivity.
 */
export function normalizePath(rawPath: string): string {
  if (!rawPath) return '';
  let p = rawPath.trim().replace(/\\/g, '/');
  // Collapse multiple consecutive slashes
  p = p.replace(/\/+/g, '/');

  const isAbsolutePosix = p.startsWith('/');
  const driveMatch = /^[a-zA-Z]:/.exec(p);
  const drivePrefix = driveMatch ? driveMatch[0] : '';
  const isAbsoluteWin = Boolean(drivePrefix && p.charAt(2) === '/');

  const body = drivePrefix ? p.slice(drivePrefix.length) : p;
  const segments = body.split('/');
  const resolved: string[] = [];

  for (const seg of segments) {
    if (!seg || seg === '.') {
      continue;
    }
    if (seg === '..') {
      if (resolved.length > 0 && resolved[resolved.length - 1] !== '..') {
        resolved.pop();
      } else if (!isAbsolutePosix && !isAbsoluteWin) {
        resolved.push('..');
      }
      continue;
    }
    resolved.push(seg);
  }

  let result = resolved.join('/');
  if (isAbsoluteWin) {
    result = `${drivePrefix}/${result}`;
  } else if (drivePrefix) {
    result = `${drivePrefix}${result}`;
  } else if (isAbsolutePosix) {
    result = `/${result}`;
  }

  if (result.length > 1 && result.endsWith('/') && !(isAbsoluteWin && result.length === 3)) {
    result = result.slice(0, -1);
  }
  return result;
}

/**
 * Compares two paths for equality considering platform differences.
 * Windows drive letter paths are case-insensitive.
 * POSIX / Linux paths are case-sensitive.
 */
export function arePathsEqual(pathA: string, pathB: string): boolean {
  const normA = normalizePath(pathA);
  const normB = normalizePath(pathB);

  // Check if either appears to be a Windows path with drive letter (e.g. C:/...)
  const isWindowsA = /^[a-zA-Z]:\//.test(normA);
  const isWindowsB = /^[a-zA-Z]:\//.test(normB);

  if (isWindowsA || isWindowsB) {
    return normA.toLowerCase() === normB.toLowerCase();
  }

  return normA === normB;
}

const ANDROID_URI_CACHE_KEY_RE = /\/(?:wails-picker|intent-docs|docs)\/([0-9a-f]{16})\/[^/]+$/i;

/**
 * Normalizes an Android source URI (e.g. content:// or file://) for stable
 * identity comparisons while preserving query/path case and Unicode characters.
 */
export function normalizeSourceUri(rawUri?: string | null): string {
  if (!rawUri) return '';
  return rawUri.trim();
}

/**
 * Extracts the deterministic URI-derived cache bucket key produced by Android's
 * document copy helpers (`wails-picker/<key>/<name>`, `intent-docs/<key>/<name>`,
 * or unified `docs/<key>/<name>`).
 *
 * The key is derived from the source URI string — never from filename or file
 * content — so distinct source URIs with identical filenames/contents remain
 * distinct documents.
 */
export function extractAndroidCacheUriKey(rawPath?: string | null): string | null {
  if (!rawPath) return null;
  const normalized = normalizePath(rawPath);
  const match = ANDROID_URI_CACHE_KEY_RE.exec(normalized);
  return match ? match[1].toLowerCase() : null;
}

export interface DocumentIdentity {
  filePath: string;
  sourceUri?: string;
}

/**
 * Determines whether two document references represent the same underlying
 * document.
 *
 * Precedence:
 * 1. When both provide a `sourceUri`, compare normalized source URIs directly.
 * 2. When both point into Android URI-keyed cache directories, compare their
 *    URI-derived cache bucket keys (matching the same URI even across legacy
 *    `wails-picker/`, `intent-docs/`, and unified `docs/` directories).
 * 3. Otherwise compare normalized filesystem paths via `arePathsEqual()`.
 *
 * Never matches by filename, file size, modification time, or content hash.
 */
export function areDocumentsEqual(a: DocumentIdentity, b: DocumentIdentity): boolean {
  const uriA = normalizeSourceUri(a.sourceUri);
  const uriB = normalizeSourceUri(b.sourceUri);

  if (uriA && uriB) {
    return uriA === uriB;
  }

  const cacheKeyA = extractAndroidCacheUriKey(a.filePath);
  const cacheKeyB = extractAndroidCacheUriKey(b.filePath);
  if (cacheKeyA && cacheKeyB) {
    return cacheKeyA === cacheKeyB;
  }

  return arePathsEqual(a.filePath, b.filePath);
}

/**
 * Computes a deterministic identity key for coalescing concurrent opens of the
 * same document.
 */
export function getDocumentIdentityKey(identity: DocumentIdentity): string {
  const uri = normalizeSourceUri(identity.sourceUri);
  if (uri) return `uri:${uri}`;
  const cacheKey = extractAndroidCacheUriKey(identity.filePath);
  if (cacheKey) return `cache-uri:${cacheKey}`;
  const normPath = normalizePath(identity.filePath);
  return /^[a-zA-Z]:\//.test(normPath) ? `path:${normPath.toLowerCase()}` : `path:${normPath}`;
}

/**
 * Extracts filename and immediate parent directory from a path.
 */
export function extractPathDetails(rawPath: string): { filename: string; parentDir: string } {
  const normalized = normalizePath(rawPath);
  if (!normalized) {
    return { filename: 'Untitled.md', parentDir: '' };
  }

  const parts = normalized.split('/').filter(Boolean);
  if (parts.length === 0) {
    return { filename: 'Untitled.md', parentDir: '' };
  }

  const filename = parts[parts.length - 1];
  const parentDir = parts.length > 1 ? parts[parts.length - 2] : '';

  return { filename, parentDir };
}

/**
 * Disambiguates tab titles when multiple tabs share identical filenames.
 * If unique: displayTitle = filename
 * If collision: displayTitle = `${filename} — ${parentDir}`
 */
export function disambiguateTitles(tabs: TabItem[]): TabItem[] {
  const filenameCounts = new Map<string, number>();

  for (const tab of tabs) {
    const fn = tab.filename;
    filenameCounts.set(fn, (filenameCounts.get(fn) || 0) + 1);
  }

  return tabs.map((tab) => {
    const count = filenameCounts.get(tab.filename) || 0;
    let displayTitle = tab.filename;

    if (count > 1) {
      if (tab.parentDir) {
        displayTitle = `${tab.filename} — ${tab.parentDir}`;
      } else {
        displayTitle = `${tab.filename} (${tab.filePath})`;
      }
    }

    return {
      ...tab,
      displayTitle,
    };
  });
}
