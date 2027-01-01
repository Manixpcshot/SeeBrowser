// About: brand, build information, engine and credits.
import { icon } from "../lib/dom";
import { host, isDemo } from "../lib/host";
import { t } from "../lib/i18n";
import { escapeHtml } from "../lib/util";
import { openTab } from "../lib/state";
import { hostDiagnostics } from "../ui/webview";
import { loadTrace } from "../lib/state";
import { isTauriHost } from "../lib/host";
import { checkForUpdate, installUpdate, updateState } from "../lib/updater";

const CURRENT_VERSION = "2.2.2";
const RELEASES_API = "https://api.github.com/repos/Manixpcshot/SeeBrowser/releases/latest";

function compareVersions(a: string, b: string): number {
  const pa = a.replace(/^v/, "").split(".").map((n) => Number.parseInt(n, 10) || 0);
  const pb = b.replace(/^v/, "").split(".").map((n) => Number.parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i += 1) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff) return diff;
  }
  return 0;
}

/** Newest published tag, or null when GitHub can't be reached. */
async function githubLatestTag(): Promise<string | null> {
  try {
    const response = await fetch(RELEASES_API, {
      headers: { Accept: "application/vnd.github+json" },
    });
    if (!response.ok) return null;
    const data = (await response.json()) as { tag_name?: string };
    return data.tag_name ?? null;
  } catch {
    return null;
  }
}

export async function renderAbout(root: HTMLElement): Promise<void> {
  const info = await host.engineInfo().catch(() => null);
  const diag = hostDiagnostics();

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
        <button class="btn primary" id="about-update">${icon("reload", "sm")}<span>${escapeHtml(
          t("checkUpdates"),
        )}</span></button>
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
        info?.version ?? CURRENT_VERSION,
      )}</span></div>
    </div>

    <div class="set-card" id="about-diagnostics">
      <div class="set-card-h">${icon("alert")}<span>${escapeHtml(t("diagnostics"))}</span></div>
      <div class="kv"><span class="k">${escapeHtml(t("host"))}</span><span class="v">${escapeHtml(
        host.kind,
      )}</span></div>
      <div class="kv"><span class="k">${escapeHtml(t("viewport"))}</span><span class="v">${escapeHtml(
        `${window.innerWidth}×${window.innerHeight} @${window.devicePixelRatio || 1}x`,
      )}</span></div>
      <div class="kv"><span class="k">${escapeHtml(t("pageArea"))}</span><span class="v">${escapeHtml(
        diag.anchor ? `${diag.anchor.width}×${diag.anchor.height} +${diag.anchor.x}+${diag.anchor.y}` : t("none"),
      )}</span></div>
      <div class="kv"><span class="k">${escapeHtml(t("openViews"))}</span><span class="v">${escapeHtml(
        String(diag.views.length),
      )}</span></div>
      <div class="kv"><span class="k">${escapeHtml(t("lastError"))}</span><span class="v">${escapeHtml(
        diag.lastError || t("none"),
      )}</span></div>
      <div class="kv"><span class="k">${escapeHtml(t("loadTrace"))}</span><span class="v">
        <pre class="diag-trace" dir="ltr">${escapeHtml(
          loadTrace.length
            ? loadTrace
                .slice(-8)
                .map((entry) => `${new Date(entry.at).toLocaleTimeString()}  ${entry.type.padEnd(14)} ${entry.url}`.trim())
                .join("\n")
            : t("none"),
        )}</pre>
      </span></div>
    </div>

    <div class="set-card" id="about-updates">
      <div class="set-card-h">${icon("sparkles")}<span>${escapeHtml(t("updates"))}</span></div>
      <div class="kv"><span class="k">${escapeHtml(t("updateMode"))}</span><span class="v">${escapeHtml(
        isTauriHost ? t("updateAutoOn") : t("updateManual"),
      )}</span></div>
      <div class="kv"><span class="k">${escapeHtml(t("installedVersion"))}</span><span class="v">${escapeHtml(
        info?.version ?? CURRENT_VERSION,
      )}</span></div>
      <div class="kv"><span class="k">${escapeHtml(t("status"))}</span><span class="v" id="about-update-status">—</span></div>
    </div>

    <div class="set-card">
      <div class="set-card-h">${icon("sparkles")}<span>${escapeHtml(t("openSource"))}</span></div>
      <div class="kv"><span class="k">${escapeHtml(t("madeWith"))}</span><span class="v">MIT © SeeBrowser contributors</span></div>
    </div>
  </div>`;

  root.querySelectorAll<HTMLElement>("[data-url]").forEach((button) =>
    button.addEventListener("click", () => openTab(button.dataset.url ?? "")),
  );

  // "Check for updates": compares this build with the newest GitHub release.
  // (There is no silent self-update yet — see docs/BUILD.md.)
  const updateButton = root.querySelector<HTMLElement>("#about-update");
  const status = root.querySelector<HTMLElement>("#about-update-status");
  updateButton?.addEventListener("click", () => {
    if (!status) return;
    if (isTauriHost) {
      // Desktop: ask the signed update endpoint, then install in place.
      updateButton.setAttribute("disabled", "");
      status.textContent = t("checkingUpdates");
      void checkForUpdate()
        .then((info) => {
          if (info) {
            status.innerHTML = `${escapeHtml(t("updateAvailable", { version: info.version }))} <button class="link-btn" id="about-install">${escapeHtml(
              t("updateInstall"),
            )}</button>`;
            status.querySelector("#about-install")?.addEventListener("click", () => {
              status.textContent = t("updateDownloading", { percent: "0" });
              void installUpdate();
            });
          } else if (updateState.error && updateState.error !== "updater-unavailable") {
            status.textContent = updateState.error;
          } else {
            status.textContent = t("updateLatest", { version: CURRENT_VERSION });
          }
        })
        .finally(() => updateButton.removeAttribute("disabled"));
      return;
    }
    updateButton.setAttribute("disabled", "");
    status.textContent = t("checkingUpdates");
    void githubLatestTag()
      .then((latest) => {
        if (!latest) status.textContent = t("updateUnknown");
        else if (latest === CURRENT_VERSION || compareVersions(latest, CURRENT_VERSION) <= 0)
          status.textContent = t("updateLatest", { version: CURRENT_VERSION });
        else status.innerHTML = `${escapeHtml(t("updateAvailable", { version: latest }))} <button class="link-btn" data-url="https://github.com/Manixpcshot/SeeBrowser/releases/latest">${escapeHtml(
          t("download"),
        )}</button>`;
        status.querySelectorAll<HTMLElement>("[data-url]").forEach((button) =>
          button.addEventListener("click", () => openTab(button.dataset.url ?? "")),
        );
      })
      .finally(() => updateButton.removeAttribute("disabled"));
  });
}
