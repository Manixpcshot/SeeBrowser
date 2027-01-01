// The native host abstraction.
//
// Inside the SeeBrowser desktop app (Tauri + Rust) every tab is a real native
// webview created and controlled by Rust commands; the chrome UI only steers
// them. When the very same UI runs in a normal browser ("web demo"), tabs fall
// back to iframes and storage to localStorage, so the design and flows stay
// testable — and the app can be shown online.
import type { Bounds, EngineInfo, SearchHit, TabEvent, TabOptions } from "./types";
import { hostOf, searchUrlQuery } from "./util";
import { wallMarkup } from "../ui/wall";
import { icon } from "./dom";
import { t } from "./i18n";

export interface BrowserHost {
  readonly kind: "tauri" | "demo";
  init(onEvent: (e: TabEvent) => void): Promise<void>;
  createTab(id: string, url: string, bounds: Bounds, opts: TabOptions): Promise<void>;
  navigate(id: string, url: string): Promise<void>;
  back(id: string): Promise<void>;
  forward(id: string): Promise<void>;
  reload(id: string): Promise<void>;
  stop(id: string): Promise<void>;
  close(id: string): Promise<void>;
  setBounds(id: string, bounds: Bounds): Promise<void>;
  setVisible(id: string, visible: boolean): Promise<void>;
  setZoom(id: string, zoom: number): Promise<void>;
  find(id: string, text: string, forward: boolean): Promise<void>;
  applyStyle(id: string, tag: string, css: string | null): Promise<void>;
  devtools(id: string): Promise<void>;
  print(id: string): Promise<void>;
  readStore(): Promise<Record<string, unknown>>;
  writeStore(data: Record<string, unknown>): Promise<void>;
  openExternal(target: string): Promise<void>;
  engineInfo(): Promise<EngineInfo>;
  /** Plain-HTML search from Rust (desktop) / JSONP fallback (demo). */
  quickSearch(query: string, engine?: string, lang?: string): Promise<SearchHit[]>;
  windowAction(action: "minimize" | "maximize" | "close" | "fullscreen"): Promise<void>;
}

const isTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
const label = (id: string) => `tab-${id}`;

/* ------------------------------- Tauri ------------------------------- */

class TauriHost implements BrowserHost {
  readonly kind = "tauri" as const;
  private invoke!: typeof import("@tauri-apps/api/core").invoke;

  async init(onEvent: (e: TabEvent) => void): Promise<void> {
    const core = await import("@tauri-apps/api/core");
    this.invoke = core.invoke;
    const events = await import("@tauri-apps/api/event");
    await events.listen<TabEvent>("see-tab-event", (ev) => onEvent(ev.payload));
  }

  private call<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
    return this.invoke<T>(cmd, args);
  }

  createTab(id: string, url: string, bounds: Bounds, options: TabOptions) {
    return this.call<void>("tab_create", { label: label(id), url, bounds, options });
  }
  navigate(id: string, url: string) {
    return this.call<void>("tab_navigate", { label: label(id), url });
  }
  back(id: string) {
    return this.call<void>("tab_go_back", { label: label(id) });
  }
  forward(id: string) {
    return this.call<void>("tab_go_forward", { label: label(id) });
  }
  reload(id: string) {
    return this.call<void>("tab_reload", { label: label(id) });
  }
  stop(id: string) {
    return this.call<void>("tab_stop", { label: label(id) });
  }
  close(id: string) {
    return this.call<void>("tab_close", { label: label(id) });
  }
  setBounds(id: string, bounds: Bounds) {
    return this.call<void>("tab_set_bounds", { label: label(id), bounds });
  }
  setVisible(id: string, visible: boolean) {
    return this.call<void>("tab_set_visible", { label: label(id), visible });
  }
  setZoom(id: string, zoom: number) {
    return this.call<void>("tab_set_zoom", { label: label(id), zoom });
  }
  find(id: string, text: string, forward: boolean) {
    return this.call<void>("tab_find", { label: label(id), text, forward });
  }
  applyStyle(id: string, tag: string, css: string | null) {
    return this.call<void>("tab_apply_style", { label: label(id), tag, css });
  }
  devtools(id: string) {
    return this.call<void>("tab_devtools", { label: label(id) });
  }
  print(id: string) {
    return this.call<void>("tab_print", { label: label(id) });
  }
  readStore() {
    return this.call<Record<string, unknown>>("store_read");
  }
  writeStore(data: Record<string, unknown>) {
    return this.call<void>("store_write", { data });
  }
  openExternal(target: string) {
    return this.call<void>("open_external", { target });
  }
  quickSearch(query: string, engine?: string, lang?: string) {
    return this.call<SearchHit[]>("quick_search", { query, engine, lang });
  }
  engineInfo() {
    return this.call<EngineInfo>("engine_info");
  }

  async windowAction(action: "minimize" | "maximize" | "close" | "fullscreen"): Promise<void> {
    const command = {
      minimize: "window_minimize",
      maximize: "window_toggle_maximize",
      close: "window_close",
      fullscreen: "window_toggle_fullscreen",
    }[action];
    await this.call<void>(command);
  }
}

