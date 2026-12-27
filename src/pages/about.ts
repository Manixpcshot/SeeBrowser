// About: brand, build information, engine and credits.
import { icon } from "../lib/dom";
import { host, isDemo } from "../lib/host";
import { t } from "../lib/i18n";
import { escapeHtml } from "../lib/util";
import { openTab } from "../lib/state";

export async function renderAbout(root: HTMLElement): Promise<void> {
  const info = await host.engineInfo().catch(() => null);

  root.innerHTML = `
  <div class="pg">
    <div class="about-hero">
      <div class="about-mark">${icon("eye")}</div>
      <div class="about-name">SeeBrowser</div>
      <div class="about-tag">${escapeHtml(t("tagline"))}</div>
      <div class="about-chips">
        <span class="chip accent">v${escapeHtml(info?.version ?? "2.0.0")}</span>
        <span class="chip">Rust + Tauri</span>
        <span class="chip">TypeScript</span>
        ${isDemo ? `<span class="chip">${escapeHtml(t("demoBadge"))}</span>` : ""}
        ${info?.portable ? `<span class="chip ok">${escapeHtml(t("portableBadge"))}</span>` : ""}
      </div>
      <p class="about-text">${escapeHtml(t("aboutText"))}</p>
      <div class="about-links">
        <button class="btn" data-url="https://github.com/Manixpcshot/SeeBrowser">GitHub</button>
        <button class="btn ghost" data-url="https://servo.org">Servo</button>
        <button class="btn ghost" data-url="https://tauri.app">Tauri</button>
        <button class="btn ghost" data-url="https://www.rust-lang.org">Rust</button>
      </div>
    </div>

    <div class="set-card">
      <div class="set-card-h">${icon("code")}<span>${escapeHtml(t("engineView"))}</span></div>
      <div class="kv"><span class="k">${escapeHtml(t("activeEngine"))}</span><span class="v">${escapeHtml(
        info?.engine ?? "—",
      )}</span></div>
      <div class="kv"><span class="k">Servo</span><span class="v">${escapeHtml(
        info?.servoAvailable ? t("servoAvailable") : t("servoUnavailable"),
      )}</span></div>
      <div class="kv"><span class="k">${escapeHtml(t("aboutPlatform"))}</span><span class="v">${escapeHtml(
        `${info?.os ?? "web"} ${info?.arch ?? ""}`,
      )}</span></div>
      <div class="kv"><span class="k">${escapeHtml(t("version"))}</span><span class="v">${escapeHtml(
        info?.version ?? "2.0.0",
      )}</span></div>
    </div>

    <div class="set-card">
      <div class="set-card-h">${icon("sparkles")}<span>${escapeHtml(t("openSource"))}</span></div>
      <div class="kv"><span class="k">${escapeHtml(t("madeWith"))}</span><span class="v">MIT © SeeBrowser contributors</span></div>
    </div>
  </div>`;

  root.querySelectorAll<HTMLElement>("[data-url]").forEach((button) =>
    button.addEventListener("click", () => openTab(button.dataset.url ?? "")),
  );
}
