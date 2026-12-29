// SeeBrowser — application bootstrap.
//
// Wires the shell together: the persisted store, the native host, the tab
// state machine and the UI modules. Everything else lives in ./lib and ./ui.
import "./styles/base.css";
import "./styles/chrome.css";
import "./styles/pages.css";
import "./styles/overlays.css";

import { bus } from "./lib/bus";
import { $, icon, watchFaviconErrors } from "./lib/dom";
import { host, isDemo } from "./lib/host";
import { i18n, t } from "./lib/i18n";
import { store } from "./lib/store";
import {
  activate,
  activateIndex,
  closeTab,
  applyPageStyles,
  cycleTab,
  handleHostEvent,
  navigate,
  openTab,
  reopenClosedTab,
  state,
  activeTab,
  goBack,
  goForward,
  reloadTab,
  zoomStep,
  saveSession,
} from "./lib/state";
import { hexToRgbTriplet } from "./lib/util";
import { renderPage } from "./pages/router";
import { closeFind, findOpen, toggleFind } from "./ui/findbar";
import { closeMenu } from "./ui/menus";
import { focusOmnibox, relabelOmnibox } from "./ui/omnibox";
import { autoCheckForUpdates } from "./lib/updater";
import { closePalette, openPalette, paletteOpen } from "./ui/palette";
import { closeAllPopovers, wirePopoverDismissal } from "./ui/popover";
import { mountSidebar } from "./ui/sidebar";
import { relabelToolbar, mountToolbar } from "./ui/toolbar";
import { mountWebviewLayer } from "./ui/webview";

let renderedPageKey = "";
let lastLanguage = "";

/* ----------------------------- appearance ----------------------------- */

function effectiveTheme(): "dark" | "light" {
  const mode = store.settings.theme;
  if (mode === "system") {
    return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
  }
  return mode;
}

function applySettings(): void {
  const settings = store.settings;
  i18n.setLang(settings.language);
  const theme = effectiveTheme();
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.style.setProperty("--accent", settings.accent);
  root.style.setProperty("--accent-rgb", hexToRgbTriplet(settings.accent));
  document.body.classList.toggle("is-compact", settings.density === "compact");
  root.classList.toggle("sidebar-hidden", !settings.showSidebar);
  root.classList.toggle("sidebar-end", settings.sidebarSide === "end");
  const meta = document.querySelector('meta[name="theme-color"]');
  meta?.setAttribute("content", theme === "light" ? "#eef1f7" : "#090c13");
  relabelToolbar();
  relabelOmnibox();
  if (lastLanguage !== settings.language) {
    lastLanguage = settings.language;
    renderedPageKey = "";
  }
  updatePage();
  applyPageStyles();
}

/* -------------------------------- pages -------------------------------- */

function updatePage(): void {
  const internal = $("#internal");
  const tab = activeTab();
  if (!internal) return;
  if (!tab) {
    internal.classList.add("is-hidden");
    return;
  }
  if (tab.kind === "web" && tab.error) {
    // The native view could not be created: never leave an empty rectangle.
    internal.classList.remove("is-hidden");
    const key = `error:${tab.id}:${tab.error}`;
    if (key !== renderedPageKey) {
      renderedPageKey = key;
      internal.innerHTML = `
        <div class="pg">
          <div class="tab-error">
            <div class="tab-error-mark">${icon("alert")}</div>
            <h1 class="pg-title">${t("tabErrorTitle")}</h1>
            <p class="pg-sub">${t("tabErrorText")}</p>
            <pre class="fatal-pre" dir="ltr">${tab.error}</pre>
            <div class="fatal-actions">
              <button class="btn primary" id="err-retry">${t("retry")}</button>
              <button class="btn" id="err-external">${t("openExternal")}</button>
              <button class="btn ghost" id="err-about">${t("diagnostics")}</button>
            </div>
          </div>
        </div>`;
      internal.querySelector("#err-retry")?.addEventListener("click", () => {
        tab.error = undefined;
        bus.emit("tab", tab.id);
      });
      internal.querySelector("#err-external")?.addEventListener("click", () => void host.openExternal(tab.url));
      internal.querySelector("#err-about")?.addEventListener("click", () => openTab("see://about"));
    }
    document.title = "SeeBrowser";
    return;
  }
  if (tab.kind === "internal") {
    internal.classList.remove("is-hidden");
    const key = `${tab.id}:${tab.page}:${i18n.lang}`;
    if (key !== renderedPageKey) {
      renderedPageKey = key;
      internal.scrollTop = 0;
      renderPage(internal, tab);
    }
  } else {
    internal.classList.add("is-hidden");
    renderedPageKey = "";
  }
  document.title = tab.title ? `${tab.title} — SeeBrowser` : "SeeBrowser";
}

