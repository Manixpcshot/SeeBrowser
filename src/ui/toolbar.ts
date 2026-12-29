// The top toolbar: navigation, the omnibox, the blocker badge and the menu.
import { bus } from "../lib/bus";
import { $, icon } from "../lib/dom";
import { host, isDemo } from "../lib/host";
import { t } from "../lib/i18n";
import { store } from "../lib/store";
import {
  activeTab,
  applyPageStyles,
  goBack,
  goForward,
  navigate,
  openTab,
  reloadTab,
  zoomStep,
} from "../lib/state";
import { modKey } from "../lib/util";
import { openMenu, type MenuEntry } from "./menus";
import { mountOmnibox, relabelOmnibox } from "./omnibox";
import { openPalette } from "./palette";
import { installUpdate, updateState } from "../lib/updater";

let backButton: HTMLButtonElement;
let forwardButton: HTMLButtonElement;
let reloadButton: HTMLButtonElement;
let homeButton: HTMLButtonElement;
let shieldButton: HTMLButtonElement;
let menuButton: HTMLButtonElement;
let paletteButton: HTMLButtonElement;
let loadBar: HTMLElement | null;
let updateChip: HTMLButtonElement | null;

export function mountToolbar(container: HTMLElement): void {
  container.innerHTML = `
    <div class="nav-group">
      <button class="icon-btn" id="tb-back" title="${t("back")}">${icon("back-icon", "flip")}</button>
      <button class="icon-btn" id="tb-forward" title="${t("forward")}">${icon("chevron-right", "flip")}</button>
      <button class="icon-btn" id="tb-reload" title="${t("reload")}">${icon("reload")}</button>
      <button class="icon-btn" id="tb-home" title="${t("home")}">${icon("home")}</button>
    </div>
    <div id="tb-omni" style="display:contents"></div>
    <button class="update-chip" id="tb-update" hidden></button>
    ${isDemo ? `<button class="demo-chip" id="tb-demo" title="${t("demoChipTitle")}">${t("demoChip")}</button>` : ""}
    <button class="icon-btn" id="tb-shield" title="${t("adBlock")}">${icon("shield")}<span class="badge" hidden>0</span></button>
    <button class="icon-btn" id="tb-palette" title="${t("paletteTitle")}">${icon("sparkles")}</button>
    <button class="icon-btn" id="tb-menu" title="${t("menu")}">${icon("dots-v")}</button>
    <div class="load-bar" id="tb-load" aria-hidden="true"><span></span></div>`;

  mountOmnibox($("#tb-omni", container) as HTMLElement);
  backButton = $("#tb-back", container) as HTMLButtonElement;
  forwardButton = $("#tb-forward", container) as HTMLButtonElement;
  reloadButton = $("#tb-reload", container) as HTMLButtonElement;
  homeButton = $("#tb-home", container) as HTMLButtonElement;
  shieldButton = $("#tb-shield", container) as HTMLButtonElement;
  menuButton = $("#tb-menu", container) as HTMLButtonElement;
  paletteButton = $("#tb-palette", container) as HTMLButtonElement;
  loadBar = $("#tb-load", container);
  updateChip = $("#tb-update", container) as HTMLButtonElement | null;
  updateChip?.addEventListener("click", () => {
    if (updateState.phase === "available") void installUpdate().catch(() => {});
    else openTab("see://about");
  });
  bus.on("update", syncUpdate);

  // Back/forward use the "real" chevrons that mirror the writing direction.
  backButton.innerHTML = icon("arrow-left", "flip");
  forwardButton.innerHTML = icon("arrow-right", "flip");

  backButton.addEventListener("click", goBack);
  forwardButton.addEventListener("click", goForward);
  reloadButton.addEventListener("click", () => reloadTab());
  homeButton.addEventListener("click", () => navigate(activeTab(), store.settings.homepage));
  shieldButton.addEventListener("click", openShieldMenu);
  menuButton.addEventListener("click", openMainMenu);
  paletteButton.addEventListener("click", openPalette);
  $("#tb-demo", container)?.addEventListener("click", () => openTab("see://about"));

  bus.on("tab", sync);
  bus.on("active", sync);
  bus.on("settings", sync);
  sync();
}

function sync(): void {
  if (!backButton) return;
  const tab = activeTab();
  const web = !!tab && tab.kind === "web";
  backButton.disabled = !web || !tab?.canBack;
  forwardButton.disabled = !web || !tab?.canFwd;
  reloadButton.innerHTML = tab?.loading ? icon("x") : icon("reload");
  reloadButton.title = tab?.loading ? t("stop") : t("reload");
  homeButton.disabled = false;

  const blocked = tab?.blocked ?? 0;
  const badge = shieldButton.querySelector<HTMLElement>(".badge");
  if (badge) {
    badge.hidden = blocked === 0;
    badge.textContent = String(blocked);
  }
  shieldButton.classList.toggle("is-on", store.settings.adBlock);
  loadBar?.classList.toggle("is-on", !!tab?.loading);
  syncUpdate();
}

