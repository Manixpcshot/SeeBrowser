// A tiny floating-surface manager: one popover instance per "surface", always
// positioned next to its anchor and closed on an outside click or Escape.
import { placePopover, type PlaceOptions } from "../lib/dom";
import { popLayer, pushLayer } from "./layers";

const open = new Set<Popover>();

export class Popover {
  readonly el: HTMLElement;
  anchor: HTMLElement | null = null;
  private isOpen = false;
  private onClose?: () => void;

  constructor(className = "") {
    this.el = document.createElement("div");
    this.el.className = `popover ${className}`.trim();
    this.el.setAttribute("role", "dialog");
  }

  get opened(): boolean {
    return this.isOpen;
  }

  openWith(markup: string, anchor: HTMLElement, opts: PlaceOptions = {}, onClose?: () => void): void {
    const wasOpen = this.isOpen;
    this.onClose = onClose;
    this.anchor = anchor;
    if (!this.el.isConnected) document.getElementById("overlays")?.appendChild(this.el);
    this.el.innerHTML = markup;
    this.el.classList.add("is-open");
    const rect = anchor.getBoundingClientRect();
    placePopover(this.el, rect, opts);
    if (!wasOpen) {
      this.isOpen = true;
      open.add(this);
      pushLayer();
    }
  }

  close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.el.classList.remove("is-open");
    this.el.innerHTML = "";
    open.delete(this);
    this.onClose?.();
    this.el.remove();
    popLayer();
  }

  toggle(markup: string, anchor: HTMLElement, opts: PlaceOptions = {}, onClose?: () => void): void {
    if (this.isOpen) this.close();
    else this.openWith(markup, anchor, opts, onClose);
  }
}

export function closeAllPopovers(except?: Popover): void {
  for (const popover of Array.from(open)) if (popover !== except) popover.close();
}

export const anyPopoverOpen = (): boolean => open.size > 0;

let wired = false;
export function wirePopoverDismissal(): void {
  if (wired) return;
  wired = true;
  document.addEventListener(
    "mousedown",
    (event) => {
      const target = event.target as Node | null;
      if (!target) return;
      for (const popover of Array.from(open)) {
        if (popover.el.contains(target)) continue;
        if (popover.anchor && popover.anchor.contains(target)) continue;
        popover.close();
      }
    },
    true,
  );
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeAllPopovers();
  });
  window.addEventListener("resize", () => closeAllPopovers());
}
