// Tiny DOM helpers — the UI is rendered from template strings, so these keep
// the rendering code short and the event wiring explicit.
import { escapeHtml, faviconUrl, hashHue, initialOf } from "./util";

export const $ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document): T | null =>
  root.querySelector<T>(sel);

export const $$ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document): T[] =>
  Array.from(root.querySelectorAll<T>(sel));

/** Inline SVG reference to the sprite defined in index.html. */
export function icon(name: string, cls = ""): string {
  return `<svg class="ic ${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
}

export function setHtml(el: Element, markup: string): void {
  el.innerHTML = markup;
}

export function on<K extends keyof HTMLElementEventMap>(
  target: EventTarget | null,
  type: K,
  handler: (e: HTMLElementEventMap[K]) => void,
  opts?: AddEventListenerOptions,
): void {
  target?.addEventListener(type, handler as EventListener, opts);
}

/** Delegated listener: `delegate(root, ".tab", "click", …)`. */
export function delegate<K extends keyof HTMLElementEventMap>(
  root: EventTarget | null,
  selector: string,
  type: K,
  handler: (e: HTMLElementEventMap[K], matched: HTMLElement) => void,
): void {
  on(root, type, (e) => {
    const target = e.target as HTMLElement | null;
    const match = target?.closest<HTMLElement>(selector);
    if (match) handler(e, match);
  });
}

/** A favicon with a coloured letter avatar as the fallback. */
export function favicon(url: string, title = "", cls = ""): string {
  const src = faviconUrl(url);
  const letter = escapeHtml(initialOf(url, title));
  const hue = hashHue(url || title || "x");
  if (!src) return `<span class="fav ${cls}"><span class="fav-letter" style="--h:${hue}">${letter}</span></span>`;
  return `<span class="fav ${cls}"><span class="fav-letter" style="--h:${hue}">${letter}</span><img data-fav src="${escapeHtml(src)}" alt="" loading="lazy" decoding="async"></span>`;
}

/** Broken favicon requests must never show the browser's broken-image glyph. */
export function watchFaviconErrors(): void {
  document.addEventListener(
    "error",
    (e) => {
      const img = e.target as HTMLImageElement | null;
      if (img && img.tagName === "IMG" && img.dataset.fav !== undefined) img.classList.add("is-broken");
    },
    true,
  );
}

export interface PlaceOptions {
  /** Prefer the popover's inline-start edge to align with the anchor's. */
  align?: "start" | "end" | "center";
  gap?: number;
  /** Minimum width copied from the anchor. */
  matchWidth?: boolean;
  maxHeight?: number;
}

/** Position a floating element next to an anchor, staying inside the viewport. */
export function placePopover(el: HTMLElement, anchor: DOMRect, opts: PlaceOptions = {}): void {
  const gap = opts.gap ?? 8;
  const align = opts.align ?? "start";
  const margin = 10;
  const rtl = document.documentElement.dir === "rtl";
  const width = el.offsetWidth;
  const height = el.offsetHeight;
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  // The anchor's visual start edge depends on the writing direction.
  let left: number;
  if (opts.matchWidth) {
    left = anchor.left;
    el.style.width = `${Math.round(anchor.width)}px`;
    el.style.minWidth = `${Math.round(Math.min(240, anchor.width))}px`;
  } else if (align === "center") left = anchor.left + anchor.width / 2 - width / 2;
  else if (align === "end") left = rtl ? anchor.left : anchor.right - width;
  else left = rtl ? anchor.right - width : anchor.left;

  left = Math.min(Math.max(margin, left), vw - width - margin);

  let top = anchor.bottom + gap;
  if (top + height > vh - margin) {
    const above = anchor.top - gap - height;
    top = above > margin ? above : Math.max(margin, vh - height - margin);
  }

  el.style.left = `${Math.round(left)}px`;
  el.style.top = `${Math.round(top)}px`;
  el.style.maxHeight = opts.maxHeight ? `${opts.maxHeight}px` : "";
  el.style.visibility = "visible";
}

/** Opens a modal-ish overlay surface; returns a close function. */
export function openLayer(markup: string, cls = ""): { root: HTMLElement; close: () => void } {
  const host = document.getElementById("overlays");
  const root = document.createElement("div");
  root.className = `layer ${cls}`.trim();
  root.innerHTML = markup;
  host?.appendChild(root);
  requestAnimationFrame(() => root.classList.add("is-open"));
  const close = () => {
    root.classList.remove("is-open");
    window.setTimeout(() => root.remove(), 160);
  };
  return { root, close };
}

/** `scrollIntoView` with a guard (older webviews and jsdom lack it). */
export function ensureVisible(el: Element | null | undefined, block: ScrollLogicalPosition = "nearest"): void {
  const node = el as HTMLElement | null;
  if (node && typeof node.scrollIntoView === "function") {
    try {
      node.scrollIntoView({ block });
    } catch {
      /* ignore */
    }
  }
}

export function prefersReducedMotion(): boolean {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}