/* ------------------------------- window ------------------------------- */

function mountWindowControls(): void {
  const container = document.getElementById("win-controls");
  if (!container) return;
  if (!isDemo) {
    container.hidden = false;
    container.innerHTML = `
      <button class="win-btn" data-win="minimize" title="${t("windowMinimize")}">${icon("minus", "sm")}</button>
      <button class="win-btn" data-win="maximize" title="${t("windowMaximize")}">${icon("square", "xs")}</button>
      <button class="win-btn close" data-win="close" title="${t("windowClose")}">${icon("x", "sm")}</button>`;
    container.querySelectorAll<HTMLElement>("[data-win]").forEach((button) =>
      button.addEventListener("click", () => {
        const action = button.dataset.win as "minimize" | "maximize" | "close";
        void host.windowAction(action).catch(() => {});
      }),
    );
  }
  document.body.classList.toggle("is-tauri", !isDemo);
}

/* ------------------------------ shortcuts ------------------------------ */

const lastRun = { id: "", at: 0 };

function runShortcut(id: string): void {
  const now = Date.now();
  if (lastRun.id === id && now - lastRun.at < 120) return;
  lastRun.id = id;
  lastRun.at = now;

  switch (id) {
    case "new-tab":
      openTab();
      break;
    case "close-tab": {
      const tab = activeTab();
      if (tab) closeTab(tab.id);
      break;
    }
    case "reopen-closed":
      reopenClosedTab();
      break;
    case "private-tab":
      openTab("see://newtab", { isPrivate: true });
      break;
    case "focus-omnibox":
      focusOmnibox();
      break;
    case "reload":
      reloadTab();
      break;
    case "find":
      toggleFind();
      break;
    case "history":
      openTab("see://history");
      break;
    case "downloads":
      openTab("see://downloads");
      break;
    case "bookmarks":
      openTab("see://bookmarks");
      break;
    case "settings":
      openTab("see://settings");
      break;
    case "bookmark": {
      const tab = activeTab();
      if (tab && tab.kind === "web") {
        const added = store.toggleBookmark(tab.url, tab.title);
        bus.emit("settings", undefined);
        void import("./ui/toast").then((mod) => mod.toast(added ? t("bookmarkAdded") : t("bookmarkRemoved"), "star"));
      }
      break;
    }
    case "print": {
      const tab = activeTab();
      if (tab) void host.print(tab.id).catch(() => {});
      break;
    }
    case "devtools": {
      const tab = activeTab();
      if (tab) void host.devtools(tab.id).catch(() => {});
      break;
    }
    case "fullscreen":
      void host.windowAction("fullscreen").catch(() => {});
      break;
    case "zoom-in":
      zoomStep(1);
      break;
    case "zoom-out":
      zoomStep(-1);
      break;
    case "zoom-reset":
      zoomStep(0);
      break;
    case "next-tab":
      cycleTab(1);
      break;
    case "prev-tab":
      cycleTab(-1);
      break;
    case "go-back":
      goBack();
      break;
    case "go-forward":
      goForward();
      break;
    case "palette":
    case "search-tabs":
      // Cmd/Ctrl+Shift+A from the native menu lands here too.
      openPalette();
      break;
    case "toggle-theme": {
      store.settings.theme = effectiveTheme() === "dark" ? "light" : "dark";
      store.save(true);
      bus.emit("settings", undefined);
      break;
    }
    case "toggle-sidebar":
      store.settings.showSidebar = !store.settings.showSidebar;
      store.save(true);
      bus.emit("settings", undefined);
      break;
    case "close-menu":
      closeMenu();
      closeAllPopovers();
      closePalette();
      closeFind();
      break;
    default:
      if (id.startsWith("tab-")) activateIndex(Number(id.slice(4)));
  }
}

