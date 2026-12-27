// The sidebar: spaces, the vertical tab strip and the quick-access footer.
import { bus } from "../lib/bus";
import { $, favicon, icon } from "../lib/dom";
import { t } from "../lib/i18n";
import { SPACE_COLORS, store } from "../lib/store";
import {
  activate,
  activeTab,
  closeOtherTabs,
  closeTab,
  closeTabsAfter,
  duplicateTab,
  openTab,
  orderedTabs,
  reorderSpace,
  togglePin,
} from "../lib/state";
import { copyText, escapeHtml, hostOf, modKey } from "../lib/util";
import type { Space, Tab } from "../lib/types";
import { openMenu } from "./menus";
import { openModal } from "./modal";
import { toast } from "./toast";

const SPACE_EMOJIS = ["🌿", "🧭", "💼", "📚", "🎧", "🎨", "⚡", "🌙", "🚀", "🧪", "🏡", "🍀"];

let tabListEl: HTMLElement;
let spacesEl: HTMLElement;
let footEl: HTMLElement;
let dragId = "";
let scrollTop = 0;

export function mountSidebar(container: HTMLElement): void {
  container.innerHTML = `
    <div class="sidebar-inner">
      <div class="side-top" data-tauri-drag-region>
        <button class="brand" id="side-brand" title="${t("about")}">
          <span class="brand-mark">${icon("eye")}</span>
          <span class="brand-name">SeeBrowser</span>
        </button>
        <span class="spacer"></span>
        <button class="icon-btn" id="side-collapse" title="${t("sidebarToggle")}">${icon("panel", "sm flip")}</button>
      </div>
      <div class="spaces" id="side-spaces"></div>
      <button class="new-tab-btn" id="side-newtab">
        ${icon("plus", "sm")}<span>${escapeHtml(t("newTab"))}</span><kbd>${modKey("T")}</kbd>
      </button>
      <div class="tab-list" id="side-tabs" role="tablist" aria-label="${escapeHtml(t("tabList"))}"></div>
      <div class="side-foot" id="side-foot"></div>
    </div>`;

  spacesEl = $("#side-spaces", container) as HTMLElement;
  tabListEl = $("#side-tabs", container) as HTMLElement;
  footEl = $("#side-foot", container) as HTMLElement;

  $("#side-brand")?.addEventListener("click", () => openTab("see://about"));
  $("#side-newtab")?.addEventListener("click", () => openTab());
  $("#side-collapse")?.addEventListener("click", () => document.dispatchEvent(new CustomEvent("see:toggle-sidebar")));

  wireTabsDragAndDrop();
  bus.on("tabs", renderTabs);
  bus.on("active", renderTabs);
  bus.on("tab", (id) => updateTabRow(id));
  bus.on("spaces", () => {
    renderSpaces();
    renderTabs();
  });
  bus.on("settings", renderFoot);

  renderSpaces();
  renderTabs();
  renderFoot();
}

/* ------------------------------- spaces ------------------------------- */

function renderSpaces(): void {
  const active = store.activeSpace;
  spacesEl.innerHTML =
    store.spaces
      .map(
        (space) => `
      <button class="space-pill${space.id === active ? " is-active" : ""}" data-space="${space.id}" title="${escapeHtml(space.name)}">
        <span class="space-emoji">${escapeHtml(space.emoji || "•")}</span>
        <span>${escapeHtml(space.name)}</span>
      </button>`,
      )
      .join("") +
    `<button class="space-add" id="space-add" title="${escapeHtml(t("newSpace"))}">${icon("plus", "xs")}</button>`;

  spacesEl.querySelectorAll<HTMLElement>("[data-space]").forEach((button) => {
    button.addEventListener("click", () => switchSpace(button.dataset.space ?? ""));
    button.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      openSpaceMenu(button, store.space(button.dataset.space ?? ""));
    });
  });
  $("#space-add", spacesEl)?.addEventListener("click", () => void createSpace());
}

function switchSpace(id: string): void {
  if (!id || id === store.activeSpace) return;
  store.activeSpace = id;
  store.save();
  const first = orderedTabs(id)[0];
  if (first) activate(first.id);
  else openTab("see://newtab", { spaceId: id });
  bus.emit("spaces", undefined);
}

function openSpaceMenu(anchor: HTMLElement, space: Space): void {
  openMenu(anchor, [
    {
      label: t("renameSpace"),
      icon: "palette",
      action: () => void editSpace(space),
    },
    {
      label: t("deleteSpace"),
      icon: "trash",
      danger: store.spaces.length > 1,
      disabled: store.spaces.length <= 1,
      action: () => {
        store.removeSpace(space.id);
        const next = orderedTabs()[0];
        if (next) activate(next.id);
        bus.emit("spaces", undefined);
        toast(t("deleteSpace"), "trash");
      },
    },
  ]);
}

