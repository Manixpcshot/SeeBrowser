// Persisted state: settings, spaces, bookmarks, history, downloads, session.
// The document is stored by Rust (JSON file in the app-data dir, or next to
// the executable in portable mode) and by localStorage in the web demo.
import { host } from "./host";
import type {
  Bookmark,
  DownloadItem,
  HistoryEntry,
  SearchEngineId,
  SessionTab,
  Settings,
  Space,
  UAPreset,
} from "./types";
import { uid } from "./util";

export interface EngineDef {
  id: SearchEngineId;
  name: string;
  home: string;
  url: (q: string) => string;
  /** brand colour used for the little engine chip */
  color: string;
}

export const SEARCH_ENGINES: Record<SearchEngineId, EngineDef> = {
  google: {
    id: "google",
    name: "Google",
    home: "https://www.google.com",
    url: (q) => `https://www.google.com/search?q=${encodeURIComponent(q)}&sourceid=seebrowser`,
    color: "#4285f4",
  },
  brave: {
    id: "brave",
    name: "Brave",
    home: "https://search.brave.com",
    url: (q) => `https://search.brave.com/search?q=${encodeURIComponent(q)}`,
    color: "#fb542b",
  },
  duckduckgo: {
    id: "duckduckgo",
    name: "DuckDuckGo",
    home: "https://duckduckgo.com",
    url: (q) => `https://duckduckgo.com/?q=${encodeURIComponent(q)}`,
    color: "#de5833",
  },
  bing: {
    id: "bing",
    name: "Bing",
    home: "https://www.bing.com",
    url: (q) => `https://www.bing.com/search?q=${encodeURIComponent(q)}`,
    color: "#0aa1a1",
  },
};

export const ENGINE_ORDER: SearchEngineId[] = ["google", "brave", "duckduckgo", "bing"];

export interface AccentDef {
  id: string;
  hex: string;
  name: { fa: string; en: string };
}

export const ACCENTS: AccentDef[] = [
  { id: "teal", hex: "#2dd4bf", name: { fa: "فیروزه‌ای", en: "Teal" } },
  { id: "violet", hex: "#8b8cf8", name: { fa: "بنفش", en: "Violet" } },
  { id: "blue", hex: "#4f9dff", name: { fa: "آبی", en: "Blue" } },
  { id: "amber", hex: "#f2b23c", name: { fa: "کهربایی", en: "Amber" } },
  { id: "rose", hex: "#fb7185", name: { fa: "سرخ", en: "Rose" } },
  { id: "green", hex: "#4ade80", name: { fa: "سبز", en: "Green" } },
];

export const SPACE_COLORS = ["#2dd4bf", "#8b8cf8", "#4f9dff", "#f2b23c", "#fb7185", "#4ade80"];

export const UA_STRINGS: Record<UAPreset, string | undefined> = {
  default: undefined,
  chrome:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  firefox: "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0",
  safari:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_6) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.6 Safari/605.1.15",
  mobile:
    "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
};

export const FORCE_DARK_CSS = `
  html { filter: invert(1) hue-rotate(180deg) !important; background: #111 !important; }
  img, video, picture, canvas, [style*="background-image"], svg image {
    filter: invert(1) hue-rotate(180deg) !important;
  }
`;

export function defaultSpeedDial(lang: "fa" | "en"): { title: string; url: string }[] {
  const fa = lang === "fa";
  return [
    { title: "Google", url: "https://www.google.com" },
    { title: fa ? "یوتیوب" : "YouTube", url: "https://www.youtube.com" },
    { title: "GitHub", url: "https://github.com" },
    { title: fa ? "ویکی‌پدیا" : "Wikipedia", url: fa ? "https://fa.wikipedia.org" : "https://en.wikipedia.org" },
    { title: "Gmail", url: "https://mail.google.com" },
    { title: fa ? "اخبار" : "News", url: "https://news.google.com" },
    { title: fa ? "ترجمه" : "Translate", url: "https://translate.google.com" },
    { title: fa ? "نقشه" : "Maps", url: "https://maps.google.com" },
  ];
}

export const DEFAULT_SETTINGS: Settings = {
  theme: "dark",
  accent: "#2dd4bf",
  language: "en",
  searchEngine: "google",
  suggestions: true,
  homepage: "see://newtab",
  startup: "restore",
  showSidebar: true,
  sidebarSide: "start",
  forceDarkWebsites: false,
  adBlock: true,
  density: "comfortable",
  engine: "webview",
  userAgent: "default",
  defaultZoom: 1,
  customCss: "",
  speedDial: defaultSpeedDial("en"),
  clock24: true,
  openLinksInNewTab: false,
};

export function defaultSpaces(lang: "fa" | "en" = "en"): Space[] {
  const fa = lang === "fa";
  return [
    { id: "personal", name: fa ? "شخصی" : "Personal", emoji: "🌿", color: "#2dd4bf" },
    { id: "work", name: fa ? "کار" : "Work", emoji: "🧭", color: "#8b8cf8" },
  ];
}

export const DEFAULT_SPACES: Space[] = defaultSpaces("en");

/** Bumped when the stored shape (or its defaults) changes. */
const SCHEMA = 3;

