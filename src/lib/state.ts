// Browser state and tab operations. Everything the UI can do to tabs lives
// here; the webview reconciler (ui/webview.ts) mirrors this state onto native
// views, and the UI subscribes to the bus.
import { bus } from "./bus";
import { host } from "./host";
import { FORCE_DARK_CSS, SEARCH_ENGINES, UA_STRINGS, store } from "./store";
import { t } from "./i18n";
import type { InternalPage, Tab, TabEvent, TabOptions } from "./types";
import { hostOf, internalPageOf, isInternal, normalizeUrl, prettyUrl, searchUrlQuery, uid } from "./util";

export interface OpenTabOptions {
  activate?: boolean;
  pinned?: boolean;
  isPrivate?: boolean;
  spaceId?: string;
  index?: number;
}

export const state = {
  tabs: [] as Tab[],
  activeId: "",
  /** recently closed tabs (Ctrl+Shift+T) */
  closed: [] as { url: string; pinned: boolean; isPrivate: boolean; spaceId: string }[],
};

/** Last page-load events (newest last) — shown on see://about → Diagnostics. */
export const loadTrace: { at: number; type: string; url: string }[] = [];

export const engineUrl = (query: string): string => SEARCH_ENGINES[store.settings.searchEngine].url(query);
export const resolveUrl = (raw: string): string => normalizeUrl(raw, engineUrl);

export const activeTab = (): Tab | undefined => state.tabs.find((tab) => tab.id === state.activeId);

export const tabsOfSpace = (spaceId = store.activeSpace): Tab[] =>
  state.tabs.filter((tab) => tab.spaceId === spaceId);

/** Space tabs in visual order: pinned first. */
export const orderedTabs = (spaceId = store.activeSpace): Tab[] => {
  const list = tabsOfSpace(spaceId);
  return [...list.filter((tab) => tab.pinned), ...list.filter((tab) => !tab.pinned)];
};

export function pageTitle(page: InternalPage): string {
  switch (page) {
    case "settings":
      return t("settings");
    case "history":
      return t("history");
    case "bookmarks":
      return t("bookmarks");
    case "downloads":
      return t("downloads");
    case "about":
      return t("about");
    case "shortcuts":
      return t("shortcuts");
    case "results":
      return t("resultsTitle");
    default:
      return t("newTabTitle");
  }
}

export function internalPageOfUrl(url: string): InternalPage {
  const page = internalPageOf(url);
  const known: InternalPage[] = ["newtab", "settings", "history", "bookmarks", "downloads", "about", "shortcuts", "results"];
  return (known.includes(page as InternalPage) ? page : "newtab") as InternalPage;
}

export function tabOptions(tab: Tab): TabOptions {
  const settings = store.settings;
  return {
    userAgent: settings.userAgent === "default" ? undefined : UA_STRINGS[settings.userAgent],
    forceDark: settings.forceDarkWebsites,
    adBlock: settings.adBlock,
    customCss: settings.customCss,
    zoom: tab.zoom,
    private: tab.isPrivate,
  };
}

/* -------------------------------- tabs -------------------------------- */

export function openTab(rawUrl = "see://newtab", opts: OpenTabOptions = {}): Tab {
  const url = resolveUrl(rawUrl);
  const internal = isInternal(url);
  const page = internalPageOfUrl(url);
  const spaceId = opts.spaceId ?? store.activeSpace;
  const tab: Tab = {
    id: uid(),
    spaceId,
    kind: internal ? "internal" : "web",
    page: internal ? page : "newtab",
    url,
    title: internal ? pageTitle(page) : prettyUrl(url) || url,
    loading: !internal,
    pinned: !!opts.pinned,
    isPrivate: !!opts.isPrivate,
    created: false,
    canBack: false,
    canFwd: false,
    zoom: store.settings.defaultZoom,
    blocked: 0,
  };

  const spaceTabs = orderedTabs(spaceId);
  let insertAt: number;
  if (typeof opts.index === "number") {
    const target = spaceTabs[Math.max(0, Math.min(opts.index, spaceTabs.length))];
    insertAt = target ? state.tabs.indexOf(target) : state.tabs.length;
  } else if (tab.pinned) {
    const pinnedTabs = spaceTabs.filter((x) => x.pinned);
    const lastPinned = pinnedTabs[pinnedTabs.length - 1];
    if (lastPinned) insertAt = state.tabs.indexOf(lastPinned) + 1;
    else if (spaceTabs[0]) insertAt = state.tabs.indexOf(spaceTabs[0]);
    else insertAt = state.tabs.length;
  } else {
    const current = activeTab();
    const firstUnpinned = spaceTabs.find((x) => !x.pinned);
    if (current && current.spaceId === spaceId && !current.pinned) {
      insertAt = state.tabs.indexOf(current) + 1;
    } else if (firstUnpinned) {
      insertAt = state.tabs.indexOf(firstUnpinned);
    } else {
      insertAt = state.tabs.length;
    }
  }

  state.tabs.splice(Math.max(0, Math.min(insertAt, state.tabs.length)), 0, tab);
  bus.emit("tabs", undefined);
  if (opts.activate === false) bus.emit("tab", tab.id);
  else activate(tab.id);
  saveSession();
  return tab;
}

