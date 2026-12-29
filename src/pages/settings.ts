// Settings: appearance, search (Google), tabs & spaces, privacy, engine and about.
import { ensureVisible, icon } from "../lib/dom";
import { host } from "../lib/host";
import { i18n, t } from "../lib/i18n";
import { googleGlyph } from "../lib/search";
import { ACCENTS, ENGINE_ORDER, SEARCH_ENGINES, store } from "../lib/store";
import { applyPageStyles } from "../lib/state";
import { escapeHtml, modKey } from "../lib/util";
import type { Settings, UAPreset } from "../lib/types";
import { bus } from "../lib/bus";
import { toast } from "../ui/toast";

const ZOOMS = [0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2];

interface Section {
  id: string;
  label: string;
  icon: string;
}

const sections: Section[] = [
  { id: "appearance", label: t("secAppearance"), icon: "palette" },
  { id: "search", label: t("secSearch"), icon: "search" },
  { id: "tabs", label: t("secTabs"), icon: "tab" },
  { id: "privacy", label: t("secPrivacy"), icon: "shield" },
  { id: "engine", label: t("secEngine"), icon: "code" },
  { id: "about", label: t("secAbout"), icon: "info" },
];

function row(label: string, control: string, desc = ""): string {
  return `<div class="set-row">
    <div class="set-txt">
      <div class="set-label">${escapeHtml(label)}</div>
      ${desc ? `<div class="set-desc">${escapeHtml(desc)}</div>` : ""}
    </div>
    <div class="set-ctl">${control}</div>
  </div>`;
}

function toggle(id: string, checked: boolean): string {
  return `<label class="switch"><input type="checkbox" id="${id}"${checked ? " checked" : ""} /><span></span></label>`;
}

function select(id: string, value: string, options: [string, string][]): string {
  return `<select class="select" id="${id}">${options
    .map(([key, label]) => `<option value="${escapeHtml(key)}"${key === value ? " selected" : ""}>${escapeHtml(label)}</option>`)
    .join("")}</select>`;
}

