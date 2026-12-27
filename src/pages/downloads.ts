// Downloads: what was saved, where it went and how it went.
import { icon } from "../lib/dom";
import { host } from "../lib/host";
import { i18n, t } from "../lib/i18n";
import { store } from "../lib/store";
import { escapeHtml, fmtDate, fmtTime, prettyUrl, splitPath } from "../lib/util";
import { bus } from "../lib/bus";

export function renderDownloads(root: HTMLElement): void {
  root.innerHTML = `
  <div class="pg">
    <div class="pg-head">
      <div class="pg-titles">
        <h1 class="pg-title">${icon("download")}<span>${escapeHtml(t("downloads"))}</span></h1>
        <div class="pg-sub">${escapeHtml(String(store.downloads.length))}</div>
      </div>
      <span class="spacer"></span>
      <button class="btn sm danger" id="dl-clear">${escapeHtml(t("clearDownloads"))}</button>
    </div>
    <div class="list-wrap" id="dl-list"></div>
  </div>`;

  const list = root.querySelector<HTMLElement>("#dl-list");

  const draw = () => {
    if (!list) return;
    if (!store.downloads.length) {
      list.innerHTML = `<div class="empty">${icon("download")}<span>${escapeHtml(t("noDownloads"))}</span></div>`;
      return;
    }
    list.innerHTML = store.downloads
      .map((entry) => {
        const status =
          entry.success === null
            ? `<span class="chip accent">${escapeHtml(t("inProgress"))}</span>`
            : entry.success
              ? `<span class="chip ok">${escapeHtml(t("downloadDone"))}</span>`
              : `<span class="chip bad">${escapeHtml(t("downloadFailed"))}</span>`;
        const name = entry.path ? splitPath(entry.path) : prettyUrl(entry.url);
        return `<div class="list-row">
          <span class="list-main">
            <span class="list-title">${escapeHtml(name)}</span>
            <span class="list-url">${escapeHtml(entry.path || entry.url)}</span>
          </span>
          ${status}
          <span class="list-meta">${escapeHtml(fmtDate(entry.time, i18n.lang))} · ${escapeHtml(
            fmtTime(entry.time, i18n.lang, true),
          )}</span>
          ${entry.path ? `<button class="btn sm" data-open="${escapeHtml(entry.path)}">${escapeHtml(t("openFile"))}</button>` : ""}
          <button class="icon-btn list-del" data-del="${escapeHtml(entry.id)}" title="${escapeHtml(t("delete"))}">${icon(
            "trash",
            "sm",
          )}</button>
        </div>`;
      })
      .join("");

    list.querySelectorAll<HTMLElement>("[data-open]").forEach((button) =>
      button.addEventListener("click", () => {
        void host.openExternal(button.dataset.open ?? "").catch(() => {});
      }),
    );
    list.querySelectorAll<HTMLElement>("[data-del]").forEach((button) =>
      button.addEventListener("click", () => {
        store.downloads = store.downloads.filter((entry) => entry.id !== button.dataset.del);
        store.save(true);
        draw();
        bus.emit("settings", undefined);
      }),
    );
  };

  draw();
  root.querySelector("#dl-clear")?.addEventListener("click", () => {
    store.downloads = [];
    store.save(true);
    draw();
    bus.emit("settings", undefined);
  });
}