interface Persisted {
  schema?: number;
  settings?: Partial<Settings>;
  spaces?: Space[];
  activeSpace?: string;
  bookmarks?: Bookmark[];
  history?: HistoryEntry[];
  downloads?: DownloadItem[];
  session?: SessionTab[];
}

class Store {
  settings: Settings = { ...DEFAULT_SETTINGS };
  spaces: Space[] = [...DEFAULT_SPACES];
  activeSpace = DEFAULT_SPACES[0].id;
  bookmarks: Bookmark[] = [];
  history: HistoryEntry[] = [];
  downloads: DownloadItem[] = [];
  session: SessionTab[] = [];

  private timer = 0;

  async load(): Promise<void> {
    let raw: Persisted = {};
    try {
      raw = (await host.readStore()) as Persisted;
    } catch {
      raw = {};
    }

    // Settings are merged so an older store automatically gains new keys.
    this.settings = { ...DEFAULT_SETTINGS, ...(raw.settings ?? {}) };
    if (!ACCENTS.some((a) => a.hex === this.settings.accent)) this.settings.accent = DEFAULT_SETTINGS.accent;

    // schema < 3 shipped Persian-first defaults. English is the primary UI
    // language now, so a legacy store that never had an explicit choice is
    // switched over once (and its default speed dial is re-labelled).
    if ((raw.schema ?? 0) < SCHEMA && !this.settings.languagePinned) {
      this.settings.language = DEFAULT_SETTINGS.language;
      if (!Array.isArray(raw.settings?.speedDial)) this.settings.speedDial = defaultSpeedDial(this.settings.language);
    }
    if (!Array.isArray(this.settings.speedDial) || !this.settings.speedDial.length) {
      this.settings.speedDial = defaultSpeedDial(this.settings.language);
    }

    if (Array.isArray(raw.spaces) && raw.spaces.length) this.spaces = raw.spaces;
    else this.spaces = defaultSpaces(this.settings.language);
    this.activeSpace = raw.activeSpace && this.spaces.some((s) => s.id === raw.activeSpace)
      ? raw.activeSpace
      : this.spaces[0].id;

    this.bookmarks = Array.isArray(raw.bookmarks) ? raw.bookmarks : [];
    this.history = Array.isArray(raw.history) ? raw.history : [];
    this.downloads = Array.isArray(raw.downloads) ? raw.downloads : [];
    this.session = Array.isArray(raw.session) ? raw.session : [];
  }

  save(immediate = false): void {
    const write = () => {
      void host
        .writeStore({
          schema: SCHEMA,
          settings: this.settings,
          spaces: this.spaces,
          activeSpace: this.activeSpace,
          bookmarks: this.bookmarks.slice(0, 500),
          history: this.history.slice(0, 3000),
          downloads: this.downloads.slice(0, 300),
          session: this.session,
        })
        .catch(() => {});
    };
    if (immediate) {
      write();
      return;
    }
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(write, 300);
  }

  /* ----------------------------- history ----------------------------- */

  addHistory(url: string, title: string): void {
    if (!/^https?:/i.test(url)) return;
    const existing = this.history.find((h) => h.url === url);
    if (existing) {
      existing.time = Date.now();
      existing.visits += 1;
      if (title) existing.title = title;
    } else {
      this.history.unshift({ url, title: title || url, time: Date.now(), visits: 1 });
    }
    this.history.sort((a, b) => b.time - a.time);
    if (this.history.length > 3000) this.history.length = 3000;
    this.save();
  }

  removeHistory(url: string): void {
    this.history = this.history.filter((h) => h.url !== url);
    this.save(true);
  }

  clearHistory(): void {
    this.history = [];
    this.save(true);
  }

  /** Most visited pages, used by the new-tab page. */
  topSites(limit = 8): HistoryEntry[] {
    return [...this.history].sort((a, b) => b.visits - a.visits || b.time - a.time).slice(0, limit);
  }

  /* ---------------------------- bookmarks ---------------------------- */

  isBookmarked(url: string): boolean {
    return this.bookmarks.some((b) => b.url === url);
  }

  toggleBookmark(url: string, title: string): boolean {
    const index = this.bookmarks.findIndex((b) => b.url === url);
    if (index >= 0) {
      this.bookmarks.splice(index, 1);
      this.save(true);
      return false;
    }
    this.bookmarks.unshift({ id: uid(), title: title || url, url, addedAt: Date.now() });
    this.save(true);
    return true;
  }

  removeBookmark(url: string): void {
    this.bookmarks = this.bookmarks.filter((b) => b.url !== url);
    this.save(true);
  }

  /* ----------------------------- spaces ----------------------------- */

  space(id: string): Space {
    return this.spaces.find((s) => s.id === id) ?? this.spaces[0];
  }

  addSpace(space: Omit<Space, "id">): Space {
    const created: Space = { ...space, id: uid() };
    this.spaces.push(created);
    this.save(true);
    return created;
  }

  updateSpace(id: string, patch: Partial<Space>): void {
    const space = this.spaces.find((s) => s.id === id);
    if (!space) return;
    Object.assign(space, patch);
    this.save(true);
  }

  removeSpace(id: string): void {
    if (this.spaces.length <= 1) return;
    this.spaces = this.spaces.filter((s) => s.id !== id);
    if (this.activeSpace === id) this.activeSpace = this.spaces[0].id;
    this.save(true);
  }
}

export const store = new Store();