export async function renderSettings(root: HTMLElement): Promise<void> {
  const settings = store.settings;
  const info = await host.engineInfo().catch(() => null);

  root.innerHTML = `
  <div class="pg" id="settings-page">
    <div class="pg-head">
      <div class="pg-titles">
        <h1 class="pg-title">${icon("settings")}<span>${escapeHtml(t("settings"))}</span></h1>
        <div class="pg-sub">${escapeHtml(t("settingsSubtitle"))}</div>
      </div>
      <span class="spacer"></span>
      <div class="field pg-search">
        ${icon("search", "sm")}
        <input id="set-filter" placeholder="${escapeHtml(t("searchSettings"))}" aria-label="${escapeHtml(t("searchSettings"))}" />
      </div>
    </div>

    <div class="set-layout">
      <nav class="set-nav">
        ${sections
          .map(
            (section, index) =>
              `<button class="set-nav-item${index === 0 ? " is-active" : ""}" data-jump="${section.id}">${icon(
                section.icon,
              )}<span>${escapeHtml(section.label)}</span></button>`,
          )
          .join("")}
      </nav>

      <div class="set-body">
        <!-- appearance -->
        <section class="set-card" id="sec-appearance">
          <div class="set-card-h">${icon("palette")}<span>${escapeHtml(t("secAppearance"))}</span></div>
          ${row(
            t("theme"),
            `<div class="segmented" id="theme-seg">
              ${(["dark", "light", "system"] as const)
                .map(
                  (mode) =>
                    `<button class="seg${settings.theme === mode ? " is-active" : ""}" data-theme-opt="${mode}">${escapeHtml(
                      t(mode === "dark" ? "themeDark" : mode === "light" ? "themeLight" : "themeSystem"),
                    )}</button>`,
                )
                .join("")}
            </div>`,
          )}
          ${row(
            t("accent"),
            `<div class="swatches" id="accent-row">${ACCENTS.map(
              (accent) =>
                `<button class="sw${accent.hex === settings.accent ? " is-active" : ""}" data-accent="${accent.hex}"
                   style="background:${accent.hex}" title="${escapeHtml(accent.name[i18n.lang])}"></button>`,
            ).join("")}</div>`,
            t("accentDesc"),
          )}
          ${row(
            t("density"),
            select(
              "set-density",
              settings.density,
              [
                ["comfortable", t("densityComfortable")],
                ["compact", t("densityCompact")],
              ],
            ),
          )}
          ${row(
            t("language"),
            select("set-language", settings.language, [
              ["fa", "فارسی"],
              ["en", "English"],
            ]),
            t("languageDesc"),
          )}
          ${row(t("sidebarSide"), select("set-sidebar-side", settings.sidebarSide, [
            ["start", t("sidebarStart")],
            ["end", t("sidebarEnd")],
          ]))}
          ${row(t("clock24"), toggle("set-clock", settings.clock24))}
          ${row(t("showSidebar"), toggle("set-sidebar", settings.showSidebar))}
        </section>

        <!-- search -->
        <section class="set-card" id="sec-search">
          <div class="set-card-h">${icon("search")}<span>${escapeHtml(t("secSearch"))}</span></div>
          <div class="set-card-sub">${escapeHtml(t("defaultEngineDesc"))}</div>
          <div class="engine-grid" id="engine-grid">
            ${ENGINE_ORDER.map((id) => {
              const engine = SEARCH_ENGINES[id];
              const active = settings.searchEngine === id;
              return `<button class="engine-card${active ? " is-active" : ""}" data-engine="${id}">
                <span class="engine-name">
                  ${id === "google" ? googleGlyph() : `<span class="engine-dot" style="background:${engine.color}"></span>`}
                  <span>${escapeHtml(engine.name)}</span>
                  ${active ? `<span class="engine-badge">${escapeHtml(t("activeEngine"))}</span>` : ""}
                </span>
                <span class="engine-desc" dir="ltr">${escapeHtml(engine.home.replace(/^https?:\/\//, ""))}</span>
              </button>`;
            }).join("")}
          </div>
          ${
            settings.searchEngine === "google"
              ? `<div class="info-strip">${googleGlyph()}<span><b>${escapeHtml(t("googleConnected"))}</b> — ${escapeHtml(
                  t("googleConnectedDesc"),
                )}</span></div>`
              : ""
          }
          ${row(t("suggestions"), toggle("set-suggestions", settings.suggestions), t("suggestionsDesc"))}
          ${row(
            t("homepage"),
            `<input class="modal-input" id="set-homepage" dir="ltr" value="${escapeHtml(settings.homepage)}" />`,
          )}
        </section>

        <!-- tabs -->
        <section class="set-card" id="sec-tabs">
          <div class="set-card-h">${icon("tab")}<span>${escapeHtml(t("secTabs"))}</span></div>
          ${row(
            t("startup"),
            select("set-startup", settings.startup, [
              ["restore", t("startupRestore")],
              ["newtab", t("startupNewtab")],
              ["homepage", t("startupHome")],
            ]),
          )}
          ${row(t("openLinksNewTab"), toggle("set-opennewtab", settings.openLinksInNewTab))}
          ${row(t("defaultZoom"), select("set-zoom", String(settings.defaultZoom), ZOOMS.map((z) => [String(z), `${Math.round(z * 100)}%`])))}
          ${row(
            t("spaces"),
            `<button class="btn sm" id="set-manage-spaces">${escapeHtml(t("spaces"))} (${store.spaces.length})</button>`,
          )}
        </section>

        <!-- privacy -->
        <section class="set-card" id="sec-privacy">
          <div class="set-card-h">${icon("shield")}<span>${escapeHtml(t("secPrivacy"))}</span></div>
          ${row(t("adBlock"), toggle("set-adblock", settings.adBlock), t("adBlockDesc"))}
          ${row(t("forceDark"), toggle("set-forcedark", settings.forceDarkWebsites), t("forceDarkDesc"))}
          ${row(
            t("clearData"),
            `<div class="row"><button class="btn sm danger" id="set-clear-history">${escapeHtml(t("clearHistory"))}</button></div>`,
            t("clearDataDesc"),
          )}
        </section>

        <!-- engine -->
        <section class="set-card" id="sec-engine">
          <div class="set-card-h">${icon("code")}<span>${escapeHtml(t("secEngine"))}</span></div>
          ${row(
            t("engineView"),
            select("set-render", settings.engine, [
              ["webview", t("engineWebView")],
              ["servo", t("engineServo")],
            ]),
            t("engineWebViewDesc"),
          )}
          ${row(t("activeEngine"), `<span class="chip">${escapeHtml(info?.engine ?? "—")}</span>`)}
          ${row(
            "Servo",
            info?.servoAvailable
              ? `<span class="chip ok">${escapeHtml(t("servoAvailable"))}</span>`
              : `<span class="chip">${escapeHtml(t("servoUnavailable"))}</span>`,
            t("engineServoDesc"),
          )}
          ${row(
            t("userAgent"),
            select(
              "set-ua",
              settings.userAgent,
              (["default", "chrome", "firefox", "safari", "mobile"] as UAPreset[]).map((key) => [
                key,
                key === "default"
                  ? t("uaDefault")
                  : key === "chrome"
                    ? t("uaChrome")
                    : key === "firefox"
                      ? t("uaFirefox")
                      : key === "safari"
                        ? t("uaSafari")
                        : t("uaMobile"),
              ]),
            ),
          )}
          <div class="set-row">
            <div class="set-txt">
              <div class="set-label">${escapeHtml(t("customCss"))}</div>
              <div class="set-desc">${escapeHtml(t("customCssDesc"))}</div>
            </div>
          </div>
          <div style="padding:0 15px 14px">
            <textarea class="textarea" id="set-css" placeholder="/* ::-webkit-scrollbar { width: 10px } */">${escapeHtml(
              settings.customCss,
            )}</textarea>
            <div class="set-foot">
              <button class="btn sm" id="set-apply-css">${escapeHtml(t("applyCustomCss"))}</button>
              <button class="btn sm danger" id="set-reset">${escapeHtml(t("resetSettings"))}</button>
            </div>
          </div>
        </section>

        <!-- about -->
        <section class="set-card" id="sec-about">
          <div class="set-card-h">${icon("info")}<span>${escapeHtml(t("secAbout"))}</span></div>
          <div class="kv"><span class="k">${escapeHtml(t("version"))}</span><span class="v">${escapeHtml(
            info?.version ?? "2.0.0",
          )}</span></div>
          <div class="kv"><span class="k">${escapeHtml(t("aboutBuild"))}</span><span class="v">Rust · Tauri · TypeScript</span></div>
          <div class="kv"><span class="k">${escapeHtml(t("aboutPlatform"))}</span><span class="v">${escapeHtml(
            `${info?.os ?? "web"} ${info?.arch ?? ""}`,
          )}</span></div>
          ${info?.portable ? `<div class="kv"><span class="k">${escapeHtml(t("portableBadge"))}</span><span class="v">✓</span></div>` : ""}
          <div class="kv"><span class="k">${escapeHtml(t("aboutLinks"))}</span><span class="v">
            <a href="https://github.com/Manixpcshot/SeeBrowser" data-ext="https://github.com/Manixpcshot/SeeBrowser">GitHub</a> ·
            <a href="https://servo.org" data-ext="https://servo.org">Servo</a> ·
            <a href="https://tauri.app" data-ext="https://tauri.app">Tauri</a>
          </span></div>
          <div class="kv"><span class="k">${escapeHtml(t("shortcuts"))}</span><span class="v">
            <kbd>${modKey("K")}</kbd> ${escapeHtml(t("paletteTitle"))}
          </span></div>
        </section>
      </div>
    </div>
  </div>`;

  /* ------------------------------ wiring ------------------------------ */

  const commit = (rerender = false) => {
    store.save(true);
    bus.emit("settings", undefined);
    if (rerender) void renderSettings(root);
  };

  const bindToggle = (id: string, key: keyof Settings) => {
    const input = root.querySelector<HTMLInputElement>(`#${id}`);
    input?.addEventListener("change", () => {
      (store.settings[key] as unknown as boolean) = input.checked;
      commit();
    });
  };

  bindToggle("set-sidebar", "showSidebar");
  bindToggle("set-clock", "clock24");
  bindToggle("set-suggestions", "suggestions");
  bindToggle("set-opennewtab", "openLinksInNewTab");
  bindToggle("set-adblock", "adBlock");
  bindToggle("set-forcedark", "forceDarkWebsites");

  root.querySelector("#set-density")?.addEventListener("change", (event) => {
    store.settings.density = (event.target as HTMLSelectElement).value as Settings["density"];
    commit();
  });
  root.querySelector("#set-sidebar-side")?.addEventListener("change", (event) => {
    store.settings.sidebarSide = (event.target as HTMLSelectElement).value as Settings["sidebarSide"];
    commit();
  });
  root.querySelector("#set-language")?.addEventListener("change", (event) => {
    store.settings.language = (event.target as HTMLSelectElement).value as Settings["language"];
    store.settings.languagePinned = true;
    i18n.setLang(store.settings.language);
    commit(true);
  });
  root.querySelector("#set-startup")?.addEventListener("change", (event) => {
    store.settings.startup = (event.target as HTMLSelectElement).value as Settings["startup"];
    commit();
  });
  root.querySelector("#set-zoom")?.addEventListener("change", (event) => {
    store.settings.defaultZoom = Number((event.target as HTMLSelectElement).value);
    commit();
  });
  root.querySelector("#set-render")?.addEventListener("change", (event) => {
    store.settings.engine = (event.target as HTMLSelectElement).value as Settings["engine"];
    commit();
    toast(t("applyNewTabs"), "info");
  });
  root.querySelector("#set-ua")?.addEventListener("change", (event) => {
    store.settings.userAgent = (event.target as HTMLSelectElement).value as Settings["userAgent"];
    commit();
    toast(t("applyNewTabs"), "info");
  });
  root.querySelector("#set-homepage")?.addEventListener("change", (event) => {
    store.settings.homepage = (event.target as HTMLInputElement).value.trim() || "see://newtab";
    commit();
  });

  root.querySelectorAll<HTMLElement>("[data-theme-opt]").forEach((button) =>
    button.addEventListener("click", () => {
      store.settings.theme = button.dataset.themeOpt as Settings["theme"];
      commit(true);
    }),
  );
  root.querySelectorAll<HTMLElement>("[data-accent]").forEach((button) =>
    button.addEventListener("click", () => {
      store.settings.accent = button.dataset.accent ?? store.settings.accent;
      commit(true);
    }),
  );
  root.querySelectorAll<HTMLElement>("[data-engine]").forEach((button) =>
    button.addEventListener("click", () => {
      store.settings.searchEngine = button.dataset.engine as Settings["searchEngine"];
      commit(true);
    }),
  );

  root.querySelector("#set-apply-css")?.addEventListener("click", () => {
    store.settings.customCss = (root.querySelector("#set-css") as HTMLTextAreaElement).value;
    commit();
    applyPageStyles();
    toast(t("applied"), "check");
  });
  root.querySelector("#set-reset")?.addEventListener("click", async () => {
    const { DEFAULT_SETTINGS } = await import("../lib/store");
    if (!window.confirm(t("resetConfirm"))) return;
    store.settings = { ...DEFAULT_SETTINGS };
    i18n.setLang(store.settings.language);
    commit(true);
  });
  root.querySelector("#set-clear-history")?.addEventListener("click", () => {
    store.clearHistory();
    toast(t("historyCleared"), "trash");
  });
  root.querySelector("#set-manage-spaces")?.addEventListener("click", () => {
    toast(`${store.spaces.map((space) => space.name).join(" · ")}`, "layers");
  });
  root.querySelectorAll<HTMLElement>("[data-ext]").forEach((link) =>
    link.addEventListener("click", (event) => {
      event.preventDefault();
      void host.openExternal((link as HTMLAnchorElement).href).catch(() => {});
    }),
  );

  /* ------------------------------ filter ------------------------------ */
  const filter = root.querySelector<HTMLInputElement>("#set-filter");
  filter?.addEventListener("input", () => {
    const needle = (filter.value ?? "").trim().toLowerCase();
    root.querySelectorAll<HTMLElement>(".set-card").forEach((card) => {
      let visible = 0;
      card.querySelectorAll<HTMLElement>(".set-row").forEach((rowEl) => {
        const match = !needle || (rowEl.textContent ?? "").toLowerCase().includes(needle);
        rowEl.style.display = match ? "" : "none";
        if (match) visible += 1;
      });
      const headings = (card.querySelector(".set-card-h")?.textContent ?? "").toLowerCase();
      const headerMatch = needle && headings.includes(needle);
      card.style.display = visible || headerMatch || !needle ? "" : "none";
      if (headerMatch && needle) {
        card.querySelectorAll<HTMLElement>(".set-row").forEach((rowEl) => (rowEl.style.display = ""));
      }
    });
  });

  /* ------------------------------- nav ------------------------------- */
  root.querySelectorAll<HTMLElement>("[data-jump]").forEach((button) =>
    button.addEventListener("click", () => {
      root.querySelectorAll(".set-nav-item").forEach((el) => el.classList.remove("is-active"));
      button.classList.add("is-active");
      ensureVisible(root.querySelector(`#sec-${button.dataset.jump}`), "start");
    }),
  );
}

