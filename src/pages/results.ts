// `see://results?q=…` — search results rendered by SeeBrowser itself.
//
// Google's results page is a JavaScript app that refuses to be framed, and on a
// slow or filtered network a native webview can sit blank forever. This page
// asks Rust for the plain-HTML results of DuckDuckGo / Mojeek and renders them
// instantly, so a search always produces something readable.
import { favicon, icon } from "../lib/dom";
import { host } from "../lib/host";
import { i18n, t } from "../lib/i18n";
import { navigate, openTab } from "../lib/state";
import type { SearchHit, Tab } from "../lib/types";
import { escapeHtml, hostOf, prettyUrl, queryOfUrl } from "../lib/util";

let requestId = 0;

export function disposeResults(): void {
  requestId += 1;
}

export function renderResults(root: HTMLElement, tab: Tab): void {
  const query = queryOfUrl(tab.url);
  const mine = ++requestId;

  if (!query) {
    root.innerHTML = `<div class="pg"><div class="empty">${icon("search")}<span>${escapeHtml(
      t("resultsEmptyHint"),
    )}</span></div></div>`;
    return;
  }

  root.innerHTML = `
  <div class="pg res-page">
    <div class="pg-head">
      <div class="pg-titles">
        <h1 class="pg-title">${icon("sparkles")}<span>${escapeHtml(t("resultsFor", { query }))}</span></h1>
        <div class="pg-sub" id="res-sub">${escapeHtml(t("resultsLoading"))}</div>
      </div>
      <span class="spacer"></span>
      <button class="btn ghost sm" id="res-again">${icon("reload", "xs")}<span>${escapeHtml(t("retry"))}</span></button>
      <button class="btn ghost sm" id="res-google">${icon("external", "xs")}<span>${escapeHtml(
        t("resultsOpenGoogle"),
      )}</span></button>
      <button class="btn ghost sm" id="res-ddg">${icon("external", "xs")}<span>${escapeHtml(t("resultsOpenDdg"))}</span></button>
    </div>
    <div class="list-wrap" id="res-list">
      ${Array.from({ length: 6 })
        .map(
          () =>
            `<div class="list-row is-skel"><span class="skel-ic"></span><span class="list-main"><span class="skel-line"></span><span class="skel-line short"></span></span></div>`,
        )
        .join("")}
    </div>
  </div>`;

  const list = root.querySelector<HTMLElement>("#res-list");
  const sub = root.querySelector<HTMLElement>("#res-sub");

  root.querySelector("#res-google")?.addEventListener("click", () => {
    navigate(tab, `https://www.google.com/search?q=${encodeURIComponent(query)}`);
  });
  root.querySelector("#res-ddg")?.addEventListener("click", () => {
    navigate(tab, `https://duckduckgo.com/?q=${encodeURIComponent(query)}`);
  });
  root.querySelector("#res-again")?.addEventListener("click", () => {
    disposeResults();
    renderResults(root, tab);
  });

  const paint = (hits: SearchHit[]) => {
    if (!list || mine !== requestId) return;
    list.innerHTML = hits
      .map(
        (hit) => `
      <div class="list-row res-row" data-url="${escapeHtml(hit.url)}" title="${escapeHtml(hit.url)}">
        ${favicon(hit.url, hit.title)}
        <span class="list-main">
          <span class="list-title">${escapeHtml(hit.title)}</span>
          <span class="list-url" dir="ltr">${escapeHtml(prettyUrl(hit.url) || hostOf(hit.url))}</span>
          ${hit.snippet ? `<span class="res-snippet">${escapeHtml(hit.snippet)}</span>` : ""}
        </span>
      </div>`,
      )
      .join("");
    list.querySelectorAll<HTMLElement>(".res-row").forEach((row) =>
      row.addEventListener("click", (event) => {
        const url = row.dataset.url;
        if (!url) return;
        if (event.ctrlKey || event.metaKey) openTab(url);
        else navigate(tab, url);
      }),
    );
    if (sub) {
      const sources = Array.from(new Set(hits.map((hit) => hit.source))).join(" · ");
      sub.textContent = t("resultsSource", { source: sources || "DuckDuckGo" });
    }
  };

  const fail = (reason: string) => {
    if (!list || mine !== requestId) return;
    list.innerHTML = `<div class="empty">${icon("alert")}<span>${escapeHtml(
      t("resultsError", { error: reason }),
    )}</span><span class="empty-sub">${escapeHtml(t("resultsErrorHint"))}</span></div>`;
    if (sub) sub.textContent = t("resultsEmpty");
  };

  void host
    .quickSearch(query, undefined, i18n.lang)
    .then((hits) => {
      if (mine !== requestId) return;
      if (!hits.length) fail(t("resultsEmpty"));
      else paint(hits);
    })
    .catch((error: unknown) => {
      if (mine !== requestId) return;
      const reason = error instanceof Error ? error.message : String(error);
      fail(reason || t("resultsEmpty"));
    });
}
