// ⌘K / Ctrl+K command palette: actions, open tabs, history, bookmarks and a
// web search fallback — the fastest way to get anywhere in SeeBrowser.
import { bus } from "../lib/bus";
import { ensureVisible, icon } from "../lib/dom";
import { i18n, t } from "../lib/i18n";
import { googleGlyph } from "../lib/search";
import { SEARCH_ENGINES, store } from "../lib/store";
import {
  activate,
  activeTab,
  closeOtherTabs,
  navigate,
  openTab,
  orderedTabs,
  reopenClosedTab,
  zoomStep,
} from "../lib/state";
import { escapeHtml, modKey, prettyUrl, relativeTime } from "../lib/util";
import { popLayer, pushLayer } from "./layers";
import { focusOmnibox } from "./omnibox";
import { toast } from "./toast";

interface PaletteItem {
  group: string;
  label: string;
  sub?: string;
  icon?: string;
  glyph?: "google";
  hint?: string;
  run: () => void;
}

let layer: HTMLElement | null = null;
let input: HTMLInputElement;
let listEl: HTMLElement;
let items: PaletteItem[] = [];
let selected = 0;

/* ------------------------------- sources ------------------------------- */

function actionItems(): PaletteItem[] {
  const group = t("paletteActions");
  const entries: PaletteItem[] = [
    { group, label: t("newTab"), icon: "plus", hint: modKey("T"), run: () => openTab() },
    {
      group,
      label: t("newPrivateTab"),
      icon: "incognito",
      hint: modKey("Shift+P"),
      run: () => openTab("see://newtab", { isPrivate: true }),
    },
    { group, label: t("focusAddress"), icon: "search", hint: modKey("L"), run: focusOmnibox },
    {
      group,
      label: t("toggleTheme"),
      icon: "sun",
      run: () => document.dispatchEvent(new CustomEvent("see:toggle-theme")),
    },
    { group, label: t("settings"), icon: "settings", run: () => openTab("see://settings") },
    { group, label: t("history"), icon: "history", hint: modKey("H"), run: () => openTab("see://history") },
    { group, label: t("bookmarks"), icon: "bookmark", run: () => openTab("see://bookmarks") },
    { group, label: t("downloads"), icon: "download", hint: modKey("J"), run: () => openTab("see://downloads") },
    { group, label: t("shortcuts"), icon: "keyboard", run: () => openTab("see://shortcuts") },
    { group, label: t("reopenClosed"), icon: "restore", hint: modKey("Shift+T"), run: reopenClosedTab },
    {
      group,
      label: t("find"),
      icon: "search",
      hint: modKey("F"),
      run: () => document.dispatchEvent(new CustomEvent("see:find")),
    },
    { group, label: t("zoomIn"), icon: "zoom-in", run: () => zoomStep(1) },
    { group, label: t("zoomOut"), icon: "zoom-out", run: () => zoomStep(-1) },
    {
      group,
      label: t("closeOtherTabs"),
      icon: "x",
      run: () => {
        const tab = activeTab();
        if (tab) closeOtherTabs(tab.id);
      },
    },
    { group, label: t("about"), icon: "eye", run: () => openTab("see://about") },
  ];

  for (const space of store.spaces) {
    entries.push({
      group: t("spaces"),
      label: space.name,
      sub: t("spaces"),
      icon: "layers",
      run: () => {
        store.activeSpace = space.id;
        store.save();
        const first = orderedTabs(space.id)[0];
        if (first) activate(first.id);
        else openTab("see://newtab", { spaceId: space.id });
        bus.emit("spaces", undefined);
      },
    });
  }

  for (const id of Object.keys(SEARCH_ENGINES) as (keyof typeof SEARCH_ENGINES)[]) {
    entries.push({
      group,
      label: t("searchWith", { engine: SEARCH_ENGINES[id].name }),
      sub: t("defaultEngine"),
      ...(id === "google" ? { glyph: "google" as const } : { icon: "search" }),
      run: () => {
        store.settings.searchEngine = id;
        store.save(true);
        bus.emit("settings", undefined);
        toast(t("searchIn", { engine: SEARCH_ENGINES[id].name }), "search");
      },
    });
  }

  return entries;
}

function tabItems(): PaletteItem[] {
  const current = activeTab();
  return orderedTabs()
    .filter((tab) => tab.id !== current?.id)
    .map((tab) => ({
      group: t("paletteTabs"),
      label: tab.title || tab.url,
      sub: prettyUrl(tab.url),
      icon: tab.kind === "internal" ? "eye" : "globe",
      run: () => activate(tab.id),
    }));
}

function historyItems(query: string): PaletteItem[] {
  const needle = query.toLowerCase();
  return store.history
    .filter((entry) => !needle || `${entry.title} ${entry.url}`.toLowerCase().includes(needle))
    .slice(0, 5)
    .map((entry) => ({
      group: t("paletteHistory"),
      label: entry.title,
      sub: `${prettyUrl(entry.url)} · ${relativeTime(entry.time, i18n.lang)}`,
      icon: "history",
      run: () => openTab(entry.url),
    }));
}

function bookmarkItems(query: string): PaletteItem[] {
  const needle = query.toLowerCase();
  return store.bookmarks
    .filter((bookmark) => !needle || `${bookmark.title} ${bookmark.url}`.toLowerCase().includes(needle))
    .slice(0, 4)
    .map((bookmark) => ({
      group: t("paletteBookmarks"),
      label: bookmark.title,
      sub: prettyUrl(bookmark.url),
      icon: "bookmark",
      run: () => openTab(bookmark.url),
    }));
}