function wireKeyboard(): void {
  document.addEventListener("keydown", (event) => {
    const mod = event.ctrlKey || event.metaKey;
    const key = event.key.toLowerCase();
    const target = event.target as HTMLElement | null;
    const typing = !!target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);

    if (event.key === "Escape") {
      // overlays close themselves; this is the last-resort handler
      if (paletteOpen()) closePalette();
      else if (findOpen()) closeFind();
      else if (activeTab()?.loading) runShortcut("reload");
      return;
    }
    if (event.key === "F11") {
      event.preventDefault();
      runShortcut("fullscreen");
      return;
    }
    if (event.key === "F12") {
      event.preventDefault();
      runShortcut("devtools");
      return;
    }
    if (!mod && event.key === "F5") {
      event.preventDefault();
      runShortcut("reload");
      return;
    }
    if (mod) {
      if (key === "k") {
        event.preventDefault();
        runShortcut("palette");
        return;
      }
      if (key === "t") {
        event.preventDefault();
        runShortcut(event.shiftKey ? "reopen-closed" : "new-tab");
        return;
      }
      if (key === "w") {
        event.preventDefault();
        runShortcut("close-tab");
        return;
      }
      if (key === "l") {
        event.preventDefault();
        runShortcut("focus-omnibox");
        return;
      }
      if (key === "f") {
        event.preventDefault();
        runShortcut("find");
        return;
      }
      if (key === "r") {
        event.preventDefault();
        runShortcut("reload");
        return;
      }
      if (key === "h") {
        event.preventDefault();
        runShortcut("history");
        return;
      }
      if (key === "j") {
        event.preventDefault();
        runShortcut("downloads");
        return;
      }
      if (key === "d") {
        event.preventDefault();
        runShortcut("bookmark");
        return;
      }
      if (key === "b" && event.shiftKey) {
        event.preventDefault();
        runShortcut("bookmarks");
        return;
      }
      if (key === "s" && event.shiftKey) {
        event.preventDefault();
        runShortcut("settings");
        return;
      }
      if (key === "," ) {
        event.preventDefault();
        runShortcut("settings");
        return;
      }
      if (key === "p") {
        event.preventDefault();
        runShortcut(event.shiftKey ? "private-tab" : "print");
        return;
      }
      if (key === "tab") {
        event.preventDefault();
        runShortcut(event.shiftKey ? "prev-tab" : "next-tab");
        return;
      }
      if (key === "+" || key === "=") {
        event.preventDefault();
        runShortcut("zoom-in");
        return;
      }
      if (key === "-") {
        event.preventDefault();
        runShortcut("zoom-out");
        return;
      }
      if (key === "0") {
        event.preventDefault();
        runShortcut("zoom-reset");
        return;
      }
      if (/^[1-9]$/.test(key)) {
        event.preventDefault();
        runShortcut(`tab-${key}`);
        return;
      }
    }
    if (event.altKey && event.key === "ArrowLeft") {
      event.preventDefault();
      runShortcut("go-back");
      return;
    }
    if (event.altKey && event.key === "ArrowRight") {
      event.preventDefault();
      runShortcut("go-forward");
      return;
    }
    if (!typing && event.key === "/" && !mod) {
      // quick find, like GitHub
      event.preventDefault();
      runShortcut("find");
    }
  });
}

/* ------------------------------- session ------------------------------- */

function restoreSession(): void {
  const settings = store.settings;
  const session = store.session.filter((entry) => !!entry.url);
  if (settings.startup === "restore" && session.length) {
    let lastTab: string | null = null;
    for (const entry of session) {
      const spaceId =
        entry.spaceId && store.spaces.some((space) => space.id === entry.spaceId) ? entry.spaceId : store.spaces[0].id;
      const tab = openTab(entry.url, {
        spaceId,
        pinned: entry.pinned,
        activate: false,
      });
      lastTab = tab.id;
    }
    if (lastTab) activate(lastTab);
    return;
  }
  if (settings.startup === "homepage" && settings.homepage && settings.homepage !== "see://newtab") {
    openTab(settings.homepage);
    return;
  }
  openTab("see://newtab");
}

