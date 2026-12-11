export type ThemeMode = 'dark' | 'light';

export type ColorThemeId = 'green' | 'cyan' | 'purple' | 'orange' | 'rose';

export interface ColorThemeConfig {
  id: ColorThemeId;
  name: string;
  accentHex: string;
  dark: [string, string, string, string, string];
  light: [string, string, string, string, string];
}

export interface Tracker {
  id: string;
  title: string;
  unit: string;
  color: ColorThemeId;
  entries: Record<string, number>;
  thresholds?: [number, number, number, number];
  createdAt: string;
}

export type AggregationMode = 'increment_event' | 'daily_sum' | 'daily_max';

export type BindingSourceType =
  | 'api_requests'
  | 'webhook_events'
  | 'git_commits'
  | 'custom_source';

export interface ActivityBinding {
  id: string;
  trackerId: string;
  sourceName: string;
  sourceType: BindingSourceType;
  unitLabel: string;
  aggregationMode: AggregationMode;
  enabled: boolean;
  colorThresholds?: [number, number, number, number];
  lastEventAt?: string;
  createdAt: string;
}

export type ViewRange = 'rolling' | number;

export interface GridDay {
  dateKey: string;
  date: Date;
  inRange: boolean;
  isToday: boolean;
  isFuture: boolean;
  dayOfWeekIndex: number; // 0 = Monday ... 6 = Sunday
}

export interface MonthLabel {
  label: string;
  weekIndex: number;
}

export interface HeatmapGridData {
  weeks: GridDay[][];
  monthLabels: MonthLabel[];
  rangeStartKey: string;
  rangeEndKey: string;
}

export interface TrackerStats {
  totalInView: number;
  activeDaysInView: number;
  maxOverall: number;
  maxInView: number;
  currentStreak: number;
}

export interface AppExportPayload {
  version: 1;
  exportedAt: string;
  trackers: Tracker[];
  bindings?: ActivityBinding[];
}
