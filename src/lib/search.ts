// Google-connected search helpers.
//
// Suggestions come from Google's autocomplete endpoint over JSONP (a plain
// <script> tag — no CORS needed, and it works inside the Tauri webview as well
// as in a normal browser). If Google is unreachable we quietly fall back to
// DuckDuckGo's CORS-enabled endpoint; if that fails too, callers keep their
// local (history / bookmarks / open tabs) suggestions.
import type { Lang } from "./types";

type GoogleAcWindow = Window & {
  google?: { ac?: { h?: (data: unknown) => void } };
};

const cache = new Map<string, string[]>();

function remember(key: string, value: string[]): string[] {
  cache.set(key, value);
  if (cache.size > 60) cache.delete(cache.keys().next().value as string);
  return value;
}

function parseGoogleSuggest(data: unknown): string[] {
  if (!Array.isArray(data)) return [];
  const list = data[1];
  if (!Array.isArray(list)) return [];
  return list
    .map((item) => (Array.isArray(item) ? item[0] : item))
    .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
    .slice(0, 8);
}

export function googleSuggest(query: string, lang: Lang): Promise<string[]> {
  const key = `${lang}:${query}`;
  const cached = cache.get(key);
  if (cached) return Promise.resolve(cached);
  if (typeof document === "undefined") return Promise.resolve([]);

  return new Promise((resolve) => {
    const win = window as GoogleAcWindow;
    const script = document.createElement("script");
    script.async = true;
    let settled = false;

    const finish = (out: string[]) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      script.remove();
      if (win.google?.ac) win.google.ac.h = undefined;
      resolve(out.length ? remember(key, out) : out);
    };

    const timer = window.setTimeout(() => finish([]), 1200);
    win.google = win.google ?? {};
    win.google.ac = win.google.ac ?? {};
    win.google.ac.h = (data: unknown) => finish(parseGoogleSuggest(data));

    script.onerror = () => finish([]);
    const params = new URLSearchParams({
      client: "youtube",
      hl: lang,
      gl: lang === "fa" ? "ir" : "us",
      q: query,
    });
    script.src = `https://suggestqueries.google.com/complete/search?${params.toString()}`;
    document.head.appendChild(script);
  });
}

/** CORS-friendly fallback used only when Google's JSONP is unavailable. */
async function duckSuggest(query: string): Promise<string[]> {
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 1200);
    const res = await fetch(`https://duckduckgo.com/ac/?q=${encodeURIComponent(query)}&type=list`, {
      signal: controller.signal,
    });
    window.clearTimeout(timer);
    if (!res.ok) return [];
    const data = (await res.json()) as { phrase?: string }[] | [string, string[]];
    if (Array.isArray(data) && Array.isArray(data[1])) return (data[1] as string[]).slice(0, 8);
    return (data as { phrase?: string }[])
      .map((item) => item.phrase ?? "")
      .filter(Boolean)
      .slice(0, 8);
  } catch {
    return [];
  }
}

export async function remoteSuggestions(query: string, lang: Lang): Promise<string[]> {
  const clean = query.trim();
  if (!clean || clean.length > 120) return [];
  const google = await googleSuggest(clean, lang);
  if (google.length) return google;
  return duckSuggest(clean);
}

/* --------------------------- Google branding --------------------------- */

/** The Google wordmark, coloured per letter (no external assets needed). */
export function googleWordmark(className = ""): string {
  const letters: [string, string][] = [
    ["G", "#4285f4"],
    ["o", "#ea4335"],
    ["o", "#fbbc05"],
    ["g", "#4285f4"],
    ["l", "#34a853"],
    ["e", "#ea4335"],
  ];
  return `<span class="google-word ${className}" dir="ltr" aria-label="Google">${letters
    .map(([letter, color]) => `<b style="color:${color}">${letter}</b>`)
    .join("")}</span>`;
}

/** Compact “G” glyph used inside chips and lists. */
export function googleGlyph(): string {
  return `<svg class="google-glyph" viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#4285f4" d="M45.1 24.5c0-1.6-.1-2.8-.4-4.1H24v7.8h12.1c-.2 2-1.6 5-4.5 7l-.1.3 6.6 5.1.5.1c4.2-3.9 6.5-9.6 6.5-16.2Z"/>
    <path fill="#34a853" d="M24 46c5.9 0 10.9-2 14.5-5.3l-6.9-5.4c-1.9 1.3-4.4 2.2-7.6 2.2-5.8 0-10.7-3.8-12.5-9.1l-.3.1-6.9 5.3-.1.3C7.9 41 15.3 46 24 46Z"/>
    <path fill="#fbbc05" d="M11.5 28.4A13.6 13.6 0 0 1 10.7 24c0-1.5.3-3 .7-4.4v-.3L4.4 13.9l-.2.1A22.2 22.2 0 0 0 1.8 24c0 3.6.9 7 2.4 10l7.3-5.6Z"/>
    <path fill="#ea4335" d="M24 10.5c4.1 0 6.9 1.8 8.5 3.3l6.2-6C34.8 4.1 29.9 2 24 2 15.3 2 7.9 7 4.2 14l7.2 5.6C13.3 14.3 18.2 10.5 24 10.5Z"/>
  </svg>`;
}