/* ---------------------------- error surface ---------------------------- */

let bootDone = false;
let fatalShown = false;

/**
 * Turns a silent black window ("it just doesn't work") into a readable card
 * with the message, a reload button and a copy button.
 */
function showFatal(error: unknown, phase: "startup" | "runtime" = "startup"): void {
  const detail =
    error instanceof Error ? `${error.name}: ${error.message}\n${error.stack ?? ""}` : String(error);
  console.error(`[seebrowser] ${phase} error`, error);
  if (phase === "runtime" || fatalShown) {
    if (bootDone) return;
  }
  if (fatalShown) return;
  fatalShown = true;
  document.getElementById("boot")?.classList.add("is-done");
  const shell = document.createElement("div");
  shell.className = "fatal";
  shell.innerHTML = `
    <div class="fatal-card" role="alert">
      <div class="fatal-title">${t("fatalTitle")}</div>
      <p class="fatal-sub">${t("fatalSub")}</p>
      <pre class="fatal-pre" dir="ltr"></pre>
      <div class="fatal-actions">
        <button class="btn primary" id="fatal-reload">${t("reload")}</button>
        <button class="btn" id="fatal-copy">${t("fatalCopy")}</button>
        <button class="btn ghost" id="fatal-dismiss">${t("close")}</button>
      </div>
    </div>`;
  const pre = shell.querySelector(".fatal-pre");
  if (pre) pre.textContent = detail.slice(0, 2000);
  document.body.appendChild(shell);
  shell.querySelector("#fatal-reload")?.addEventListener("click", () => location.reload());
  shell.querySelector("#fatal-copy")?.addEventListener("click", async (event) => {
    const button = event.currentTarget as HTMLElement;
    const { copyText } = await import("./lib/util");
    await copyText(detail);
    button.textContent = t("fatalCopied");
  });
  shell.querySelector("#fatal-dismiss")?.addEventListener("click", () => shell.remove());
}

window.addEventListener("error", (event) => showFatal(event.error ?? event.message, "runtime"));
window.addEventListener("unhandledrejection", (event) => showFatal(event.reason, "runtime"));

/* -------------------------------- boot -------------------------------- */

async function boot(): Promise<void> {
  watchFaviconErrors();
  wirePopoverDismissal();

  await host.init((event) => {
    handleHostEvent(event, runShortcut);
    if (event.type === "download-start") {
      void import("./ui/toast").then((mod) => mod.toast(t("downloads"), "download"));
    }
  }).catch((error) => console.warn("host init failed", error));

  await store.load();
  i18n.setLang(store.settings.language);
  lastLanguage = store.settings.language;

  mountWindowControls();
  mountSidebar(document.getElementById("sidebar") as HTMLElement);
  mountToolbar(document.getElementById("toolbar") as HTMLElement);
  mountWebviewLayer();
  const { mountFindBar } = await import("./ui/findbar");
  mountFindBar();

  applySettings();
  restoreSession();
  updatePage();

  bus.on("active", updatePage);
  bus.on("tab", updatePage);
  bus.on("settings", () => {
    applySettings();
    if (isDemo) saveSession();
  });
  bus.on("spaces", updatePage);

  document.addEventListener("see:toggle-theme", () => runShortcut("toggle-theme"));
  document.addEventListener("see:toggle-sidebar", () => runShortcut("toggle-sidebar"));
  document.addEventListener("see:palette", () => runShortcut("palette"));
  document.addEventListener("see:find", () => runShortcut("find"));

  window
    .matchMedia("(prefers-color-scheme: light)")
    .addEventListener("change", () => {
      if (store.settings.theme === "system") applySettings();
    });

  wireKeyboard();
  saveSession();
  autoCheckForUpdates();

  requestAnimationFrame(() => {
    bootDone = true;
    document.getElementById("boot")?.classList.add("is-done");
    window.setTimeout(() => document.getElementById("boot")?.remove(), 600);
  });
}

void boot().catch((error: unknown) => showFatal(error, "startup"));
