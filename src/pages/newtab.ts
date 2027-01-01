// The new tab page: greeting + clock, a Google-connected search field with live
// suggestions, editable shortcuts and recent pages.
import { favicon, icon } from "../lib/dom";
import { isDemo } from "../lib/host";
import { i18n, t } from "../lib/i18n";
import { googleGlyph, remoteSuggestions } from "../lib/search";
import { SEARCH_ENGINES, store } from "../lib/store";
import { navigate, openTab } from "../lib/state";
import { escapeHtml, greetingKey, hostOf, normalizeUrl, prettyUrl, relativeTime, resultsUrl } from "../lib/util";
import type { Tab } from "../lib/types";
import { openModal } from "../ui/modal";

let clockTimer = 0;

export function renderNewTab(root: HTMLElement, tab: Tab): void {
  window.clearInterval(clockTimer);

  const settings = store.settings;
  const engine = SEARCH_ENGINES[settings.searchEngine];
  const recent = store.history.slice(0, 5);

  root.innerHTML = `
  <div class="nt">
    <div class="nt-inner">
      <div class="nt-head">
        <span class="nt-greet">${escapeHtml(t(`greeting${cap(greetingKey())}` as "greetingMorning"))}</span>
        <div class="nt-clock" id="nt-clock"></div>
        <div class="nt-date" id="nt-date"></div>
      </div>

      ${
        tab.isPrivate
          ? `<div class="nt-private">${icon("incognito", "sm")}<span><b>${escapeHtml(t("privateTabTitle"))}</b> — ${escapeHtml(
              t("privateTabText"),
            )}</span></div>`
          : ""
      }

      <div class="nt-search-wrap">
        <form class="nt-search" id="nt-form" autocomplete="off">
          ${googleGlyph()}
          <input id="nt-input" type="text" spellcheck="false" autocomplete="off"
            placeholder="${escapeHtml(t("searchGoogle"))}" aria-label="${escapeHtml(t("searchGoogle"))}" />
          <button type="button" class="nt-lucky" id="nt-quick" title="${escapeHtml(t("quickResultsHint"))}">${icon(
            "sparkles",
            "xs",
          )}<span>${escapeHtml(t("quickResults"))}</span></button>
          <button type="button" class="nt-lucky" id="nt-lucky">${icon("external", "xs")}<span>${escapeHtml(
            t("feelingLucky"),
          )}</span></button>
        </form>
        <div class="nt-suggest" id="nt-suggest" hidden></div>
      </div>

      <section class="nt-section">
        <div class="nt-section-h">
          <span>${escapeHtml(t("speedDial"))}</span>
          <span class="spacer"></span>
          <button class="link-btn" id="nt-add">${icon("plus", "xs")}<span>${escapeHtml(t("addShortcut"))}</span></button>
        </div>
        <div class="nt-dial">
          ${settings.speedDial
            .map(
              (item, index) => `
            <button class="nt-tile" data-url="${escapeHtml(item.url)}" data-index="${index}" title="${escapeHtml(item.url)}">
              <span class="nt-tile-del" data-del="${index}" title="${escapeHtml(t("removeShortcut"))}">${icon("x", "xs")}</span>
              ${favicon(item.url, item.title, "xl")}
              <span class="nt-tile-label">${escapeHtml(item.title || hostOf(item.url))}</span>
            </button>`,
            )
            .join("")}
        </div>
      </section>

      <section class="nt-section">
        <div class="nt-section-h"><span>${escapeHtml(t("recentPages"))}</span></div>
        <div class="nt-list">
          ${
            recent.length
              ? recent
                  .map(
                    (entry) => `
              <button class="nt-row" data-url="${escapeHtml(entry.url)}">
                ${favicon(entry.url, entry.title)}
                <span class="nt-row-main">
                  <span class="nt-row-title">${escapeHtml(entry.title || prettyUrl(entry.url))}</span>
                  <span class="nt-row-host" dir="ltr">${escapeHtml(hostOf(entry.url))}</span>
                </span>
                <span class="nt-row-time">${escapeHtml(relativeTime(entry.time, i18n.lang))}</span>
              </button>`,
                  )
                  .join("")
              : `<div class="empty">${icon("clock")}<span>${escapeHtml(t("noRecentPages"))}</span></div>`
          }
        </div>
      </section>

      ${
        isDemo
          ? `<div class="nt-note">${icon("info", "sm")}<span><b>${escapeHtml(t("demoHintTitle"))}</b> — ${escapeHtml(
              t("demoHintText"),
            )}</span></div>`
          : ""
      }
    </div>
  </div>`;

  const clockEl = root.querySelector<HTMLElement>("#nt-clock");
  const dateEl = root.querySelector<HTMLElement>("#nt-date");
  const tick = () => {
    const now = new Date();
    if (clockEl) {
      clockEl.textContent = now.toLocaleTimeString(i18n.locale, {
        hour: "2-digit",
        minute: "2-digit",
        hour12: !settings.clock24,
      });
    }
    if (dateEl) {
      dateEl.textContent = now.toLocaleDateString(i18n.locale, {
        weekday: "long",
        day: "numeric",
        month: "long",
      });
    }
  };
  tick();
  clockTimer = window.setInterval(tick, 10000);

  /* ------------------------------ search ------------------------------ */
  const form = root.querySelector<HTMLFormElement>("#nt-form");
  const input = root.querySelector<HTMLInputElement>("#nt-input");
  const suggest = root.querySelector<HTMLElement>("#nt-suggest");

  const go = (raw: string, newTab = false) => {
    const value = raw.trim();
    if (!value) return;
    const url = normalizeUrl(value, (q) => engine.url(q));
    if (newTab) openTab(url);
    else navigate(tab, url);
  };

  form?.addEventListener("submit", (event) => {
    event.preventDefault();
    go(input?.value ?? "");
  });

  root.querySelector("#nt-quick")?.addEventListener("click", () => {
    const query = (input?.value ?? "").trim();
    if (!query) return input?.focus();
    navigate(tab, resultsUrl(query));
  });

  root.querySelector("#nt-lucky")?.addEventListener("click", () => {
    const query = (input?.value ?? "").trim();
    const lucky = query
      ? `https://www.google.com/search?q=${encodeURIComponent(query)}&btnI=1`
      : "https://www.google.com/doodles";
    navigate(tab, lucky);
  });

  interface HeroSuggestion {
    label: string;
    remote: boolean;
  }
  let suggestions: HeroSuggestion[] = [];
  let selected = -1;
  let requestId = 0;

  const paint = () => {
    if (!suggest) return;
    if (!suggestions.length) {
      suggest.hidden = true;
      suggest.innerHTML = "";
      return;
    }
    suggest.hidden = false;
    suggest.innerHTML = suggestions
      .map(
        (item, index) => `
      <button class="nt-suggest-row${index === selected ? " is-active" : ""}" data-index="${index}">
        ${googleGlyph()}
        <span class="pop-label">${escapeHtml(item.label)}</span>
        ${item.remote ? "" : `<kbd>↵</kbd>`}
      </button>`,
      )
      .join("");
    suggest.querySelectorAll<HTMLElement>(".nt-suggest-row").forEach((row) =>
      row.addEventListener("mousedown", (event) => {
        event.preventDefault();
        const item = suggestions[Number(row.dataset.index)];
        if (item) go(item.label);
      }),
    );
  };

  const refresh = async () => {
    const query = input?.value.trim() ?? "";
    const current = ++requestId;
    if (!query) {
      suggestions = [];
      selected = -1;
      paint();
      return;
    }
    suggestions = [{ label: query, remote: false }];
    paint();
    if (!settings.suggestions) return;
    const remote = await remoteSuggestions(query, i18n.lang);
    if (current !== requestId) return;
    suggestions = [
      { label: query, remote: false },
      ...remote.filter((text) => text.toLowerCase() !== query.toLowerCase()).slice(0, 6).map((text) => ({ label: text, remote: true })),
    ];
    paint();
  };

  input?.addEventListener("input", () => {
    selected = -1;
    void refresh();
  });
  input?.addEventListener("keydown", (event) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      selected = Math.min(suggestions.length - 1, selected + 1);
      paint();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      selected = Math.max(-1, selected - 1);
      paint();
    } else if (event.key === "Escape") {
      suggestions = [];
      selected = -1;
      paint();
    }
  });
  document.addEventListener(
    "mousedown",
    (event) => {
      if (!suggest) return;
      const target = event.target as Node;
      if (!suggest.contains(target) && !form?.contains(target)) {
        suggestions = [];
        paint();
      }
    },
    true,
  );

  window.setTimeout(() => input?.focus(), 40);

  /* ---------------------------- speed dial ---------------------------- */

  const addShortcut = async () => {
    const result = await openModal({
      title: t("addShortcut"),
      icon: "plus",
      fields: [
        { key: "title", label: t("name"), placeholder: t("speedDial") },
        { key: "url", label: t("url"), placeholder: "https://", mono: true },
      ],
      confirmLabel: t("add"),
    });
    if (!result) return;
    const url = normalizeUrl(result.values.url ?? "", (q) => engine.url(q));
    if (!url || url.startsWith("see://")) return;
    store.settings.speedDial.push({ title: result.values.title || hostOf(url), url });
    store.save(true);
    renderNewTab(root, tab);
  };

  root.querySelector("#nt-add")?.addEventListener("click", () => void addShortcut());

  root.querySelectorAll<HTMLElement>("[data-url]").forEach((el) =>
    el.addEventListener("click", (event) => {
      const del = (event.target as HTMLElement).closest<HTMLElement>("[data-del]");
      if (del) {
        event.stopPropagation();
        store.settings.speedDial.splice(Number(del.dataset.del), 1);
        store.save(true);
        renderNewTab(root, tab);
        return;
      }
      const url = el.dataset.url ?? "";
      if (!url) return;
      if (event.ctrlKey || event.metaKey) openTab(url);
      else if (el.classList.contains("nt-tile")) navigate(tab, url);
      else navigate(tab, url);
    }),
  );
}

function cap(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

/** Called by the router when the new tab page is replaced. */
export function disposeNewTab(): void {
  window.clearInterval(clockTimer);
}