/* ----------------------------- Web demo ----------------------------- */

/** Hosts that are known to send X-Frame-Options / frame-ancestors. */
const NO_FRAME = [
  "google.com", "google.co", "googleapis.com", "gstatic.com",
  "github.com", "gitlab.com", "x.com", "twitter.com", "facebook.com",
  "instagram.com", "linkedin.com", "reddit.com", "stackoverflow.com",
  "amazon.com", "netflix.com", "twitch.tv", "discord.com", "api.whatsapp.com",
  "web.whatsapp.com", "web.telegram.org", "notion.so", "figma.com",
  "chatgpt.com", "chat.openai.com", "openai.com", "claude.ai", "bing.com",
  "duckduckgo.com", "yahoo.com", "pinterest.com", "tiktok.com", "medium.com",
  "quora.com", "apple.com", "microsoft.com", "office.com", "paypal.com",
  "npmjs.com", "news.ycombinator.com", "spotify.com", "mail.google.com",
];
const CAN_FRAME_EXCEPTIONS = ["html.duckduckgo.com"];

function refusesFraming(url: string): boolean {
  const host = hostOf(url);
  if (!host) return false;
  if (CAN_FRAME_EXCEPTIONS.some((h) => host === h)) return false;
  return NO_FRAME.some((h) => host === h || host.endsWith(`.${h}`));
}

/** Demo trick: a YouTube watch page can't be framed, its embed can. */
function embeddable(url: string): string {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\./, "");
    if ((host === "youtube.com" || host === "m.youtube.com") && u.pathname === "/watch") {
      const v = u.searchParams.get("v");
      if (v) return `https://www.youtube-nocookie.com/embed/${v}?rel=0`;
    }
    if (host === "youtu.be") {
      const v = u.pathname.slice(1);
      if (v) return `https://www.youtube-nocookie.com/embed/${v}?rel=0`;
    }
  } catch {
    /* keep the original URL */
  }
  return url;
}

interface DemoPage {
  wrap: HTMLElement;
  url: string;
  stack: string[];
  index: number;
  forced: Set<string>;
}

class DemoHost implements BrowserHost {
  readonly kind = "demo" as const;
  private pages = new Map<string, DemoPage>();
  private emitTo: ((e: TabEvent) => void) | null = null;
  private anchor: HTMLElement | null = null;

  async init(onEvent: (e: TabEvent) => void): Promise<void> {
    this.emitTo = onEvent;
    this.anchor = document.getElementById("web-anchor");
  }

  private emit(e: TabEvent) {
    this.emitTo?.(e);
  }

  async createTab(id: string, url: string, _bounds: Bounds, _opts: TabOptions): Promise<void> {
    const wrap = document.createElement("div");
    wrap.className = "demo-page";
    wrap.dataset.tab = id;
    this.anchor?.appendChild(wrap);
    this.pages.set(id, { wrap, url, stack: [url], index: 0, forced: new Set() });
    this.render(id, true);
  }

  async navigate(id: string, url: string): Promise<void> {
    const page = this.pages.get(id);
    if (!page) return;
    if (page.stack[page.index] !== url) {
      page.stack = [...page.stack.slice(0, page.index + 1), url];
      page.index = page.stack.length - 1;
    }
    page.url = url;
    this.render(id, true);
  }

  async back(id: string): Promise<void> {
    const page = this.pages.get(id);
    if (!page || page.index === 0) return;
    page.index -= 1;
    page.url = page.stack[page.index];
    this.render(id, true);
  }

