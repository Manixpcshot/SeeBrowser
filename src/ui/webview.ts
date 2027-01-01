// Mirrors the tab state onto native page views (one child webview per tab).
//
// Views are created lazily when a tab first becomes active, closed when their
// tab disappears, hidden while an overlay covers the page area, and kept in
// sync with the size of the page slot.
import { bus } from "../lib/bus";
import { t } from "../lib/i18n";
import { favicon } from "../lib/dom";
import { host } from "../lib/host";
import { FORCE_DARK_CSS, store } from "../lib/store";
import { activeTab, navigate, retryTab, state, tabOptions } from "../lib/state";
import { escapeHtml, prettyUrl, queryOfUrl, resultsUrl, searchUrlQuery } from "../lib/util";
import type { Bounds, Tab } from "../lib/types";
import { layersOpen } from "./layers";

const created = new Set<string>();
/** How long to wait for the native view before showing the failure card. */
const CREATE_TIMEOUT_MS = 10000;

function withTimeout<T>(work: Promise<T>, ms: number, what: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error(`${what} timed out after ${ms} ms`)), ms);
    work.then(
      (value) => {
        window.clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        window.clearTimeout(timer);
        reject(error);
      },
    );
  });
}
const creating = new Set<string>();
/** Last values pushed to the native side, so we never repeat a no-op IPC call. */
const lastVisible = new Map<string, boolean>();
const lastBounds = new Map<string, string>();
/** Last native error, shown on see://about → Diagnostics. */
let lastError = "";

export interface HostDiagnostics {
  views: string[];
  creating: string[];
  lastError: string;
  anchor: Bounds | null;
}

export function hostDiagnostics(): HostDiagnostics {
  return {
    views: Array.from(created),
    creating: Array.from(creating),
    lastError,
    anchor: anchor ? contentBounds() : null,
  };
}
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
      lastVisible.delete(id);
      lastBounds.delete(id);
      if (tab) tab.created = false;
      void host.close(id).catch(() => {});
    }
  }

  const active = activeTab();
  if (!active || active.kind !== "web") {
    for (const id of created) setVisible(id, false);
    renderGhost(null);
    return;
  }

  // 2. lazily create the native view for the active tab. Creating a WebView2 /
  //    WKWebView takes a moment, so show the address we are opening right away.
  if (!created.has(active.id) && !creating.has(active.id) && !active.error) {
    creating.add(active.id);
    const urlAtCreation = active.url;
    renderGhost(active, "loading");
    try {
      // A WebView2/WKWebView can refuse to be created right after startup
      // (window not ready yet), so give it two goes before reporting.
      let attempt = 0;
      for (;;) {
        try {
          await withTimeout(
            host.createTab(active.id, urlAtCreation, contentBounds(), tabOptions(active)),
            CREATE_TIMEOUT_MS,
            "creating the page view",
          );
          break;
        } catch (error) {
          attempt += 1;
          if (attempt >= 3) throw error;
          await new Promise((resolve) => window.setTimeout(resolve, 350 * attempt));
        }
      }
      active.error = undefined;
      created.add(active.id);
      active.created = true;
      // A freshly shown child webview can keep a stale (blank) surface until it
      // is re-laid-out; nudge it once on the next tick and once after the first
      // paint so the page area is never left empty on Windows/macOS.
      window.setTimeout(() => {
        lastBounds.delete(active.id);
        schedule();
      }, 0);
      window.setTimeout(() => {
        lastBounds.delete(active.id);
        schedule();
      }, 250);
      if (active.url !== urlAtCreation) await host.navigate(active.id, active.url).catch(() => {});
      const settings = store.settings;
      if (settings.forceDarkWebsites) {
        void host.applyStyle(active.id, "force-dark", FORCE_DARK_CSS).catch(() => {});
      }
      if (settings.customCss) void host.applyStyle(active.id, "custom", settings.customCss).catch(() => {});
      bus.emit("tab", active.id);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      lastError = message;
      console.error("[webview] create failed", error);
      active.error = message;
      active.loading = false;
      bus.emit("tab", active.id);
    } finally {
      creating.delete(active.id);
    }
  }

  // 3. visibility + bounds. A stalled (blank) view is hidden so the recovery
  //    card underneath is actually visible.
  const overlay = layersOpen();
  const stalled = !!active.stalled && !active.error && created.has(active.id);
  for (const id of created) setVisible(id, id === active.id && !overlay && !stalled);
  if (created.has(active.id)) setBounds(active.id, contentBounds());

  // 4. a calm placeholder while a native view is missing or covered by a layer
  const pending = !created.has(active.id);
  if (pending && !active.error) renderGhost(active, "loading");
  else if (stalled) renderGhost(active, "stalled");
  else if (!pending) renderGhost(overlay ? active : null, "overlay");
  else renderGhost(null);
}

function setVisible(id: string, visible: boolean): void {
  if (lastVisible.get(id) === visible) return;
  lastVisible.set(id, visible);
  void host.setVisible(id, visible).catch(() => {});
}

function setBounds(id: string, bounds: Bounds): void {
  const key = `${bounds.x},${bounds.y},${bounds.width},${bounds.height}`;
  if (lastBounds.get(id) === key) return;
  lastBounds.set(id, key);
  void host.setBounds(id, bounds).catch(() => {});
}

function renderGhost(tab: Tab | null, mode: "loading" | "overlay" | "stalled" = "overlay"): void {
  if (!ghost) return;
  if (!tab) {
    ghost.classList.add("is-hidden");
    return;
  }
  const loading = mode === "loading";
  const stalled = mode === "stalled";
  const query = searchUrlQuery(tab.url) ?? queryOfUrl(tab.url) ?? "";

  ghost.innerHTML = `
    ${stalled ? `<div class="ghost-card">` : ""}
    ${favicon(tab.url, tab.title, "ghost-fav")}
    <div class="ghost-title">${escapeHtml(tab.title || tab.url)}</div>
    <div class="ghost-url">${escapeHtml(prettyUrl(tab.url))}</div>
    ${
      stalled
        ? `<p class="ghost-text">${escapeHtml(t("stalledText"))}</p>
          <div class="ghost-actions">
            ${query ? `<button class="btn primary sm" id="ghost-quick">${escapeHtml(t("showQuickResults"))}</button>` : ""}
            <button class="btn ghost sm" id="ghost-retry">${escapeHtml(t("retry"))}</button>
            <button class="btn ghost sm" id="ghost-external">${escapeHtml(t("openInSystemBrowser"))}</button>
          </div>`
        : ""
    }
    ${loading ? `<div class="ghost-bar" role="progressbar" aria-label="${escapeHtml(t("loading"))}"><span></span></div>` : ""}
    ${stalled ? `</div>` : ""}`;
  ghost.classList.toggle("is-loading", loading);
  ghost.classList.toggle("is-stalled", stalled);
  ghost.classList.remove("is-hidden");

  if (stalled) {
    ghost.querySelector("#ghost-quick")?.addEventListener("click", () => {
      navigate(tab, resultsUrl(query));
    });
    ghost.querySelector("#ghost-retry")?.addEventListener("click", () => {
      retryTab(tab);
      schedule();
    });
    ghost.querySelector("#ghost-external")?.addEventListener("click", () => {
      void host.openExternal(tab.url).catch(() => {});
    });
  }
}