export function activate(id: string): void {
  const tab = state.tabs.find((x) => x.id === id);
  if (!tab) return;
  let spaceChanged = false;
  if (tab.spaceId !== store.activeSpace) {
    store.activeSpace = tab.spaceId;
    store.save();
    spaceChanged = true;
  }
  state.activeId = id;
  if (spaceChanged) bus.emit("spaces", undefined);
  bus.emit("active", undefined);
}

export function closeTab(id: string): void {
  const index = state.tabs.findIndex((tab) => tab.id === id);
  if (index < 0) return;
  const [tab] = state.tabs.splice(index, 1);
  clearStall(id);
  state.closed.push({ url: tab.url, pinned: tab.pinned, isPrivate: tab.isPrivate, spaceId: tab.spaceId });
  if (state.closed.length > 25) state.closed.shift();

  const wasActive = state.activeId === id;
  const remaining = orderedTabs(tab.spaceId);
  if (wasActive) {
    state.activeId = "";
    bus.emit("tabs", undefined);
    if (remaining.length) {
      const next = remaining[Math.min(index, remaining.length - 1)] ?? remaining[remaining.length - 1];
      activate(next.id);
    } else {
      openTab("see://newtab", { spaceId: tab.spaceId });
    }
  } else {
    bus.emit("tabs", undefined);
  }
  saveSession();
}

export function closeOtherTabs(id: string): void {
  const keep = state.tabs.find((tab) => tab.id === id);
  if (!keep) return;
  state.tabs
    .filter((tab) => tab.spaceId === keep.spaceId && tab.id !== id && !tab.pinned)
    .forEach((tab) => closeTab(tab.id));
}

export function closeTabsAfter(id: string): void {
  const tab = state.tabs.find((x) => x.id === id);
  if (!tab) return;
  const list = orderedTabs(tab.spaceId);
  const from = list.findIndex((x) => x.id === id);
  list.slice(from + 1).filter((x) => !x.pinned).forEach((x) => closeTab(x.id));
}

export function reopenClosedTab(): void {
  const last = state.closed.pop();
  if (!last) return;
  openTab(last.url, { pinned: last.pinned, isPrivate: last.isPrivate, spaceId: last.spaceId });
}

export function togglePin(id: string): void {
  const tab = state.tabs.find((x) => x.id === id);
  if (!tab) return;
  const wasPinned = tab.pinned;
  tab.pinned = !wasPinned;
  const others = state.tabs.filter((x) => x.spaceId === tab.spaceId && x.id !== id);
  state.tabs = state.tabs.filter((x) => x.id !== id);

  const anchor = tab.pinned ? others.find((x) => !x.pinned) : undefined;
  let at: number;
  if (anchor) at = state.tabs.indexOf(anchor);
  else if (!tab.pinned) {
    const lastPinned = others.filter((x) => x.pinned).pop();
    at = lastPinned ? state.tabs.indexOf(lastPinned) + 1 : 0;
  } else at = state.tabs.length;

  state.tabs.splice(Math.max(0, Math.min(at, state.tabs.length)), 0, tab);
  bus.emit("tabs", undefined);
  saveSession();
}

export function duplicateTab(id: string): void {
  const tab = state.tabs.find((x) => x.id === id);
  if (!tab) return;
  openTab(tab.url, { spaceId: tab.spaceId, isPrivate: tab.isPrivate });
}

