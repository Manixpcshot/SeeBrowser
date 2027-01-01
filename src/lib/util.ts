// Small, dependency-free helpers shared across the UI.

export const INTERNAL_SCHEME = "see://";

export const uid = (): string =>
  Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);

export const clamp = (n: number, min: number, max: number) =>
  Math.min(max, Math.max(min, n));

export function escapeHtml(input: string): string {
  return input.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string,
  );
}

/** `#2dd4bf` → `45 212 191` (for `rgb(var(--accent-rgb) / .2)`) */
export function hexToRgbTriplet(hex: string): string {
  let h = hex.replace("#", "").trim();
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  if (!/^[0-9a-f]{6}$/i.test(h)) return "45 212 191";
  const n = parseInt(h, 16);
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
}

export function isInternal(url: string): boolean {
  return url.startsWith(INTERNAL_SCHEME);
}

/** In-app quick-results page for a query. */
export const resultsUrl = (query: string): string => `see://results?q=${encodeURIComponent(query.trim())}`;

/** The `q=` value of an internal url (`see://results?q=rust` → `rust`). */
export function queryOfUrl(url: string): string {
  const index = url.indexOf("?");
  if (index < 0) return "";
  return new URLSearchParams(url.slice(index + 1)).get("q") ?? "";
}

/** `see://settings/appearance` → `settings` */
export function internalPageOf(url: string): string {
  return url.replace(INTERNAL_SCHEME, "").split(/[/?#]/)[0] || "newtab";
}

const SEARCH_HOSTS = ["google.", "bing.com", "duckduckgo.com", "search.brave.com", "brave.com"];

/** The query of a search-results URL, or null when it isn't one. */
export function searchUrlQuery(url: string): string | null {
  const host = hostOf(url);
  if (!host || !SEARCH_HOSTS.some((h) => host === h.replace(/\.$/, "") || host.includes(h))) return null;
  const query = searchQueryOf(url);
  return query ? query : null;
}

export function searchQueryOf(url: string): string {
  try {
    return new URL(url).searchParams.get("q") ?? "";
  } catch {
    return "";
  }
}

let lastUrl = "";
const URL_RE = /^[a-z0-9][a-z0-9+.-]*:\/\//i;
const SCHEME_RE = /^(https?|file|about|data|view-source|mailto):/i;
const HOST_RE =
  /^(localhost(:\d{1,5})?|(\d{1,3}\.){3}\d{1,3}(:\d{1,5})?|(\[[0-9a-f:]+\])(:\d{1,5})?|[^\s/?#]+\.[a-z]{2,}(:\d{1,5})?)([/?#].*)?$/i;

/** Does this look like an address rather than a search term? */
export function looksLikeUrl(input: string): boolean {
  const value = input.trim();
  if (!value || /\s/.test(value)) return false;
  if (URL_RE.test(value) || SCHEME_RE.test(value)) return true;
  return HOST_RE.test(value);
}

/** Turn whatever the user typed into a URL. Search terms keep the engine. */
export function normalizeUrl(raw: string, engineUrl: (q: string) => string): string {
  const input = raw.trim();
  if (!input) return `${INTERNAL_SCHEME}newtab`;
  if (isInternal(input)) return input;
  if (URL_RE.test(input)) return input;
  if (SCHEME_RE.test(input)) return input;
  // "github.com", "localhost:3000", "192.168.1.1", "example.com/x?y=1"
  if (HOST_RE.test(input) && !/\s/.test(input)) {
    return input.includes("://") ? input : `https://${input}`;
  }
  lastUrl = engineUrl(input);
  return lastUrl;
}

/** Display form: strips the scheme and a trailing slash. */
export function prettyUrl(url: string): string {
  if (isInternal(url)) return url.replace(INTERNAL_SCHEME, "see:");
  return url.replace(/^https?:\/\//i, "").replace(/\/$/, "");
}

export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

export function isSecure(url: string): boolean {
  return url.startsWith("https://");
}

export function faviconUrl(url: string, size = 64): string {
  const host = hostOf(url);
  if (!host) return "";
  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=${size}`;
}

/** First letter of a page, used for the favicon fallback chip. */
export function initialOf(url: string, title = ""): string {
  const host = hostOf(url);
  const source = (host || title || "?").replace(/^www\./, "");
  return (source[0] ?? "?").toUpperCase();
}

export function hashHue(input: string): number {
  let h = 0;
  for (let i = 0; i < input.length; i++) h = (h * 31 + input.charCodeAt(i)) % 360;
  return h;
}

export function debounce<A extends unknown[]>(fn: (...a: A) => void, ms: number) {
  let timer = 0;
  return (...args: A) => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => fn(...args), ms);
  };
}

export const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
export const modLabel = isMac ? "⌘" : "Ctrl";
export const modKey = (key: string) => (isMac ? `⌘${key}` : `Ctrl+${key}`);

export function fmtTime(ts: number, lang: "fa" | "en", clock24 = true): string {
  return new Date(ts).toLocaleTimeString(lang === "fa" ? "fa-IR" : "en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: !clock24,
  });
}

export function fmtDate(ts: number, lang: "fa" | "en"): string {
  return new Date(ts).toLocaleDateString(lang === "fa" ? "fa-IR" : "en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

export function dayKey(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

export function relativeTime(ts: number, lang: "fa" | "en"): string {
  const diff = Date.now() - ts;
  const min = Math.round(diff / 60000);
  const fa = lang === "fa";
  if (min < 1) return fa ? "همین حالا" : "just now";
  if (min < 60) return fa ? `${min} دقیقه پیش` : `${min} min ago`;
  const hours = Math.round(min / 60);
  if (hours < 24) return fa ? `${hours} ساعت پیش` : `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return fa ? `${days} روز پیش` : `${days} d ago`;
  return fmtDate(ts, lang);
}

/** Copy text, with a silent fallback for webviews without the async API. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
      return true;
    } catch {
      return false;
    }
  }
}

export function splitPath(path: string): string {
  return path.split(/[\\/]/).pop() || path;
}

export function greetingKey(): "morning" | "noon" | "evening" | "night" {
  const h = new Date().getHours();
  if (h < 5) return "night";
  if (h < 12) return "morning";
  if (h < 16) return "noon";
  if (h < 20) return "evening";
  return "night";
}
