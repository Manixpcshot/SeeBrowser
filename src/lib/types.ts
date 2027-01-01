// Shared types for the SeeBrowser chrome UI.

export type Lang = "fa" | "en";
export type ThemeMode = "dark" | "light" | "system";
export type SearchEngineId = "google" | "brave" | "duckduckgo" | "bing";
export type EngineId = "webview" | "servo";
export type Density = "comfortable" | "compact";
export type StartupMode = "restore" | "newtab" | "homepage";
export type UAPreset = "default" | "chrome" | "firefox" | "safari" | "mobile";

export interface Settings {
  theme: ThemeMode;
  accent: string;
  language: Lang;
  /** true once the user picked a language themselves (2.1+ stores). */
  languagePinned?: boolean;
  searchEngine: SearchEngineId;
  suggestions: boolean;
  homepage: string;
  startup: StartupMode;
  showSidebar: boolean;
  sidebarSide: "start" | "end";
  forceDarkWebsites: boolean;
  adBlock: boolean;
  density: Density;
  engine: EngineId;
  userAgent: UAPreset;
  defaultZoom: number;
  customCss: string;
  speedDial: { title: string; url: string }[];
  clock24: boolean;
  openLinksInNewTab: boolean;
}

export interface Space {
  id: string;
  name: string;
  emoji: string;
  color: string;
}

export type InternalPage =
  | "newtab"
  | "settings"
  | "history"
  | "bookmarks"
  | "downloads"
  | "about"
  | "shortcuts"
  | "results";

export interface Tab {
  id: string;
  spaceId: string;
  kind: "web" | "internal";
  page: InternalPage;
  url: string;
  title: string;
  loading: boolean;
  pinned: boolean;
  isPrivate: boolean;
  /** the native webview has actually been created */
  created: boolean;
  canBack: boolean;
  canFwd: boolean;
  zoom: number;
  blocked: number;
  /** Set when the native view for this tab could not be created. */
  error?: string;
  /** The page never finished loading (blank window) — offer quick results. */
  stalled?: boolean;
  /** demo mode only: the current address of the embedded frame */
  depth?: number;
}

export interface Bookmark {
  id: string;
  title: string;
  url: string;
  addedAt: number;
}
export interface HistoryEntry {
  url: string;
  title: string;
  time: number;
  visits: number;
}
export interface DownloadItem {
  id: string;
  url: string;
  path: string;
  time: number;
  success: boolean | null;
}
export interface SessionTab {
  url: string;
  pinned: boolean;
  private: boolean;
  spaceId?: string;
}

/* ------------------------------ host layer ------------------------------ */

export interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface TabOptions {
  userAgent?: string;
  forceDark: boolean;
  adBlock: boolean;
  customCss?: string;
  zoom: number;
  private: boolean;
}

export interface TabEvent {
  label: string;
  type:
    | "navigate"
    | "title"
    | "loading"
    | "finished"
    | "new-tab"
    | "download-start"
    | "download-done"
    | "blocked"
    | "shortcut";
  url?: string;
  title?: string;
  canGoBack?: boolean;
  canGoForward?: boolean;
  path?: string;
  success?: boolean;
}

export interface EngineInfo {
  engine: string;
  servoAvailable: boolean;
  servoNote: string;
  version: string;
  os: string;
  arch: string;
  portable: boolean;
}

/** One hit from the in-app (Rust-side) search back end. */
export interface SearchHit {
  title: string;
  url: string;
  snippet: string;
  source: string;
}
