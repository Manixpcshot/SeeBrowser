// The address bar: URL/search detection, Google suggestions, open-tab
// switching, bookmark & history matches, the engine chip and the site popover.
import { bus } from "../lib/bus";
import { $, ensureVisible, favicon, icon } from "../lib/dom";
import { host } from "../lib/host";
import { t, i18n } from "../lib/i18n";
import { googleGlyph, remoteSuggestions } from "../lib/search";
import { ENGINE_ORDER, SEARCH_ENGINES, store } from "../lib/store";
import { activate, activeTab, navigate, openTab, state, zoomStep } from "../lib/state";
import { copyText, escapeHtml, hostOf, isInternal, isSecure, looksLikeUrl, prettyUrl, resultsUrl } from "../lib/util";
import { openMenu } from "./menus";
import { Popover } from "./popover";
import { toast } from "./toast";

type SuggestionKind = "search" | "quick" | "url" | "suggest" | "tab" | "bookmark" | "history";

interface Suggestion {
  kind: SuggestionKind;
  label: string;
  sub: string;
  value: string;
  tabId?: string;
}

const MAX_ITEMS = 9;

let input: HTMLInputElement;
let root: HTMLElement;
let siteButton: HTMLButtonElement;
let engineButton: HTMLButtonElement;
let zoomButton: HTMLButtonElement;
let starButton: HTMLButtonElement;

const suggestPopover = new Popover("omni-suggest");
let items: Suggestion[] = [];
/** The query text `items` was built for — guards Enter against stale rows. */
let itemsQuery = "";
let selected = -1;
let requestId = 0;
let editing = false;
let freshFocus = false;

/* ------------------------------ markup ------------------------------ */

export function mountOmnibox(container: HTMLElement): void {
  container.innerHTML = `
    <div class="omnibox" id="omnibox">
      <button class="omni-site" id="omni-site" title="${t("siteInfo")}">${icon("search", "sm")}</button>
      <input id="omni-input" class="omni-input" type="text" spellcheck="false" autocomplete="off"
        placeholder="${t("omniboxPlaceholder")}" aria-label="${t("omniboxPlaceholder")}" />
      <button class="omni-engine" id="omni-engine" title="${t("defaultEngine")}"></button>
      <button class="omni-zoom" id="omni-zoom" hidden title="${t("zoomReset")}">100%</button>
      <button class="omni-star" id="omni-star" title="${t("addBookmark")}">${icon("star", "sm")}</button>
      <div class="omni-progress"></div>
    </div>`;

  root = $("#omnibox", container) as HTMLElement;
  input = $("#omni-input", container) as HTMLInputElement;
  siteButton = $("#omni-site", container) as HTMLButtonElement;
  engineButton = $("#omni-engine", container) as HTMLButtonElement;
  zoomButton = $("#omni-zoom", container) as HTMLButtonElement;
  starButton = $("#omni-star", container) as HTMLButtonElement;

  input.addEventListener("focus", () => {
    editing = true;
    freshFocus = true;
    input.value = activeTab()?.url ?? "";
    input.select();
    void refreshSuggestions();
  });
  input.addEventListener("mouseup", (event) => {
    if (freshFocus) {
      event.preventDefault();
      input.select();
      freshFocus = false;
    }
  });
  input.addEventListener("input", () => {
    freshFocus = false;
    selected = -1;
    void refreshSuggestions();
  });
  input.addEventListener("blur", () => {
    editing = false;
    window.setTimeout(() => {
      if (!editing) suggestPopover.close();
      syncFromTab();
    }, 130);
  });
  input.addEventListener("keydown", onKeyDown);

  engineButton.addEventListener("click", openEngineMenu);
  siteButton.addEventListener("click", openSiteInfo);
  starButton.addEventListener("click", () => void toggleBookmark());
  zoomButton.addEventListener("click", () => {
    zoomStep(0);
    syncFromTab();
  });

  bus.on("tab", () => syncFromTab());
  bus.on("active", () => {
    selected = -1;
    editing = false;
    syncFromTab();
  });
  bus.on("settings", () => {
    syncFromTab();
    void refreshSuggestions();
  });

  syncFromTab();
}

export function focusOmnibox(): void {
  input.focus();
  input.select();
  void refreshSuggestions();
}

export function isEditingOmnibox(): boolean {
  return editing;
}

