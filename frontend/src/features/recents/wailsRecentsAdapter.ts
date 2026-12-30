import * as RecentsService from '../../../bindings/markdown-viewer/internal/recents/service';
import type { RecentFileDTO } from '../../../bindings/markdown-viewer/internal/recents/models';
import type { RecentsBackendAdapter } from './recentsStore';
import type { RecentFileItem } from './types';

function dtoToRecentItem(dto: RecentFileDTO): RecentFileItem {
  const filePath = dto.path || '';
  const parts = filePath.replace(/\\/g, '/').split('/').filter(Boolean);
  const fallbackName = parts.length > 0 ? parts[parts.length - 1] : 'document.md';
  return {
    filePath,
    filename: dto.filename && dto.filename.trim() ? dto.filename : fallbackName,
    lastOpenedAt: dto.lastOpenedAt || undefined,
    exists: dto.exists,
  };
}

/**
 * Adapter that persists Recent Files through the Wails v3 Go RecentsService
 * (stored in the platform config directory; on Android, private internal files dir).
 */
export class WailsRecentsAdapter implements RecentsBackendAdapter {
  async getRecentFiles(): Promise<RecentFileItem[]> {
    const dtos = await RecentsService.GetRecentFiles();
    if (!Array.isArray(dtos)) return [];
    return dtos
      .filter((dto): dto is RecentFileDTO => Boolean(dto && typeof dto.path === 'string' && dto.path.trim()))
      .map(dtoToRecentItem);
  }

  async addRecentFile(filePath: string): Promise<RecentFileItem> {
    const dto = await RecentsService.AddRecentFile(filePath);
    return dtoToRecentItem(dto);
  }

  async removeRecentFile(filePath: string): Promise<void> {
    await RecentsService.RemoveRecentFile(filePath);
  }

  async clearRecentFiles(): Promise<void> {
    await RecentsService.ClearRecentFiles();
  }
}

/**
 * Detects whether the Wails RPC bridge is available at runtime.
 */
export function isWailsRuntimeAvailable(): boolean {
  if (typeof window === 'undefined') return false;
  const win = window as unknown as {
    wails?: unknown;
    _wails?: unknown;
  };
  return Boolean(win._wails || win.wails);
}