async function createSpace(): Promise<void> {
  const result = await openModal({
    title: t("newSpace"),
    icon: "layers",
    fields: [{ key: "name", label: t("spaceName"), value: "" }],
    emojis: SPACE_EMOJIS,
    colors: SPACE_COLORS,
    confirmLabel: t("add"),
  });
  if (!result) return;
  const created = store.addSpace({
    name: result.values.name || t("spaceDefaultName"),
    emoji: result.emoji ?? SPACE_EMOJIS[0],
    color: result.color ?? SPACE_COLORS[0],
  });
  bus.emit("spaces", undefined);
  switchSpace(created.id);
}

async function editSpace(space: Space): Promise<void> {
  const result = await openModal({
    title: t("renameSpace"),
    icon: "palette",
    fields: [{ key: "name", label: t("spaceName"), value: space.name }],
    emojis: SPACE_EMOJIS,
    colors: SPACE_COLORS,
    confirmLabel: t("save"),
  });
  if (!result) return;
  store.updateSpace(space.id, {
    name: result.values.name || space.name,
    emoji: result.emoji ?? space.emoji,
    color: result.color ?? space.color,
  });
  bus.emit("spaces", undefined);
}

/* -------------------------------- tabs -------------------------------- */

function tabRowMarkup(tab: Tab, isActive: boolean): string {
  const title = tab.title || t("untitled");
  return `
    <div class="tab${isActive ? " is-active" : ""}${tab.pinned ? " is-pinned" : ""}${tab.loading ? " tab-loading" : ""}${
      tab.isPrivate ? " is-private" : ""
    }" data-tab="${tab.id}" draggable="true" role="tab" aria-selected="${isActive}" title="${escapeHtml(
      `${title}\n${tab.url}`,
    )}">
      ${tab.isPrivate ? icon("incognito", "sm tree-icon") : favicon(tab.url, title)}
      ${tab.loading ? '<span class="tab-spinner"></span>' : ""}
      <span class="tab-title">${escapeHtml(title)}</span>
      ${tab.pinned ? icon("pin", "xs tab-pin") : `<button class="tab-close" data-close="${tab.id}" title="${escapeHtml(t("closeTab"))}">${icon("x", "xs")}</button>`}
    </div>`;
}

function renderTabs(): void {
  if (!tabListEl) return;
  scrollTop = tabListEl.scrollTop;
  const active = activeTab();
  const list = orderedTabs();
  tabListEl.innerHTML = list.length
    ? list.map((tab) => tabRowMarkup(tab, tab.id === active?.id)).join("")
    : `<div class="side-empty">${escapeHtml(t("noOpenTabs"))}</div>`;
  tabListEl.scrollTop = scrollTop;

  tabListEl.querySelectorAll<HTMLElement>("[data-tab]").forEach((row) => {
    const id = row.dataset.tab ?? "";
    row.addEventListener("click", (event) => {
      const close = (event.target as HTMLElement).closest("[data-close]");
      if (close) {
        event.stopPropagation();
        closeTab(id);
        return;
      }
      activate(id);
    });
    row.addEventListener("auxclick", (event) => {
      if (event.button === 1) closeTab(id);
    });
    row.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      openTabMenu(row, id);
    });
  });
}

function updateTabRow(id: string): void {
  const tab = orderedTabs().find((item) => item.id === id);
  if (!tab) return;
  const row = tabListEl.querySelector<HTMLElement>(`[data-tab="${id}"]`);
  if (!row) {
    renderTabs();
    return;
  }
  // Re-render just this row (cheap and avoids flicker while typing in a page).
  const template = document.createElement("template");
  template.innerHTML = tabRowMarkup(tab, tab.id === activeTab()?.id).trim();
  const next = template.content.firstElementChild as HTMLElement;
  row.replaceWith(next);
  activateRowListeners(next, id);
  const titleEl = next.querySelector(".tab-title");
  if (titleEl) titleEl.textContent = tab.title || t("untitled");
}

function activateRowListeners(row: HTMLElement, id: string): void {
  row.addEventListener("click", (event) => {
    const close = (event.target as HTMLElement).closest("[data-close]");
    if (close) {
      event.stopPropagation();
      closeTab(id);
      return;
    }
    activate(id);
  });
  row.addEventListener("contextmenu", (event) => {
    event.preventDefault();
    openTabMenu(row, id);
  });
}