/** Re-label the placeholder when the language changes. */
export function relabelOmnibox(): void {
  if (!input) return;
  input.placeholder = t("omniboxPlaceholder");
  syncFromTab();
}

function syncFromTab(): void {
  const tab = activeTab();
  if (!root) return;
  if (!tab) {
    root.style.visibility = "hidden";
    return;
  }
  root.style.visibility = "visible";
  if (!editing) input.value = tab.url.startsWith("see://") ? "" : prettyUrl(tab.url);
  root.classList.toggle("is-loading", tab.loading);

  const internal = tab.kind === "internal";
  const secure = !internal && isSecure(tab.url);
  siteButton.innerHTML = internal ? icon("eye", "sm") : secure ? icon("lock", "sm ok") : icon("globe", "sm warn");
  siteButton.title = internal ? t("internalPageInfo") : secure ? t("secureConn") : t("notSecureConn");

  const engine = SEARCH_ENGINES[store.settings.searchEngine];
  engineButton.innerHTML = `${googleGlyph()}<span>${escapeHtml(engine.name)}</span>`;

  const showZoom = tab.kind === "web" && Math.abs(tab.zoom - 1) > 0.001;
  zoomButton.hidden = !showZoom;
  if (showZoom) zoomButton.textContent = `${Math.round(tab.zoom * 100)}%`;

  const bookmarked = tab.kind === "web" && store.isBookmarked(tab.url);
  starButton.innerHTML = icon(bookmarked ? "star-fill" : "star", "sm");
  starButton.classList.toggle("is-on", bookmarked);
  starButton.title = bookmarked ? t("removeBookmark") : t("addBookmark");
}

/* ---------------------------- suggestions ---------------------------- */

function highlight(label: string, query: string): string {
  const safe = escapeHtml(label);
  const needle = escapeHtml(query.trim());
  if (!needle) return safe;
  const index = safe.toLowerCase().indexOf(needle.toLowerCase());
  if (index < 0) return safe;
  return `${safe.slice(0, index)}<b>${safe.slice(index, index + needle.length)}</b>${safe.slice(index + needle.length)}`;
}

function localSuggestions(query: string): Suggestion[] {
  const out: Suggestion[] = [];
  const needle = query.toLowerCase();

  if (needle) {
    const otherTab = state.tabs.find(
      (tab) =>
        tab.id !== state.activeId &&
        tab.kind === "web" &&
        `${tab.title} ${tab.url}`.toLowerCase().includes(needle),
    );
    if (otherTab) {
      out.push({ kind: "tab", label: otherTab.title, sub: t("switchToTab"), value: otherTab.url, tabId: otherTab.id });
    }

    for (const bookmark of store.bookmarks) {
      if (out.length >= 4) break;
      if (`${bookmark.title} ${bookmark.url}`.toLowerCase().includes(needle)) {
        out.push({ kind: "bookmark", label: bookmark.title, sub: bookmark.url, value: bookmark.url });
      }
    }
  }

  const history = needle ? store.history.filter((e) => `${e.title} ${e.url}`.toLowerCase().includes(needle)) : store.history;
  for (const entry of history) {
    if (out.length >= MAX_ITEMS - 2) break;
    if (out.some((item) => item.value === entry.url)) continue;
    out.push({ kind: "history", label: entry.title, sub: entry.url, value: entry.url });
  }
  return out;
}

async function refreshSuggestions(): Promise<void> {
  if (!editing) return;
  const query = input.value.trim();
  const current = ++requestId;
  const engine = SEARCH_ENGINES[store.settings.searchEngine];
  const asUrl = looksLikeUrl(query);

  const head: Suggestion[] = query
    ? asUrl
      ? [{ kind: "url", label: query, sub: t("openInNewTabHint"), value: query }]
      : [
          { kind: "search", label: query, sub: t("searchIn", { engine: engine.name }), value: query },
          // Always one keystroke away when the web engine cannot render.
          { kind: "quick", label: t("quickResults"), sub: `${t("quickResultsHint")} · ${query}`, value: query },
        ]
    : [];

  items = [...head, ...localSuggestions(query)].slice(0, MAX_ITEMS);
  itemsQuery = query;
  selected = -1;
  render();

  if (!query || asUrl || !store.settings.suggestions) return;

  const remote = await remoteSuggestions(query, i18n.lang);
  if (current !== requestId || !editing) return;
  if (!remote.length) return;

  const base: Suggestion[] = [
    { kind: "search", label: query, sub: t("searchIn", { engine: engine.name }), value: query },
    { kind: "quick", label: t("quickResults"), sub: t("quickResultsHint"), value: query },
    ...remote
      .filter((text) => text.toLowerCase() !== query.toLowerCase())
      .slice(0, MAX_ITEMS - 2)
      .map<Suggestion>((text) => ({
        kind: "suggest",
        label: text,
        sub: t("searchIn", { engine: engine.name }),
        value: text,
      })),
  ];
  const locals = localSuggestions(query).filter((local) => !base.some((entry) => entry.value === local.value));
  items = [...base, ...locals].slice(0, MAX_ITEMS);
  itemsQuery = query;
  render();
}

