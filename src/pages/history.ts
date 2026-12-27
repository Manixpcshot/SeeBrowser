// History: grouped by day, searchable, with single-entry delete.
import { icon } from "../lib/dom";
import { i18n, t } from "../lib/i18n";
import { store } from "../lib/store";
import { navigate, openTab } from "../lib/state";
import { favicon } from "../lib/dom";
import { dayKey, escapeHtml, fmtTime, hostOf, prettyUrl } from "../lib/util";
import type { Tab } from "../lib/types";

export function renderHistory(root: HTMLElement, tab: Tab): void {
  root.innerHTML = `
  <div class="pg">
    <div class="pg-head">
      <div class="pg-titles">
        <h1 class="pg-title">${icon("history")}<span>${escapeHtml(t("history"))}</span></h1>
        <div class="pg-sub">${escapeHtml(t("visits", { n: store.history.length }))}</div>
      </div>
      <span class="spacer"></span>
      <div class="field pg-search">
        ${icon("search", "sm")}
        <input id="hist-search" placeholder="${escapeHtml(t("searchHistory"))}" />
      </div>
      <button class="btn sm danger" id="hist-clear">${escapeHtml(t("clearHistory"))}</button>
    </div>
    <div class="list-wrap" id="hist-list"></div>
  </div>`;

  const list = root.querySelector<HTMLElement>("#hist-list");
  const search = root.querySelector<HTMLInputElement>("#hist-search");

  const dayLabel = (time: number): string => {
    const today = dayKey(Date.now());
    const yesterday = dayKey(Date.now() - 86400000);
    const key = dayKey(time);
    if (key === today) return t("today");
    if (key === yesterday) return t("yesterday");
    return new Date(time).toLocaleDateString(i18n.locale, { weekday: "long", day: "numeric", month: "long" });
  };

  const draw = (query = "") => {
    if (!list) return;
    const needle = query.trim().toLowerCase();
    const entries = store.history.filter((entry) => !needle || `${entry.title} ${entry.url}`.toLowerCase().includes(needle));
    if (!entries.length) {
      list.innerHTML = `<div class="empty">${icon("history")}<span>${escapeHtml(t("noHistory"))}</span></div>`;
      return;
    }
    let lastDay = "";
    list.innerHTML = entries
      .map((entry) => {
        const day = dayLabel(entry.time);
        const header = day !== lastDay ? `<div class="day-h">${escapeHtml(day)}</div>` : "";
        lastDay = day;
        return `${header}
        <div class="list-row" data-url="${escapeHtml(entry.url)}">
          ${favicon(entry.url, entry.title)}
          <span class="list-main">
            <span class="list-title">${escapeHtml(entry.title || prettyUrl(entry.url))}</span>
            <span class="list-url">${escapeHtml(hostOf(entry.url) + prettyPath(entry.url))}</span>
          </span>
          <span class="list-meta">${escapeHtml(fmtTime(entry.time, i18n.lang, true))}</span>
          <button class="icon-btn list-del" data-del="${escapeHtml(entry.url)}" title="${escapeHtml(t("deleteEntry"))}">${icon(
            "trash",
            "sm",
          )}</button>
        </div>`;
      })
      .join("");

    list.querySelectorAll<HTMLElement>(".list-row").forEach((row) =>
      row.addEventListener("click", (event) => {
        const url = row.dataset.url ?? "";
        const del = (event.target as HTMLElement).closest<HTMLElement>("[data-del]");
        if (del) {
          event.stopPropagation();
          store.removeHistory(url);
          draw(search?.value ?? "");
          return;
        }
        if (event.ctrlKey || event.metaKey) openTab(url);
        else navigate(tab, url);
      }),
    );
  };

  draw();
  search?.addEventListener("input", () => draw(search.value));
  root.querySelector("#hist-clear")?.addEventListener("click", () => {
    if (!window.confirm(t("clearHistory"))) return;
    store.clearHistory();
    draw();
  });
}

function prettyPath(url: string): string {
  try {
    const parsed = new URL(url);
    return parsed.pathname === "/" ? "" : parsed.pathname;
  } catch {
    return "";
  }
}
