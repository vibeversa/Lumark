import * as SettingsService from '../../../bindings/markdown-viewer/internal/settings/service';
import type { SettingsDTO } from '../../../bindings/markdown-viewer/internal/settings/models';
import type { SettingsBackendAdapter } from './settingsStore';
import { AppSettings, DEFAULT_APP_SETTINGS, DirectionOption, ReadingWidth, ThemeOption, TocPosition } from './types';

function dtoToAppSettings(dto: SettingsDTO): AppSettings {
  const showToc = dto.showToc ?? DEFAULT_APP_SETTINGS.showToc;
  const rawLastActive = (dto as unknown as { lastActiveTab?: unknown }).lastActiveTab;
  return {
    schemaVersion: dto.schemaVersion || DEFAULT_APP_SETTINGS.schemaVersion,
    theme: (dto.theme as ThemeOption) || DEFAULT_APP_SETTINGS.theme,
    defaultDirection: (dto.defaultDirection as DirectionOption) || DEFAULT_APP_SETTINGS.defaultDirection,
    defaultZoom: typeof dto.defaultZoom === 'number' ? dto.defaultZoom : DEFAULT_APP_SETTINGS.defaultZoom,
    restoreOpenTabs: typeof dto.restoreOpenTabs === 'boolean' ? dto.restoreOpenTabs : DEFAULT_APP_SETTINGS.restoreOpenTabs,
    openTabs: Array.isArray(dto.openTabs) ? [...dto.openTabs] : [],
    lastActiveTab: typeof rawLastActive === 'string' && rawLastActive.trim()
      ? rawLastActive
      : undefined,
    maxRecentFiles: typeof dto.maxRecentFiles === 'number' ? dto.maxRecentFiles : DEFAULT_APP_SETTINGS.maxRecentFiles,
    showToc,
    showTableOfContents: showToc,
    tocPosition: (dto.tocPosition as TocPosition) || DEFAULT_APP_SETTINGS.tocPosition,
    readingWidth: (dto.readingWidth as ReadingWidth) || DEFAULT_APP_SETTINGS.readingWidth,
  };
}

function appSettingsToDto(settings: AppSettings): SettingsDTO {
  const showToc = settings.showTableOfContents ?? settings.showToc ?? true;
  return {
    schemaVersion: settings.schemaVersion || DEFAULT_APP_SETTINGS.schemaVersion,
    theme: settings.theme,
    defaultDirection: settings.defaultDirection,
    defaultZoom: settings.defaultZoom,
    restoreOpenTabs: settings.restoreOpenTabs,
    openTabs: Array.isArray(settings.openTabs) ? [...settings.openTabs] : [],
    lastActiveTab: settings.lastActiveTab || '',
    maxRecentFiles: settings.maxRecentFiles,
    showToc,
    tocPosition: settings.tocPosition || 'left',
    readingWidth: settings.readingWidth || 'medium',
  } as SettingsDTO;
}

/**
 * Adapter that persists user preferences, open tabs, and last active tab identity
 * through the Wails v3 Go SettingsService (stored in platform private config dir).
 */
export class WailsSettingsAdapter implements SettingsBackendAdapter {
  async getSettings(): Promise<AppSettings> {
    const dto = await SettingsService.GetSettings();
    return dtoToAppSettings(dto);
  }

  async saveSettings(settings: AppSettings): Promise<void> {
    await SettingsService.SaveSettings(appSettingsToDto(settings));
  }

  async resetSettings(): Promise<AppSettings> {
    const dto = await SettingsService.ResetSettings();
    return dtoToAppSettings(dto);
  }
}