  async forward(id: string): Promise<void> {
    const page = this.pages.get(id);
    if (!page || page.index >= page.stack.length - 1) return;
    page.index += 1;
    page.url = page.stack[page.index];
    this.render(id, true);
  }

  async reload(id: string): Promise<void> {
    this.render(id, true);
  }

  async stop(id: string): Promise<void> {
    const page = this.pages.get(id);
    page?.wrap.querySelector("iframe")?.remove();
    this.emit({ label: label(id), type: "finished", url: page?.url });
  }

  async close(id: string): Promise<void> {
    this.pages.get(id)?.wrap.remove();
    this.pages.delete(id);
  }

  async setBounds(): Promise<void> {
    /* iframes fill the anchor with CSS */
  }

  async setVisible(id: string, visible: boolean): Promise<void> {
    const page = this.pages.get(id);
    if (page) page.wrap.classList.toggle("is-hidden", !visible);
  }

  async setZoom(id: string, zoom: number): Promise<void> {
    const page = this.pages.get(id);
    if (page) page.wrap.style.setProperty("--demo-zoom", String(zoom));
  }

  async find(id: string, text: string, forward: boolean): Promise<void> {
    try {
      const frame = this.pages.get(id)?.wrap.querySelector("iframe");
      const win = frame?.contentWindow as (Window & { find?: (s: string) => boolean }) | null;
      win?.find?.(text);
      void forward;
    } catch {
      /* cross-origin: nothing we can do in the demo */
    }
  }

  async applyStyle(id: string, tag: string, css: string | null): Promise<void> {
    try {
      const doc = this.pages.get(id)?.wrap.querySelector("iframe")?.contentDocument;
      if (!doc) return;
      const selector = `style[data-see="${tag}"]`;
      doc.querySelector(selector)?.remove();
      if (css) {
        const style = doc.createElement("style");
        style.dataset.see = tag;
        style.textContent = css;
        doc.documentElement.appendChild(style);
      }
    } catch {
      /* cross-origin */
    }
  }

  async devtools(): Promise<void> {
    /* not available in the demo */
  }

  async print(id: string): Promise<void> {
    try {
      (this.pages.get(id)?.wrap.querySelector("iframe")?.contentWindow as Window | null)?.print();
    } catch {
      /* cross-origin */
    }
  }

  async readStore(): Promise<Record<string, unknown>> {
    try {
      return JSON.parse(localStorage.getItem("seebrowser.store") ?? "{}");
    } catch {
      return {};
    }
  }

  async writeStore(data: Record<string, unknown>): Promise<void> {
    try {
      localStorage.setItem("seebrowser.store", JSON.stringify(data));
    } catch {
      /* quota or private mode */
    }
  }

  async openExternal(target: string): Promise<void> {
    window.open(target, "_blank", "noopener,noreferrer");
  }

  /**
   * Browser demo: DuckDuckGo's Instant Answer API is JSONP-capable, so the
   * same "quick results" page works without Rust (fewer hits, still real).
   */
  quickSearch(query: string, _engine?: string, lang?: string): Promise<SearchHit[]> {
    return new Promise((resolve, reject) => {
      const cb = `__ddg_${Math.random().toString(36).slice(2)}`;
      const win = window as unknown as Record<string, unknown>;
      const script = document.createElement("script");
      let done = false;
      const finish = (fn: () => void) => {
        if (done) return;
        done = true;
        window.clearTimeout(timer);
        script.remove();
        delete win[cb];
        fn();
      };
      const timer = window.setTimeout(() => finish(() => reject(new Error("timeout"))), 4500);
      win[cb] = (data: {
        AbstractText?: string;
        AbstractURL?: string;
        Heading?: string;
        RelatedTopics?: { Text?: string; FirstURL?: string; Topics?: { Text?: string; FirstURL?: string }[] }[];
      }) => {
        const hits: SearchHit[] = [];
        if (data.AbstractText && data.AbstractURL) {
          hits.push({
            title: data.Heading || data.AbstractURL,
            url: data.AbstractURL,
            snippet: data.AbstractText,
            source: "DuckDuckGo",
          });
        }
        const topics = (data.RelatedTopics ?? []).flatMap((item) => (item.Topics ? item.Topics : [item]));
        for (const topic of topics) {
          if (hits.length >= 15) break;
          if (!topic.FirstURL || !topic.Text) continue;
          const [head, ...rest] = topic.Text.split(" - ");
          hits.push({
            title: head,
            url: topic.FirstURL,
            snippet: rest.join(" - "),
            source: "DuckDuckGo",
          });
        }
        finish(() => (hits.length ? resolve(hits) : reject(new Error("no-results"))));
      };
      script.src = `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1&t=seebrowser&callback=${cb}&kl=${lang ?? "en"}-${lang === "fa" ? "fa" : "us"}`;
      script.onerror = () => finish(() => reject(new Error("network")));
      document.head.appendChild(script);
    });
  }

