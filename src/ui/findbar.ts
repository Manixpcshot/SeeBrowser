// Find in page — a small floating bar above the page area.
import { icon } from "../lib/dom";
import { host } from "../lib/host";
import { t } from "../lib/i18n";
import { activeTab } from "../lib/state";
import { escapeHtml } from "../lib/util";

let bar: HTMLElement | null = null;
let input: HTMLInputElement | null = null;
let timer = 0;

export function mountFindBar(): void {
  const view = document.getElementById("toolbar");
  if (!view) return;
  bar = document.createElement("div");
  bar.className = "findbar";
  bar.hidden = true;
  bar.innerHTML = `
    <input type="text" placeholder="${escapeHtml(t("findPlaceholder"))}" autocomplete="off" aria-label="${escapeHtml(
      t("findPlaceholder"),
    )}" />
    <span class="count"></span>
    <button class="icon-btn" data-act="prev" title="${escapeHtml(t("findPrev"))}">${icon("chevron-up", "sm flip")}</button>
    <button class="icon-btn" data-act="next" title="${escapeHtml(t("findNext"))}">${icon("chevron-down", "sm flip")}</button>
    <button class="icon-btn" data-act="close" title="${escapeHtml(t("findClose"))}">${icon("x", "sm")}</button>`;
  view.appendChild(bar);
  input = bar.querySelector("input");

  input?.addEventListener("input", () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => search(true), 160);
  });
  input?.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      search(!event.shiftKey);
    }
  });
  // Escape / Enter from any control inside the bar (buttons included).
  bar.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      closeFind();
    }
  });
  bar.querySelector('[data-act="next"]')?.addEventListener("click", () => search(true));
  bar.querySelector('[data-act="prev"]')?.addEventListener("click", () => search(false));
  bar.querySelector('[data-act="close"]')?.addEventListener("click", closeFind);
}

function search(forward: boolean): void {
  const tab = activeTab();
  const value = input?.value ?? "";
  if (!tab || tab.kind !== "web" || !value) return;
  void host.find(tab.id, value, forward).catch(() => {});
}

export function openFind(): void {
  if (!bar) return;
  const tab = activeTab();
  if (!tab || tab.kind !== "web") return;
  bar.hidden = false;
  bar.removeAttribute("aria-hidden");
  input?.focus();
  input?.select();
}

export function closeFind(): void {
  if (!bar) return;
  bar.hidden = true;
  bar.setAttribute("aria-hidden", "true");
  input?.blur();
  if (input) input.value = "";
  clearTimeout(timer);
}

export const findOpen = (): boolean => !!bar && !bar.hidden;

export function toggleFind(): void {
  if (findOpen()) closeFind();
  else openFind();
}