/* ------------------------------- matching ------------------------------- */

function score(text: string, query: string): number {
  const haystack = text.toLowerCase();
  const needle = query.toLowerCase();
  if (!needle) return 1;
  if (haystack.startsWith(needle)) return 100;
  if (haystack.includes(needle)) return 60;
  let index = 0;
  for (const char of haystack) {
    if (char === needle[index]) index += 1;
    if (index === needle.length) return 25;
  }
  return 0;
}

function build(query: string): PaletteItem[] {
  const trimmed = query.trim();
  const engine = SEARCH_ENGINES[store.settings.searchEngine];
  const head: PaletteItem[] = [];

  if (trimmed) {
    head.push({
      group: t("paletteSearchWeb"),
      label: trimmed,
      sub: t("searchIn", { engine: engine.name }),
      glyph: "google",
      run: () => {
        const tab = activeTab();
        if (tab) navigate(tab, trimmed);
        else openTab(trimmed);
      },
    });
  }

  const pool = [...actionItems(), ...tabItems(), ...bookmarkItems(trimmed), ...historyItems(trimmed)];
  const ranked = trimmed
    ? pool
        .map((item) => ({ item, value: Math.max(score(item.label, trimmed), score(item.sub ?? "", trimmed) * 0.6) }))
        .filter((entry) => entry.value > 0)
        .sort((a, b) => b.value - a.value)
        .map((entry) => entry.item)
    : pool;

  const grouped = new Map<string, PaletteItem[]>();
  for (const item of ranked) {
    const bucket = grouped.get(item.group) ?? [];
    if (bucket.length < 6) bucket.push(item);
    grouped.set(item.group, bucket);
  }
  const out = [...head];
  for (const [, bucket] of grouped) out.push(...bucket);
  return out.slice(0, 40);
}

/* ------------------------------- render ------------------------------- */

function render(): void {
  items = build(input.value);
  selected = Math.min(Math.max(selected, 0), Math.max(0, items.length - 1));

  if (!items.length) {
    listEl.innerHTML = `<div class="empty">${icon("search")}<span>${escapeHtml(t("paletteEmpty"))}</span></div>`;
    return;
  }

  let lastGroup = "";
  let index = -1;
  listEl.innerHTML = items
    .map((item) => {
      index += 1;
      const header = item.group !== lastGroup ? `<div class="palette-group">${escapeHtml(item.group)}</div>` : "";
      lastGroup = item.group;
      const leading = item.glyph === "google" ? googleGlyph() : icon(item.icon ?? "search");
      return `${header}
        <button class="pop-item${index === selected ? " is-active" : ""}" data-index="${index}">
          <span class="pop-ic">${leading}</span>
          <span class="pop-main">
            <span class="pop-label">${escapeHtml(item.label)}</span>
            ${item.sub ? `<span class="pop-sub">${escapeHtml(item.sub)}</span>` : ""}
          </span>
          ${item.hint ? `<kbd class="pop-hint">${escapeHtml(item.hint)}</kbd>` : ""}
        </button>`;
    })
    .join("");

  listEl.querySelectorAll<HTMLElement>(".pop-item").forEach((el) =>
    el.addEventListener("mousedown", (event) => {
      event.preventDefault();
      const item = items[Number(el.dataset.index)];
      closePalette();
      item?.run();
    }),
  );
  ensureVisible(listEl.querySelector(".pop-item.is-active"));
}

/* -------------------------------- open -------------------------------- */

export function openPalette(): void {
  if (layer) return;
  const root = document.createElement("div");
  root.className = "layer";
  root.innerHTML = `
    <div class="palette" role="dialog" aria-modal="true">
      <div class="palette-input-row">
        ${icon("sparkles")}
        <input class="palette-input" placeholder="${escapeHtml(t("palettePlaceholder"))}" autocomplete="off" />
        <span class="chip">${escapeHtml(modKey("K"))}</span>
      </div>
      <div class="palette-list"></div>
      <div class="palette-foot">
        <kbd>↑</kbd><kbd>↓</kbd><span>${escapeHtml(t("paletteHintMove"))}</span>
        <kbd>↵</kbd><span>${escapeHtml(t("paletteHintOpen"))}</span>
        <kbd>esc</kbd><span>${escapeHtml(t("paletteHintClose"))}</span>
        <span class="spacer"></span>
        <span class="palette-supplier">${googleGlyph()}<span>Google</span></span>
      </div>
    </div>`;

  document.getElementById("overlays")?.appendChild(root);
  layer = root;
  pushLayer();
  requestAnimationFrame(() => root.classList.add("is-open"));

  input = root.querySelector(".palette-input") as HTMLInputElement;
  listEl = root.querySelector(".palette-list") as HTMLElement;
  selected = 0;
  render();
  window.setTimeout(() => input.focus(), 40);

  input.addEventListener("input", () => {
    selected = 0;
    render();
  });
  input.addEventListener("keydown", (event) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      selected = Math.min(items.length - 1, selected + 1);
      render();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      selected = Math.max(0, selected - 1);
      render();
    } else if (event.key === "Enter") {
      event.preventDefault();
      const item = items[selected];
      closePalette();
      item?.run();
    } else if (event.key === "Escape") {
      event.preventDefault();
      closePalette();
    }
  });
  root.addEventListener("mousedown", (event) => {
    if (event.target === root) closePalette();
  });
}

export function closePalette(): void {
  if (!layer) return;
  const root = layer;
  layer = null;
  root.classList.remove("is-open");
  popLayer();
  window.setTimeout(() => root.remove(), 170);
}

export const paletteOpen = (): boolean => !!layer;
