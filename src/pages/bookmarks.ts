// Bookmarks: searchable list with inline delete.
import { icon } from "../lib/dom";
import { t } from "../lib/i18n";
import { store } from "../lib/store";
import { navigate, openTab } from "../lib/state";
import { favicon } from "../lib/dom";
import { escapeHtml, hostOf, prettyUrl } from "../lib/util";
import type { Tab } from "../lib/types";
import { bus } from "../lib/bus";

export function renderBookmarks(root: HTMLElement, tab: Tab): void {
  root.innerHTML = `
  <div class="pg">
    <div class="pg-head">
      <div class="pg-titles">
        <h1 class="pg-title">${icon("bookmark")}<span>${escapeHtml(t("bookmarks"))}</span></h1>
        <div class="pg-sub">${escapeHtml(String(store.bookmarks.length))}</div>
      </div>
      <span class="spacer"></span>
      <div class="field pg-search">
        ${icon("search", "sm")}
        <input id="bm-search" placeholder="${escapeHtml(t("searchBookmarks"))}" />
      </div>
    </div>
    <div class="list-wrap" id="bm-list"></div>
  </div>`;

  const list = root.querySelector<HTMLElement>("#bm-list");
  const search = root.querySelector<HTMLInputElement>("#bm-search");

  const draw = (query = "") => {
    if (!list) return;
    const needle = query.trim().toLowerCase();
    const entries = store.bookmarks.filter(
      (bookmark) => !needle || `${bookmark.title} ${bookmark.url}`.toLowerCase().includes(needle),
    );
    if (!entries.length) {
      list.innerHTML = `<div class="empty">${icon("bookmark")}<span>${escapeHtml(t("noBookmarks"))}</span></div>`;
      return;
    }
    list.innerHTML = entries
      .map(
        (bookmark) => `
      <div class="list-row" data-url="${escapeHtml(bookmark.url)}">
        ${favicon(bookmark.url, bookmark.title)}
        <span class="list-main">
          <span class="list-title">${escapeHtml(bookmark.title || prettyUrl(bookmark.url))}</span>
          <span class="list-url">${escapeHtml(hostOf(bookmark.url))}</span>
        </span>
        <button class="icon-btn list-del" data-del="${escapeHtml(bookmark.url)}" title="${escapeHtml(t("delete"))}">${icon(
          "trash",
          "sm",
        )}</button>
      </div>`,
      )
      .join("");

    list.querySelectorAll<HTMLElement>(".list-row").forEach((row) =>
      row.addEventListener("click", (event) => {
        const url = row.dataset.url ?? "";
        const del = (event.target as HTMLElement).closest<HTMLElement>("[data-del]");
        if (del) {
          event.stopPropagation();
          store.removeBookmark(url);
          bus.emit("settings", undefined);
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
}
