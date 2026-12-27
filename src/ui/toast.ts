// Toasts: short, quiet confirmations at the bottom of the window.
import { icon } from "../lib/dom";

let container: HTMLElement | null = null;

function host(): HTMLElement {
  if (container && container.isConnected) return container;
  container = document.createElement("div");
  container.className = "toasts";
  document.getElementById("overlays")?.appendChild(container);
  return container;
}

export function toast(message: string, iconName = "check", ms = 2200): void {
  const el = document.createElement("div");
  el.className = "toast";
  el.innerHTML = `${icon(iconName)}<span></span>`;
  const label = el.querySelector("span");
  if (label) label.textContent = message;
  host().appendChild(el);
  window.setTimeout(() => {
    el.classList.add("is-out");
    window.setTimeout(() => el.remove(), 260);
  }, ms);
}