  async engineInfo(): Promise<EngineInfo> {
    return {
      engine: "Web demo · iframe",
      servoAvailable: false,
      servoNote: "",
      version: "2.0.0",
      os: "web",
      arch: "—",
      portable: false,
    };
  }

  async windowAction(action: "minimize" | "maximize" | "close" | "fullscreen"): Promise<void> {
    if (action !== "fullscreen") return;
    if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
    else await document.documentElement.requestFullscreen().catch(() => {});
  }

  /* ---------------------------- rendering ---------------------------- */

  private render(id: string, loading: boolean): void {
    const page = this.pages.get(id);
    if (!page) return;
    const url = page.url;
    const host = hostOf(url);
    const canBack = page.index > 0;
    const canForward = page.index < page.stack.length - 1;

    this.emit({ label: label(id), type: "navigate", url, canGoBack: canBack, canGoForward: canForward });
    if (loading) this.emit({ label: label(id), type: "loading", url });
    // Show the search phrase (or the host) until the page reports its own title.
    this.emit({ label: label(id), type: "title", title: searchUrlQuery(url) ?? (host || url) });

    const blocked = refusesFraming(url) && !page.forced.has(url);
    page.wrap.innerHTML = `
      <div class="demo-bar">
        <span class="demo-chip">${icon("globe")}<span>${t("demoBadge")}</span></span>
        <span class="demo-host" dir="ltr">${host}</span>
        <span class="demo-spacer"></span>
        <button class="demo-btn" data-demo="external">${icon("external")}<span>${t("openExternal")}</span></button>
      </div>
      <div class="demo-body">${blocked ? this.wall(url) : ""}</div>`;

    page.wrap.querySelectorAll<HTMLElement>("[data-demo]").forEach((btn) =>
      btn.addEventListener("click", () => {
        if (btn.dataset.demo === "external") void this.openExternal(url);
      }),
    );

    if (blocked) {
      page.wrap.querySelectorAll<HTMLElement>("[data-wall]").forEach((btn) =>
        btn.addEventListener("click", () => {
          const action = btn.dataset.wall;
          if (action === "external") void this.openExternal(url);
          else if (action === "frame") {
            page.forced.add(url);
            this.render(id, false);
          } else if (action === "ddg") {
            const q = new URL(url).searchParams.get("q") ?? "";
            const target = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(q)}`;
            void this.navigate(id, target);
          }
        }),
      );
      this.emit({ label: label(id), type: "finished", url });
      return;
    }

    const frame = document.createElement("iframe");
    frame.className = "demo-frame";
    frame.setAttribute("referrerpolicy", "no-referrer");
    frame.setAttribute("allow", "clipboard-read; clipboard-write; fullscreen");
    frame.src = embeddable(url);
    frame.addEventListener("load", () => {
      this.emit({ label: label(id), type: "finished", url });
      // Same-origin frames can tell us the real title.
      try {
        const title = frame.contentDocument?.title;
        if (title) this.emit({ label: label(id), type: "title", title });
      } catch {
        /* cross-origin */
      }
    });
    page.wrap.querySelector(".demo-body")?.appendChild(frame);
  }

  private wall(url: string): string {
    let query = "";
    try {
      const u = new URL(url);
      if (u.pathname === "/search") query = u.searchParams.get("q") ?? "";
    } catch {
      /* not a URL */
    }
    const demoUrl = query ? `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}` : undefined;
    return wallMarkup({ url, query: query || undefined, demoUrl });
  }
}

export const host: BrowserHost = isTauri ? new TauriHost() : new DemoHost();
export const isDemo = host.kind === "demo";
/** True inside the Tauri desktop app (native webviews, updater, window controls). */
export const isTauriHost = isTauri;
