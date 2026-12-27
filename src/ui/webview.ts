// Mirrors the tab state onto native page views (one child webview per tab).
//
// Views are created lazily when a tab first becomes active, closed when their
// tab disappears, hidden while an overlay covers the page area, and kept in
// sync with the size of the page slot.
import { bus } from "../lib/bus";
import { favicon } from "../lib/dom";
import { host } from "../lib/host";
import { FORCE_DARK_CSS, store } from "../lib/store";
import { activeTab, state, tabOptions } from "../lib/state";
import { escapeHtml } from "../lib/util";
import type { Bounds, Tab } from "../lib/types";
import { layersOpen } from "./layers";

const created = new Set<string>();
const creating = new Set<string>();
let anchor: HTMLElement | null = null;
let ghost: HTMLElement | null = null;
let raf = 0;

export function contentBounds(): Bounds {
  if (!anchor) return { x: 0, y: 0, width: 1, height: 1 };
  const rect = anchor.getBoundingClientRect();
  return {
    x: Math.round(rect.left),
    y: Math.round(rect.top),
    width: Math.max(1, Math.round(rect.width)),
    height: Math.max(1, Math.round(rect.height)),
  };
}

export function mountWebviewLayer(): void {
  anchor = document.getElementById("web-anchor");
  const view = document.getElementById("view");
  if (view) {
    ghost = document.createElement("div");
    ghost.className = "page-ghost is-hidden";
    view.appendChild(ghost);
  }
  bus.on("active", () => schedule());
  bus.on("tab", () => schedule());
  bus.on("tabs", () => schedule());
  bus.on("overlay", () => schedule());
  window.addEventListener("resize", () => schedule());
  if (anchor) new ResizeObserver(() => schedule()).observe(anchor);
  schedule();
}

function schedule(): void {
  if (raf) return;
  raf = requestAnimationFrame(() => {
    raf = 0;
    void sync();
  });
}

async function sync(): Promise<void> {
  // 1. close views whose tab vanished or turned into an internal page
  for (const id of Array.from(created)) {
    const tab = state.tabs.find((item) => item.id === id);
    if (!tab || tab.kind !== "web") {
      created.delete(id);
      if (tab) tab.created = false;
      void host.close(id).catch(() => {});
    }
  }

  const active = activeTab();
  if (!active || active.kind !== "web") {
    for (const id of created) void host.setVisible(id, false).catch(() => {});
    renderGhost(null);
    return;
  }

  // 2. lazily create the native view for the active tab
  if (!created.has(active.id) && !creating.has(active.id)) {
    creating.add(active.id);
    const urlAtCreation = active.url;
    try {
      await host.createTab(active.id, urlAtCreation, contentBounds(), tabOptions(active));
      created.add(active.id);
      active.created = true;
      if (active.url !== urlAtCreation) await host.navigate(active.id, active.url).catch(() => {});
      const settings = store.settings;
      if (settings.forceDarkWebsites) {
        void host.applyStyle(active.id, "force-dark", FORCE_DARK_CSS).catch(() => {});
      }
      if (settings.customCss) void host.applyStyle(active.id, "custom", settings.customCss).catch(() => {});
      bus.emit("tab", active.id);
    } catch (error) {
      console.warn("[webview] create failed", error);
      active.loading = false;
      bus.emit("tab", active.id);
    } finally {
      creating.delete(active.id);
    }
  }

  // 3. visibility + bounds
  const overlay = layersOpen();
  for (const id of created) void host.setVisible(id, id === active.id && !overlay).catch(() => {});
  if (created.has(active.id)) void host.setBounds(active.id, contentBounds()).catch(() => {});

  // 4. a calm placeholder while a menu/palette covers a native view
  renderGhost(overlay && created.has(active.id) ? active : null);
}

function renderGhost(tab: Tab | null): void {
  if (!ghost) return;
  if (!tab) {
    ghost.classList.add("is-hidden");
    return;
  }
  ghost.innerHTML = `
    ${favicon(tab.url, tab.title, "ghost-fav")}
    <div class="ghost-title">${escapeHtml(tab.title || tab.url)}</div>
    <div class="ghost-url">${escapeHtml(tab.url)}</div>`;
  ghost.classList.remove("is-hidden");
}
