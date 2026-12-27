// Keyboard shortcuts reference.
import { icon } from "../lib/dom";
import { t } from "../lib/i18n";
import { escapeHtml, isMac, modKey } from "../lib/util";

export function renderShortcuts(root: HTMLElement): void {
  const mod = isMac ? "⌘" : "Ctrl";
  const groups: { title: string; icon: string; rows: [string, string][] }[] = [
    {
      title: t("shortcutsNav"),
      icon: "globe",
      rows: [
        [modKey("L"), t("scFocusAddress")],
        [`Alt ←`, t("back")],
        [`Alt →`, t("forward")],
        [`F5 / ${mod}-R`, t("scReload")],
        [`${mod}-F`, t("scFind")],
      ],
    },
    {
      title: t("shortcutsTabs"),
      icon: "tab",
      rows: [
        [modKey("T"), t("scNewTab")],
        [modKey("W"), t("scCloseTab")],
        [`${mod}-Shift-T`, t("scReopenTab")],
        [`${mod}-Tab`, t("scNextTab")],
        [`${mod}-1…9`, t("scNextTab")],
        [`${mod}-Shift-P`, t("scPrivate")],
      ],
    },
    {
      title: t("shortcutsView"),
      icon: "palette",
      rows: [
        [modKey("K"), t("scPalette")],
        [`${mod} + / -`, t("scZoom")],
        [modKey("0"), t("zoomReset")],
        ["F11", t("fullscreen")],
        [modKey("D"), t("scBookmark")],
      ],
    },
    {
      title: t("shortcutsTools"),
      icon: "code",
      rows: [
        [modKey("H"), t("scHistory")],
        [modKey("J"), t("scDownloads")],
        [modKey("Shift-S"), t("scSettings")],
        ["F12", t("devtools")],
      ],
    },
  ];

  root.innerHTML = `
  <div class="pg">
    <div class="pg-head">
      <div class="pg-titles">
        <h1 class="pg-title">${icon("keyboard")}<span>${escapeHtml(t("shortcutsTitle"))}</span></h1>
        <div class="pg-sub">${escapeHtml(t("shortcuts"))}</div>
      </div>
    </div>
    <div class="sc-grid">
      ${groups
        .map(
          (group) => `
        <div class="sc-card">
          <div class="sc-card-h">${icon(group.icon)}<span>${escapeHtml(group.title)}</span></div>
          ${group.rows
            .map(([keys, label]) => `<div class="sc-row"><span>${escapeHtml(label)}</span><kbd>${escapeHtml(keys)}</kbd></div>`)
            .join("")}
        </div>`,
        )
        .join("")}
    </div>
  </div>`;
}
