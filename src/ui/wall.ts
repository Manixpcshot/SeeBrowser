// The "wall" is what the web demo shows instead of a page that refuses to be
// embedded (Google search, GitHub, X, …). It is a real, designed page — not an
// error dump — and offers a way forward instead of a dead end.
import { escapeHtml, hostOf, prettyUrl } from "../lib/util";
import { icon } from "../lib/dom";
import { t } from "../lib/i18n";
import { favicon } from "../lib/dom";

export interface WallContext {
  url: string;
  /** the search term, when the wall stands in for a search results page */
  query?: string;
  /** demo fallback URL (embeddable results page) */
  demoUrl?: string;
}

export function wallMarkup(ctx: WallContext): string {
  const host = hostOf(ctx.url) || prettyUrl(ctx.url);
  const isSearch = !!ctx.query;
  const title = isSearch ? t("wallSearchTitle") : t("wallTitle");
  const text = isSearch
    ? t("wallSearchText")
    : t("wallText", { host });

  return `
  <div class="wall">
    <div class="wall-glow" aria-hidden="true"></div>
    <div class="wall-card">
      <div class="wall-top">
        ${favicon(ctx.url, host, "wall-fav")}
        <span class="wall-host" dir="ltr">${escapeHtml(host)}</span>
      </div>
      ${isSearch ? `<div class="wall-query" dir="auto">${escapeHtml(ctx.query ?? "")}</div>` : ""}
      <h1 class="wall-title">${escapeHtml(title)}</h1>
      <p class="wall-text">${escapeHtml(text)}</p>
      <div class="wall-actions">
        <button class="btn primary" data-wall="external">${icon("external")}<span>${escapeHtml(t("wallOpenReal"))}</span></button>
        ${ctx.demoUrl ? `<button class="btn" data-wall="ddg">${icon("search")}<span>${escapeHtml(t("wallDdg"))}</span></button>` : ""}
        <button class="btn ghost" data-wall="frame">${escapeHtml(t("wallTryFrame"))}</button>
      </div>
      <div class="wall-url" dir="ltr">${escapeHtml(prettyUrl(ctx.url))}</div>
    </div>
  </div>`;
}