/** Rewrites the order of one space's tabs, keeping other spaces untouched. */
export function reorderSpace(spaceId: string, ids: string[]): void {
  const positions: number[] = [];
  state.tabs.forEach((tab, index) => {
    if (tab.spaceId === spaceId) positions.push(index);
  });
  const byId = new Map(state.tabs.filter((tab) => tab.spaceId === spaceId).map((tab) => [tab.id, tab]));
  ids.slice(0, positions.length).forEach((id, index) => {
    const tab = byId.get(id);
    if (tab) state.tabs[positions[index]] = tab;
  });
  bus.emit("tabs", undefined);
  saveSession();
}

export function moveTabToSpace(id: string, spaceId: string): void {
  const tab = state.tabs.find((x) => x.id === id);
  if (!tab || tab.spaceId === spaceId) return;
  tab.spaceId = spaceId;
  if (state.activeId === id && spaceId !== store.activeSpace) activate(id);
  bus.emit("tabs", undefined);
  saveSession();
}

export function cycleTab(dir: 1 | -1): void {
  const list = orderedTabs();
  if (!list.length) return;
  const index = list.findIndex((tab) => tab.id === state.activeId);
  const next = list[(index + dir + list.length) % list.length];
  activate(next.id);
}

export function activateIndex(position: number): void {
  const list = orderedTabs();
  const tab = position === 9 ? list[list.length - 1] : list[position - 1];
  if (tab) activate(tab.id);
}

/* ----------------------------- navigation ----------------------------- */

/**
 * A native page view can stay blank forever (blocked TLS, a hanging request, a
 * renderer that never paints). After `STALL_MS` without a `finished` event we
 * stop pretending to load and offer quick results instead.
 */
const STALL_MS = 12000;
const stallTimers = new Map<string, number>();

export function clearStall(id: string): void {
  const timer = stallTimers.get(id);
  if (timer) window.clearTimeout(timer);
  stallTimers.delete(id);
}

export function armStall(tab: Tab): void {
  clearStall(tab.id);
  const timer = window.setTimeout(() => {
    stallTimers.delete(tab.id);
    if (!tab.loading || tab.error) return;
    tab.loading = false;
    tab.stalled = true;
    bus.emit("tab", tab.id);
    if (tab.id === state.activeId) bus.emit("active", undefined);
  }, STALL_MS);
  stallTimers.set(tab.id, timer);
}

/** Called by the "Try again" action on a stalled tab. */
export function retryTab(tab: Tab): void {
  tab.stalled = false;
  tab.error = undefined;
  tab.loading = true;
  bus.emit("tab", tab.id);
  armStall(tab);
  if (tab.kind === "web" && tab.created) host.reload(tab.id).catch(() => {});
  else if (tab.id === state.activeId) bus.emit("active", undefined);
}

export function navigate(tab: Tab | undefined, raw: string): void {
  if (!tab) return;
  const url = resolveUrl(raw);
  tab.error = undefined;

  if (isInternal(url)) {
    const page = internalPageOfUrl(url);
    tab.url = url;
    tab.kind = "internal";
    tab.page = page;
    tab.title = pageTitle(page);
    tab.loading = false;
    tab.stalled = false;
    tab.canBack = false;
    tab.canFwd = false;
    clearStall(tab.id);
    bus.emit("tab", tab.id);
    if (tab.id === state.activeId) bus.emit("active", undefined);
    saveSession();
    return;
  }

  const wasInternal = tab.kind === "internal";
  tab.kind = "web";
  tab.url = url;
  // Show the search phrase (not the raw google.com URL) while the page loads.
  tab.title = searchUrlQuery(url) ?? (prettyUrl(url) || url);
  tab.loading = true;
  tab.stalled = false;
  tab.blocked = 0;
  armStall(tab);
  if (!tab.isPrivate) store.addHistory(url, tab.title);

  if (wasInternal) {
    tab.canBack = false;
    tab.canFwd = false;
    bus.emit("tab", tab.id);
    if (tab.id === state.activeId) bus.emit("active", undefined);
  } else if (!tab.created) {
    bus.emit("tab", tab.id);
  } else {
    host.navigate(tab.id, url).catch(() => {
      tab.loading = false;
      bus.emit("tab", tab.id);
    });
  }
  saveSession();
}

export function goBack(): void {
  const tab = activeTab();
  if (!tab || tab.kind !== "web" || !tab.canBack) return;
  host.back(tab.id).catch(() => {});
}