/** What a bare "Enter" on the typed text should do, with no suggestion rows. */
function directSuggestion(raw: string): Suggestion {
  const engine = SEARCH_ENGINES[store.settings.searchEngine];
  return looksLikeUrl(raw) || isInternal(raw)
    ? { kind: "url", label: raw, sub: t("openInNewTabHint"), value: raw }
    : { kind: "search", label: raw, sub: t("searchIn", { engine: engine.name }), value: raw };
}

function iconFor(kind: SuggestionKind): string {
  switch (kind) {
    case "quick":
      return icon("sparkles", "sm");
    case "search":
    case "suggest":
      return googleGlyph();
    case "url":
      return icon("globe", "sm");
    case "tab":
      return icon("eye", "sm");
    case "bookmark":
      return icon("bookmark", "sm");
    default:
      return icon("history", "sm");
  }
}

function render(): void {
  if (!editing || !input.value.trim()) {
    suggestPopover.close();
    return;
  }
  const engine = SEARCH_ENGINES[store.settings.searchEngine];
  const markup = `
    <div class="pop-head">${googleGlyph()}<span>${escapeHtml(engine.name)}</span></div>
    ${items
      .map(
        (item, index) => `
      <button class="pop-item${index === selected ? " is-active" : ""}" data-index="${index}">
        <span class="pop-ic">${iconFor(item.kind)}</span>
        <span class="pop-main">
          <span class="pop-label">${highlight(item.label, input.value)}</span>
          <span class="pop-sub">${escapeHtml(
            item.kind === "search" || item.kind === "suggest" || item.kind === "quick" ? item.sub : prettyUrl(item.value),
          )}</span>
        </span>
        ${index === 0 ? '<kbd class="pop-hint">↵</kbd>' : ""}
      </button>`,
      )
      .join("")}
    <div class="pop-foot">
      <span>${escapeHtml(t("openInNewTabHint"))}</span><kbd>Alt</kbd><kbd>↵</kbd>
      <span class="pop-foot-sep">·</span>
      <span>${escapeHtml(t("quickResults"))}</span><kbd>↓</kbd><kbd>↵</kbd>
      <span class="spacer"></span>
      <span>${escapeHtml(engine.name)}</span>
    </div>`;

  suggestPopover.openWith(markup, root, { matchWidth: true, gap: 7, maxHeight: 420 }, () => {
    selected = -1;
  });
  suggestPopover.el.querySelectorAll<HTMLElement>(".pop-item").forEach((el) => {
    el.addEventListener("mousedown", (event) => {
      event.preventDefault();
      pick(items[Number(el.dataset.index)]);
    });
  });
}

function pick(item: Suggestion | undefined, newTab = false): void {
  if (!item) return;
  suggestPopover.close();
  editing = false;
  input.blur();

  if (item.kind === "tab" && item.tabId) {
    activate(item.tabId);
    return;
  }

  if (item.kind === "quick") {
    const url = resultsUrl(item.value);
    if (newTab) openTab(url);
    else {
      const current = activeTab();
      if (current) navigate(current, url);
      else openTab(url);
    }
    return;
  }

  const value =
    item.kind === "url" && looksLikeUrl(item.value) && !/^[a-z][a-z0-9+.-]*:/i.test(item.value)
      ? `https://${item.value}`
      : item.value;

  if (newTab) {
    openTab(value);
    return;
  }
  const tab = activeTab();
  if (tab) navigate(tab, value);
  else openTab(value);
}

