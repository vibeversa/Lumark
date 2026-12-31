import { ThemePreference } from '../viewport/themeStore';
import { DirectionPreference } from '../direction/directionPreferences';

export type ThemeOption = ThemePreference;
export type DirectionOption = DirectionPreference;
export type TocPosition = 'left' | 'right' | 'auto';
export type ReadingWidth = 'narrow' | 'medium' | 'wide';

export interface AppSettings {
  schemaVersion: number;
  theme: ThemeOption;
  defaultDirection: DirectionOption;
  defaultZoom: number;
  restoreOpenTabs: boolean;
  openTabs?: string[];
  lastActiveTab?: string;
  maxRecentFiles: number;
  showToc?: boolean;
  showTableOfContents?: boolean;
  tocPosition?: TocPosition;
  readingWidth?: ReadingWidth;
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  schemaVersion: 1,
  theme: 'system',
  defaultDirection: 'auto',
  defaultZoom: 1.0,
  restoreOpenTabs: true,
  openTabs: [],
  maxRecentFiles: 50,
  showToc: true,
  showTableOfContents: true,
  tocPosition: 'auto',
  readingWidth: 'medium',
};