export function goForward(): void {
  const tab = activeTab();
  if (!tab || tab.kind !== "web" || !tab.canFwd) return;
  host.forward(tab.id).catch(() => {});
}

export function reloadTab(tab = activeTab()): void {
  if (!tab) return;
  if (tab.kind === "internal") {
    bus.emit("tab", tab.id);
    return;
  }
  if (tab.loading) {
    host.stop(tab.id).catch(() => {});
    tab.loading = false;
    bus.emit("tab", tab.id);
    return;
  }
  tab.loading = true;
  tab.stalled = false;
  armStall(tab);
  bus.emit("tab", tab.id);
  if (tab.created) host.reload(tab.id).catch(() => {});
}

const ZOOMS = [0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3];
export const ZOOM_STEPS = ZOOMS;

export function zoomStep(dir: 1 | -1 | 0): number {
  const tab = activeTab();
  if (!tab || tab.kind !== "web") return 1;
  if (dir === 0) tab.zoom = 1;
  else {
    const current = ZOOMS.findIndex((z) => Math.abs(z - tab.zoom) < 0.01);
    const base = current < 0 ? ZOOMS.indexOf(1) : current;
    tab.zoom = ZOOMS[Math.min(ZOOMS.length - 1, Math.max(0, base + dir))];
  }
  if (tab.created) host.setZoom(tab.id, tab.zoom).catch(() => {});
  bus.emit("tab", tab.id);
  return tab.zoom;
}

export function updateTab(id: string, patch: Partial<Tab>): void {
  const tab = state.tabs.find((x) => x.id === id);
  if (!tab) return;
  Object.assign(tab, patch);
  bus.emit("tab", id);
}

export function saveSession(): void {
  store.session = state.tabs
    .filter((tab) => !tab.isPrivate)
    .map((tab) => ({ url: tab.url, pinned: tab.pinned, private: false, spaceId: tab.spaceId }));
  store.save();
}

export function applyPageStyles(): void {
  const settings = store.settings;
  for (const tab of state.tabs) {
    if (tab.kind !== "web" || !tab.created) continue;
    void host.applyStyle(tab.id, "force-dark", settings.forceDarkWebsites ? FORCE_DARK_CSS : null).catch(() => {});
    void host.applyStyle(tab.id, "custom", settings.customCss || null).catch(() => {});
  }
}

export const blockedHostLabel = (url: string): string => hostOf(url) || url;

/* ---------------------------- host events ---------------------------- */

export function handleHostEvent(event: TabEvent, onShortcut: (id: string) => void): void {
  if (event.type === "shortcut") {
    onShortcut(event.label);
    return;
  }
  if (event.type === "new-tab" && event.url) {
    openTab(event.url);
    return;
  }
  if (event.type === "download-start" && event.url) {
    store.downloads.unshift({ id: uid(), url: event.url, path: event.path ?? "", time: Date.now(), success: null });
    store.save();
    bus.emit("settings", undefined);
    return;
  }
  if (event.type === "download-done" && event.url) {
    const item = store.downloads.find((d) => d.url === event.url && d.success === null);
    if (item) {
      item.success = !!event.success;
      item.path = event.path ?? item.path;
    }
    store.save();
    bus.emit("settings", undefined);
    return;
  }

  const id = event.label.replace(/^tab-/, "");
  const tab = state.tabs.find((x) => x.id === id);
  if (!tab) return;

  if (event.url && event.url !== "about:blank") tab.url = event.url;
  loadTrace.push({ at: Date.now(), type: event.type, url: event.url ?? "" });
  if (loadTrace.length > 12) loadTrace.shift();
  switch (event.type) {
    case "navigate":
      if (event.canGoBack !== undefined) tab.canBack = event.canGoBack;
      if (event.canGoForward !== undefined) tab.canFwd = event.canGoForward;
      tab.loading = true;
      tab.stalled = false;
      armStall(tab);
      if (!tab.isPrivate && event.url && event.url.startsWith("http")) store.addHistory(event.url, tab.title);
      break;
    case "title":
      if (event.title) tab.title = event.title;
      break;
    case "loading":
      tab.loading = true;
      tab.stalled = false;
      break;
    case "finished":
      tab.loading = false;
      tab.stalled = false;
      clearStall(tab.id);
      break;
    case "blocked":
      tab.blocked += 1;
      break;
  }
  bus.emit("tab", tab.id);
  saveSession();
}
