// Context menus and the main menu — one floating surface at a time.
import { icon, placePopover } from "../lib/dom";
import { escapeHtml } from "../lib/util";
import { popLayer, pushLayer } from "./layers";

export interface MenuEntry {
  label?: string;
  icon?: string;
  shortcut?: string;
  danger?: boolean;
  checked?: boolean;
  disabled?: boolean;
  separator?: boolean;
  action?: () => void;
}

let menu: HTMLElement | null = null;
let dismiss: (() => void) | null = null;
let pushedLayer = false;

export function closeMenu(): void {
  dismiss?.();
}

export function openMenu(anchor: HTMLElement | DOMRect, entries: MenuEntry[], opts: { align?: "start" | "end" } = {}): void {
  closeMenu();
  const el = document.createElement("div");
  el.className = "popover menu";
  el.setAttribute("role", "menu");
  el.innerHTML = entries
    .map((entry) => {
      if (entry.separator) return `<div class="menu-sep"></div>`;
      return `<button class="menu-item${entry.danger ? " danger" : ""}${entry.disabled ? " is-disabled" : ""}" ${
        entry.disabled ? "disabled" : ""
      }>
        ${entry.checked ? `<span class="menu-check">${icon("check", "xs")}</span>` : ""}
        ${entry.icon ? icon(entry.icon) : ""}
        <span class="mi-label">${escapeHtml(entry.label ?? "")}</span>
        ${entry.shortcut ? `<span class="mi-sc">${escapeHtml(entry.shortcut)}</span>` : ""}
      </button>`;
    })
    .join("");

  document.getElementById("overlays")?.appendChild(el);
  const rect = anchor instanceof HTMLElement ? anchor.getBoundingClientRect() : anchor;
  placePopover(el, rect, { align: opts.align ?? "start" });
  el.classList.add("is-open");
  menu = el;
  pushLayer();
  pushedLayer = true;

  const buttons = Array.from(el.querySelectorAll<HTMLButtonElement>(".menu-item"));
  buttons.forEach((button, index) => {
    const entry = entries[index];
    button.addEventListener("click", () => {
      closeMenu();
      entry.action?.();
    });
  });

  let active = -1;
  const highlight = (next: number) => {
    active = (next + buttons.length) % buttons.length;
    buttons.forEach((button, index) => button.classList.toggle("is-active", index === active));
  };

  const onKey = (event: KeyboardEvent) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      highlight(active + 1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      highlight(active - 1);
    } else if (event.key === "Enter" && active >= 0) {
      event.preventDefault();
      buttons[active]?.click();
    } else if (event.key === "Escape") {
      closeMenu();
    }
  };
  const onDown = (event: MouseEvent) => {
    const target = event.target as Node | null;
    if (target && !el.contains(target)) closeMenu();
  };
  document.addEventListener("keydown", onKey);
  document.addEventListener("mousedown", onDown, true);

  dismiss = () => {
    document.removeEventListener("keydown", onKey);
    document.removeEventListener("mousedown", onDown, true);
    el.remove();
    menu = null;
    dismiss = null;
    if (pushedLayer) {
      pushedLayer = false;
      popLayer();
    }
  };
  requestAnimationFrame(() => buttons[0]?.focus());
}

export const menuOpen = (): boolean => !!menu;