/** The "Update 2.2.0" chip: idle → hidden, available → install, else progress. */
function syncUpdate(): void {
  if (!updateChip) return;
  const { phase, info, progress } = updateState;
  const show = phase === "available" || phase === "downloading" || phase === "ready";
  updateChip.hidden = !show;
  if (!show) return;
  if (phase === "downloading") {
    updateChip.textContent = t("updateDownloading", { percent: String(Math.round(progress * 100)) });
    updateChip.disabled = true;
    updateChip.title = t("updateDownloading", { percent: String(Math.round(progress * 100)) });
  } else if (phase === "ready") {
    updateChip.textContent = t("updateRestart");
    updateChip.disabled = true;
  } else {
    updateChip.textContent = t("updateChip", { version: info?.version ?? "" });
    updateChip.disabled = false;
    updateChip.title = t("updateChipTitle");
  }
}

function openShieldMenu(): void {
  const tab = activeTab();
  openMenu(
    shieldButton,
    [
      {
        label: tab && tab.kind === "web" ? t("blockedCount", { n: tab.blocked }) : t("adBlock"),
        icon: "shield",
        disabled: true,
      },
      { separator: true },
      {
        label: t("adBlock"),
        icon: "shield",
        checked: store.settings.adBlock,
        action: () => {
          store.settings.adBlock = !store.settings.adBlock;
          store.save(true);
          bus.emit("settings", undefined);
        },
      },
      {
        label: t("forceDark"),
        icon: "moon",
        checked: store.settings.forceDarkWebsites,
        action: () => {
          store.settings.forceDarkWebsites = !store.settings.forceDarkWebsites;
          store.save(true);
          bus.emit("settings", undefined);
          applyPageStyles();
        },
      },
    ],
    { align: "end" },
  );
}

function openMainMenu(): void {
  const tab = activeTab();
  const entries: MenuEntry[] = [
    { label: t("newTab"), icon: "plus", shortcut: modKey("T"), action: () => openTab() },
    {
      label: t("newPrivateTab"),
      icon: "incognito",
      shortcut: modKey("Shift+P"),
      action: () => openTab("see://newtab", { isPrivate: true }),
    },
    { separator: true },
    { label: t("history"), icon: "history", shortcut: modKey("H"), action: () => openTab("see://history") },
    { label: t("bookmarks"), icon: "bookmark", action: () => openTab("see://bookmarks") },
    { label: t("downloads"), icon: "download", shortcut: modKey("J"), action: () => openTab("see://downloads") },
    { separator: true },
    {
      label: t("find"),
      icon: "search",
      shortcut: modKey("F"),
      action: () => document.dispatchEvent(new CustomEvent("see:find")),
    },
    { label: t("zoomIn"), icon: "zoom-in", action: () => zoomStep(1) },
    { label: t("zoomOut"), icon: "zoom-out", action: () => zoomStep(-1) },
    {
      label: t("fullscreen"),
      icon: "grid",
      shortcut: "F11",
      action: () => void host.windowAction("fullscreen").catch(() => {}),
    },
    { separator: true },
    {
      label: t("toggleTheme"),
      icon: "sun",
      action: () => document.dispatchEvent(new CustomEvent("see:toggle-theme")),
    },
    {
      label: t("appearance"),
      icon: "palette",
      action: () => openTab("see://settings"),
    },
    { label: t("settings"), icon: "settings", action: () => openTab("see://settings") },
    { separator: true },
    { label: t("shortcuts"), icon: "keyboard", action: () => openTab("see://shortcuts") },
    { label: t("about"), icon: "eye", action: () => openTab("see://about") },
  ];

  if (tab && tab.kind === "web") {
    entries.splice(4, 0, {
      label: store.isBookmarked(tab.url) ? t("removeBookmark") : t("addBookmark"),
      icon: "star",
      shortcut: modKey("D"),
      action: () => {
        const added = store.toggleBookmark(tab.url, tab.title);
        bus.emit("settings", undefined);
        void added;
      },
    });
    entries.splice(entries.length - 3, 0, {
      label: t("devtools"),
      icon: "code",
      shortcut: "F12",
      action: () => void host.devtools(tab.id).catch(() => {}),
    });
    entries.splice(entries.length - 3, 0, {
      label: t("print"),
      icon: "copy",
      shortcut: modKey("P"),
      action: () => void host.print(tab.id).catch(() => {}),
    });
  }

  // A quiet hint about the current space at the bottom of the menu.
  const space = store.space(store.activeSpace);
  entries.push({ separator: true }, { label: space.name, icon: "layers", disabled: true });

  openMenu(menuButton, entries, { align: "end" });
}

export function relabelToolbar(): void {
  if (!backButton) return;
  backButton.title = t("back");
  forwardButton.title = t("forward");
  reloadButton.title = t("reload");
  homeButton.title = t("home");
  shieldButton.title = t("adBlock");
  menuButton.title = t("menu");
  paletteButton.title = t("paletteTitle");
  relabelOmnibox();
  sync();
}