function openTabMenu(anchor: HTMLElement, id: string): void {
  const tab = orderedTabs().find((item) => item.id === id);
  if (!tab) return;
  const otherSpaces = store.spaces.filter((space) => space.id !== tab.spaceId);
  openMenu(anchor, [
    { label: t("newTab"), icon: "plus", shortcut: modKey("T"), action: () => openTab() },
    { separator: true },
    {
      label: tab.pinned ? t("unpinTab") : t("pinTab"),
      icon: "pin",
      action: () => togglePin(id),
    },
    { label: t("duplicateTab"), icon: "copy", action: () => duplicateTab(id) },
    {
      label: t("copyUrl"),
      icon: "copy",
      action: async () => {
        await copyText(tab.url);
        toast(t("copiedUrl"), "copy");
      },
    },
    { separator: true },
    ...otherSpaces.map((space) => ({
      label: `${t("moveToSpace")} · ${space.name}`,
      icon: "layers",
      action: () => {
        tab.spaceId = space.id;
        bus.emit("tabs", undefined);
        toast(`${t("moveToSpace")} · ${space.name}`, "layers");
      },
    })),
    { separator: true },
    { label: t("closeOtherTabs"), action: () => closeOtherTabs(id) },
    { label: t("closeTabsRight"), action: () => closeTabsAfter(id) },
    { label: t("closeTab"), icon: "x", shortcut: modKey("W"), danger: true, action: () => closeTab(id) },
  ]);
}

function wireTabsDragAndDrop(): void {
  tabListEl.addEventListener("dragstart", (event) => {
    const row = (event.target as HTMLElement).closest<HTMLElement>("[data-tab]");
    if (!row) return;
    dragId = row.dataset.tab ?? "";
    row.classList.add("is-dragging");
    event.dataTransfer?.setData("text/plain", dragId);
    if (event.dataTransfer) event.dataTransfer.effectAllowed = "move";
  });

  tabListEl.addEventListener("dragend", () => {
    dragId = "";
    tabListEl.querySelectorAll(".tab").forEach((row) => {
      row.classList.remove("is-dragging", "drop-before", "drop-after");
    });
  });

  tabListEl.addEventListener("dragover", (event) => {
    if (!dragId) return;
    event.preventDefault();
    const row = (event.target as HTMLElement).closest<HTMLElement>("[data-tab]");
    tabListEl.querySelectorAll(".tab").forEach((el) => el.classList.remove("drop-before", "drop-after"));
    if (!row || row.dataset.tab === dragId) return;
    const rect = row.getBoundingClientRect();
    const after = event.clientY > rect.top + rect.height / 2;
    row.classList.add(after ? "drop-after" : "drop-before");
  });

  tabListEl.addEventListener("drop", (event) => {
    event.preventDefault();
    const row = (event.target as HTMLElement).closest<HTMLElement>("[data-tab]");
    const targetId = row?.dataset.tab;
    if (!dragId || !targetId || dragId === targetId) return;
    const list = orderedTabs().map((tab) => tab.id);
    const from = list.indexOf(dragId);
    const to = list.indexOf(targetId);
    if (from < 0 || to < 0) return;
    const rect = row!.getBoundingClientRect();
    const after = event.clientY > rect.top + rect.height / 2;
    list.splice(from, 1);
    list.splice(list.indexOf(targetId) + (after ? 1 : 0), 0, dragId);
    reorderSpace(store.activeSpace, list);
    dragId = "";
  });
}

/* -------------------------------- footer -------------------------------- */

function renderFoot(): void {
  if (!footEl) return;
  const pending = store.downloads.filter((item) => item.success === null).length;
  footEl.innerHTML = `
    <button class="icon-btn" id="foot-downloads" title="${escapeHtml(t("downloads"))}">
      ${icon("download", "sm")}${pending ? `<span class="badge">${pending}</span>` : ""}
    </button>
    <button class="icon-btn" id="foot-history" title="${escapeHtml(t("history"))}">${icon("history", "sm")}</button>
    <button class="icon-btn" id="foot-bookmarks" title="${escapeHtml(t("bookmarks"))}">${icon("bookmark", "sm")}</button>
    <button class="icon-btn" id="foot-theme" title="${escapeHtml(t("toggleTheme"))}">${icon(
      document.documentElement.dataset.theme === "light" ? "moon" : "sun",
      "sm",
    )}</button>
    <button class="icon-btn" id="foot-settings" title="${escapeHtml(t("settings"))}">${icon("settings", "sm")}</button>
    <span class="spacer"></span>
    <button class="avatar" id="foot-about" title="${escapeHtml(t("about"))}">S</button>`;

  $("#foot-downloads", footEl)?.addEventListener("click", () => openTab("see://downloads"));
  $("#foot-history", footEl)?.addEventListener("click", () => openTab("see://history"));
  $("#foot-bookmarks", footEl)?.addEventListener("click", () => openTab("see://bookmarks"));
  $("#foot-settings", footEl)?.addEventListener("click", () => openTab("see://settings"));
  $("#foot-about", footEl)?.addEventListener("click", () => openTab("see://about"));
  $("#foot-theme", footEl)?.addEventListener("click", () => document.dispatchEvent(new CustomEvent("see:toggle-theme")));
}

export function currentSpaceHost(): string {
  const tab = activeTab();
  return tab ? hostOf(tab.url) : "";
}
