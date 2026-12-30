import { describe, it, expect } from 'vitest';
import {
  areDocumentsEqual,
  arePathsEqual,
  extractAndroidCacheUriKey,
  getDocumentIdentityKey,
  normalizePath,
} from './tabUtils';
import { createTabStore } from './tabStore';

describe('tabUtils path normalization & deduplication', () => {
  it('resolves . and .. segments cleanly for POSIX paths', () => {
    expect(normalizePath('/data/user/0/com.lumark.app/cache/./a/../doc.md')).toBe(
      '/data/user/0/com.lumark.app/cache/doc.md'
    );
    expect(normalizePath('/a/b//c/')).toBe('/a/b/c');
    expect(normalizePath('notes/./sub/../readme.md')).toBe('notes/readme.md');
  });

  it('preserves Windows drive letters and resolves relative segments', () => {
    expect(normalizePath('C:\\Users\\demo\\.\\docs\\..\\readme.md')).toBe(
      'C:/Users/demo/readme.md'
    );
  });

  it('preserves Unicode and Persian filenames', () => {
    const persian = '/sdcard/Download/یادداشت من (1).md';
    expect(normalizePath(persian)).toBe(persian);
    expect(arePathsEqual(persian, '/sdcard/Download/./foo/../یادداشت من (1).md')).toBe(true);
  });

  it('remains case-sensitive on POSIX paths', () => {
    expect(arePathsEqual('/docs/Readme.md', '/docs/readme.md')).toBe(false);
  });

  it('matches same URI-keyed cache bucket across wails-picker, intent-docs, and docs', () => {
    const key = '0123456789abcdef';
    const pickerPath = `/data/user/0/com.lumark.app/cache/wails-picker/${key}/sample.md`;
    const intentPath = `/data/user/0/com.lumark.app/cache/intent-docs/${key}/sample.md`;
    const unifiedPath = `/data/user/0/com.lumark.app/cache/docs/${key}/sample.md`;

    expect(extractAndroidCacheUriKey(pickerPath)).toBe(key);
    expect(extractAndroidCacheUriKey(intentPath)).toBe(key);
    expect(extractAndroidCacheUriKey(unifiedPath)).toBe(key);
    expect(areDocumentsEqual({ filePath: pickerPath }, { filePath: intentPath })).toBe(true);
    expect(areDocumentsEqual({ filePath: intentPath }, { filePath: unifiedPath })).toBe(true);
  });

  it('matches same sourceUri even if local cache paths differ', () => {
    const uri = 'content://com.android.externalstorage.documents/document/primary%3ADownload%2Fguide.md';
    expect(
      areDocumentsEqual(
        { filePath: '/cache/wails-picker/1111111111111111/guide.md', sourceUri: uri },
        { filePath: '/cache/intent-docs/2222222222222222/guide.md', sourceUri: uri }
      )
    ).toBe(true);
  });

  it('keeps different sourceUris with identical display names and contents separate', () => {
    const store = createTabStore();
    const first = store.openTab({
      filePath: '/cache/docs/aaaaaaaaaaaaaaaa/note.md',
      sourceUri: 'content://provider/doc/1',
      filename: 'note.md',
      content: '# Identical content',
    });
    const second = store.openTab({
      filePath: '/cache/docs/bbbbbbbbbbbbbbbb/note.md',
      sourceUri: 'content://provider/doc/2',
      filename: 'note.md',
      content: '# Identical content',
    });

    expect(store.getState().tabs).toHaveLength(2);
    expect(second.id).not.toBe(first.id);
    expect(store.getState().activeTabId).toBe(second.id);
  });

  it('keeps different local filesystem paths with identical names and contents separate', () => {
    const store = createTabStore();
    store.openTab({ filePath: '/docs/a/readme.md', content: '# Same' });
    store.openTab({ filePath: '/docs/b/readme.md', content: '# Same' });
    expect(store.getState().tabs).toHaveLength(2);
  });

  it('activates existing tab when same source document is reopened via different entry point', () => {
    const store = createTabStore();
    const first = store.openTab({
      filePath: '/cache/intent-docs/abcdef0123456789/راهنما.md',
      filename: 'راهنما.md',
      content: '# سلام',
    });
    store.openTab({
      filePath: '/cache/docs/9876543210fedcba/other.md',
      filename: 'other.md',
      content: '# Other',
    });
    expect(store.getState().tabs).toHaveLength(2);

    const reopened = store.openTab({
      filePath: '/cache/wails-picker/abcdef0123456789/راهنما.md',
      filename: 'راهنما.md',
      content: '# سلام',
    });
    expect(store.getState().tabs).toHaveLength(2);
    expect(store.getState().activeTabId).toBe(first.id);
    expect(reopened.id).toBe(first.id);
  });

  it('produces consistent identity keys for equivalent documents', () => {
    const key = 'abcdef0123456789';
    expect(getDocumentIdentityKey({ filePath: `/cache/wails-picker/${key}/a.md` })).toBe(
      getDocumentIdentityKey({ filePath: `/cache/docs/${key}/a.md` })
    );
    expect(getDocumentIdentityKey({ filePath: '/docs/./sub/../a.md' })).toBe(
      getDocumentIdentityKey({ filePath: '/docs/a.md' })
    );
    expect(
      getDocumentIdentityKey({ filePath: '/cache/docs/1111111111111111/a.md', sourceUri: 'content://doc/1' })
    ).not.toBe(
      getDocumentIdentityKey({ filePath: '/cache/docs/1111111111111111/a.md', sourceUri: 'content://doc/2' })
    );
  });

  it('activates existing tab when equivalent normalized path is opened', () => {
    const store = createTabStore();
    const first = store.openTab({ filePath: '/cache/wails-picker/abc123/sample.md', content: '# Hi' });
    store.openTab({ filePath: '/cache/wails-picker/def456/other.md', content: '# Other' });
    expect(store.getState().tabs).toHaveLength(2);

    const reopened = store.openTab({
      filePath: '/cache/wails-picker/abc123/./sub/../sample.md',
      content: '# Hi',
    });
    expect(store.getState().tabs).toHaveLength(2);
    expect(store.getState().activeTabId).toBe(first.id);
    expect(reopened.id).toBe(first.id);
  });

  it('keeps two different files with identical contents as distinct tabs', () => {
    const store = createTabStore();
    store.openTab({ filePath: '/cache/wails-picker/uri-hash-1/note.md', content: '# Same content' });
    store.openTab({ filePath: '/cache/wails-picker/uri-hash-2/note.md', content: '# Same content' });
    expect(store.getState().tabs).toHaveLength(2);
  });
});