function onKeyDown(event: KeyboardEvent): void {
  if (event.key === "Enter") {
    event.preventDefault();
    const raw = input.value.trim();
    if (!raw) return;
    // If the rows on screen belong to an older query (typing faster than the
    // suggestion round-trip, or the field lost focus), go straight to the
    // typed text instead of opening whatever row used to be first.
    const stale = itemsQuery !== raw;
    const chosen = !stale && selected >= 0 && items[selected]
      ? items[selected]
      : !stale && items[0]
        ? items[0]
        : directSuggestion(raw);
    pick(chosen, event.altKey || event.ctrlKey || event.metaKey);
    return;
  }
  if (event.key === "ArrowDown") {
    event.preventDefault();
    selected = Math.min(items.length - 1, selected + 1);
    render();
    ensureVisible(suggestPopover.el.querySelector(".pop-item.is-active"));
    return;
  }
  if (event.key === "ArrowUp") {
    event.preventDefault();
    selected = Math.max(-1, selected - 1);
    render();
    return;
  }
  if (event.key === "Escape") {
    event.preventDefault();
    suggestPopover.close();
    input.value = activeTab()?.url ?? "";
    input.blur();
    return;
  }
  if (event.key === "Tab" && selected >= 0 && items[selected]) {
    event.preventDefault();
    input.value = items[selected].label;
    void refreshSuggestions();
  }
}

/* ---------------------------- popovers ---------------------------- */

function openEngineMenu(): void {
  openMenu(
    engineButton,
    ENGINE_ORDER.map((id) => ({
      label: SEARCH_ENGINES[id].name,
      checked: store.settings.searchEngine === id,
      action: () => {
        store.settings.searchEngine = id;
        store.save(true);
        bus.emit("settings", undefined);
        toast(t("searchIn", { engine: SEARCH_ENGINES[id].name }), "search");
        focusOmnibox();
      },
    })),
    { align: "end" },
  );
}

function openSiteInfo(): void {
  const tab = activeTab();
  if (!tab) return;
  const internal = tab.kind === "internal";
  const secure = !internal && isSecure(tab.url);
  const label = internal ? t("appName") : hostOf(tab.url);
  const popover = new Popover("site-info");

  popover.openWith(
    `
    <div class="si-head">
      ${favicon(tab.url, label, "lg")}
      <span class="si-title">
        <span class="si-host">${escapeHtml(label)}</span>
        <span class="si-sub">${escapeHtml(internal ? t("internalPageInfo") : prettyUrl(tab.url))}</span>
      </span>
    </div>
    ${
      internal
        ? ""
        : `<div class="si-line">${icon(secure ? "lock" : "globe", secure ? "ok" : "warn")}<span>${
            secure ? t("secureConn") : t("notSecureConn")
          }</span></div>`
    }
    ${
      !internal && store.settings.adBlock
        ? `<div class="si-line">${icon("shield")}<span>${escapeHtml(t("blockedCount", { n: tab.blocked }))}</span></div>`
        : ""
    }
    ${
      Math.abs(tab.zoom - 1) > 0.001
        ? `<div class="si-line">${icon("zoom-in")}<span>${Math.round(tab.zoom * 100)}%</span></div>`
        : ""
    }
    <div class="si-actions">
      <button class="btn sm" data-act="copy">${escapeHtml(t("copyUrl"))}</button>
      ${internal ? "" : `<button class="btn sm" data-act="external">${escapeHtml(t("openExternal"))}</button>`}
    </div>`,
    siteButton,
    { align: "start" },
  );

  popover.el.querySelector('[data-act="copy"]')?.addEventListener("click", async () => {
    await copyText(tab.url);
    toast(t("copiedUrl"), "copy");
    popover.close();
  });
  popover.el.querySelector('[data-act="external"]')?.addEventListener("click", () => {
    void host.openExternal(tab.url).catch(() => {});
    popover.close();
  });
}

async function toggleBookmark(): Promise<void> {
  const tab = activeTab();
  if (!tab || tab.kind !== "web") return;
  const added = store.toggleBookmark(tab.url, tab.title);
  toast(added ? t("bookmarkAdded") : t("bookmarkRemoved"), added ? "star-fill" : "star");
  syncFromTab();
  bus.emit("settings", undefined);
}
