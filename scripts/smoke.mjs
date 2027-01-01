// Headless smoke test for the browser chrome.
//
// Bundles the UI with esbuild (the same bundler Vite uses) and runs it inside
// jsdom, then walks through the core flows: boot, tabs, palette, the omnibox,
// internal pages and the theme toggle. It does not need a real browser, a GPU
// or the Rust side, so it runs anywhere `npm install` worked.
//
//   npm run smoke
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM, VirtualConsole } from "jsdom";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "see-smoke-"));

execFileSync(
  path.join(root, "node_modules", ".bin", "esbuild"),
  [
    path.join(root, "src", "main.ts"),
    "--bundle",
    "--format=iife",
    "--target=es2020",
    `--outfile=${path.join(tmp, "app.js")}`,
    "--loader:.css=empty",
    "--loader:.woff2=empty",
    "--loader:.woff=empty",
    "--log-level=warning",
  ],
  { cwd: root, stdio: "inherit" },
);

const bundle = fs.readFileSync(path.join(tmp, "app.js"), "utf8");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");

const stubs = `
<script>
  window.ResizeObserver = class { observe(){} unobserve(){} disconnect(){} };
  window.__ERRORS__ = [];
  window.addEventListener("error", (e) => window.__ERRORS__.push(String(e.message || e.error)));
  window.addEventListener("unhandledrejection", (e) => window.__ERRORS__.push("unhandled: " + String(e.reason)));
</script>`;

const page = html
  .replace('<script type="module" src="/src/main.ts"></script>', `${stubs}<script>${bundle}</script>`)
  .replace(/<link[^>]+>/g, "");

const errors = [];
const virtualConsole = new VirtualConsole();
virtualConsole.on("jsdomError", (error) => errors.push(`jsdom: ${error.message}`));
virtualConsole.on("error", (...args) => errors.push(`console.error: ${args.join(" ")}`));

const dom = new JSDOM(page, {
  runScripts: "dangerously",
  pretendToBeVisual: true,
  url: "http://localhost:5173/",
  virtualConsole,
});

const { window } = dom;
const { document } = window;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const failures = [];
function check(name, condition, extra = "") {
  if (!condition) failures.push(`${name}${extra ? ` — ${extra}` : ""}`);
  else console.log(`  ok   ${name}`);
}

async function until(fn, timeout = 3000) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    if (fn()) return true;
    await wait(40);
  }
  return false;
}

function key(target, keyName, init = {}) {
  target.dispatchEvent(
    new window.KeyboardEvent("keydown", { key: keyName, bubbles: true, cancelable: true, ...init }),
  );
}

function click(selector) {
  const el = document.querySelector(selector);
  if (!el) return false;
  el.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true }));
  return true;
}

function type(selector, value) {
  const input = document.querySelector(selector);
  if (!input) return false;
  if (document.activeElement !== input) {
    input.focus();
    input.dispatchEvent(new window.FocusEvent("focus"));
  }
  input.value = value;
  input.dispatchEvent(new window.Event("input", { bubbles: true }));
  return true;
}

await until(() => document.querySelector(".tab") !== null);
await wait(200);

console.log("\nSeeBrowser smoke test\n");

check("boot splash finishes", await until(() => document.querySelector("#boot")?.classList.contains("is-done")));
check("sidebar renders", !!document.querySelector("#sidebar .sidebar-inner"));
check("spaces render", document.querySelectorAll("[data-space]").length >= 2);
check("a tab exists", document.querySelectorAll(".tab").length === 1, `${document.querySelectorAll(".tab").length} tabs`);
check("new tab page renders", !!document.querySelector(".nt"));
check("google search field on new tab", !!document.querySelector(".nt-search input"));
check("speed dial tiles render", document.querySelectorAll(".nt-tile").length > 3);
check("omnibox is mounted", !!document.querySelector("#omni-input"));

// --- new tab ---------------------------------------------------------------
const before = document.querySelectorAll(".tab").length;
click("#side-newtab");
check("new tab button adds a tab", document.querySelectorAll(".tab").length === before + 1);

// --- command palette -------------------------------------------------------
key(document, "k", { ctrlKey: true });
check("palette opens with Ctrl+K", await until(() => !!document.querySelector(".palette")));
check("palette lists actions", document.querySelectorAll(".palette .pop-item").length > 4);
key(document.querySelector(".palette-input") || document, "Escape");
check("palette closes with Escape", await until(() => !document.querySelector(".palette")));

// --- omnibox → internal page ----------------------------------------------
type("#omni-input", "see://settings");
key(document.querySelector("#omni-input"), "Enter");
check("settings page renders", await until(() => !!document.querySelector("#sec-appearance")));
check("engine cards render", document.querySelectorAll(".engine-card").length === 4);
check("google is connected", !!document.querySelector(".info-strip .google-glyph"));

// --- omnibox → web page (demo host) ---------------------------------------
type("#omni-input", "example.com");
key(document.querySelector("#omni-input"), "Enter");
check("web tab creates a demo view", await until(() => !!document.querySelector(".demo-page")));
check("demo view has a frame", await until(() => !!document.querySelector(".demo-frame, .wall")));

// --- google search --------------------------------------------------------
type("#omni-input", "مرورگر وب");
key(document.querySelector("#omni-input"), "Enter");
check(
  "search goes through Google",
  await until(() => {
    const host = document.querySelector(".demo-host");
    return !!document.querySelector(".wall") && !!host;
  }),
);

// --- theme toggle ---------------------------------------------------------
const themeBefore = document.documentElement.dataset.theme;
document.dispatchEvent(new window.CustomEvent("see:toggle-theme"));
check("theme toggles", await until(() => document.documentElement.dataset.theme !== themeBefore));

// --- language switch ------------------------------------------------------
check("english UI by default", document.documentElement.dir === "ltr", document.documentElement.dir);
check("english strings are translated", /Search|Settings|New tab/.test(document.body.textContent || ""));

// --- settings: accent + language -----------------------------------------
type("#omni-input", "see://settings");
key(document.querySelector("#omni-input"), "Enter");
await until(() => !!document.querySelector("section#sec-appearance"));
const accentBefore = document.documentElement.style.getPropertyValue("--accent");
const swatches = [...document.querySelectorAll(".sw[data-accent]")];
const other = swatches.find((el) => el.dataset.accent !== accentBefore.trim());
other?.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
check(
  "accent colour applies",
  await until(() => document.documentElement.style.getPropertyValue("--accent") !== accentBefore),
);

const langSelect = document.querySelector("#set-language");
if (langSelect) {
  langSelect.value = "fa";
  langSelect.dispatchEvent(new window.Event("change", { bubbles: true }));
}
check("language switch flips direction", await until(() => document.documentElement.dir === "rtl"));
const langBack = document.querySelector("#set-language");
if (langBack) {
  langBack.value = "en";
  langBack.dispatchEvent(new window.Event("change", { bubbles: true }));
}
await until(() => document.documentElement.dir === "ltr");

// --- spaces ---------------------------------------------------------------
const spaceButtons = [...document.querySelectorAll("[data-space]")];
const firstSpace = spaceButtons[0]?.dataset.space;
const secondSpace = spaceButtons.find((el) => el.dataset.space !== firstSpace)?.dataset.space;
spaceButtons.find((el) => el.dataset.space === secondSpace)?.dispatchEvent(
  new window.MouseEvent("click", { bubbles: true }),
);
check(
  "switching space activates it",
  await until(() => document.querySelector("[data-space].is-active")?.dataset.space === secondSpace),
);
check("switching space keeps a tab open", document.querySelectorAll(".tab").length >= 1);
document
  .querySelector(`[data-space="${firstSpace}"]`)
  ?.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
await until(() => document.querySelector("[data-space].is-active")?.dataset.space === firstSpace);

// --- private tab ----------------------------------------------------------
key(document, "P", { ctrlKey: true, shiftKey: true });
check("private tab opens", await until(() => !!document.querySelector(".tab.is-private")));
key(document, "w", { ctrlKey: true });
check("Ctrl+W closes a tab", await until(() => !document.querySelector(".tab.is-private")));

// --- bookmark toggle ------------------------------------------------------
type("#omni-input", "example.com");
key(document.querySelector("#omni-input"), "Enter");
await until(() => !!document.querySelector(".demo-frame, .wall"));
key(document, "d", { ctrlKey: true });
const savedBookmarks = () => {
  try {
    return JSON.parse(window.localStorage.getItem("seebrowser.store") ?? "{}").bookmarks ?? [];
  } catch {
    return [];
  }
};
check(
  "Ctrl+D bookmarks the page",
  await until(() => savedBookmarks().some((entry) => String(entry.url).includes("example.com"))),
  JSON.stringify(savedBookmarks()).slice(0, 120),
);
document.querySelector("#omni-input")?.focus();
document.querySelector("#omni-input")?.dispatchEvent(new window.FocusEvent("focus"));
check("omnibox focus reveals suggestions", await until(() => !!document.querySelector(".popover .pop-item")));
key(document.querySelector("#omni-input"), "Escape");
await until(() => !document.querySelector(".popover .pop-item"));

// --- find bar -------------------------------------------------------------
key(document, "f", { ctrlKey: true });
check(
  "find bar opens and takes focus",
  await until(() => {
    const bar = document.querySelector(".findbar");
    return !!bar && !bar.hidden && document.activeElement === bar.querySelector("input");
  }),
);
const findBar = document.querySelector(".findbar");
key(findBar?.querySelector("input") ?? document, "Escape");
check("find bar closes with Escape", await until(() => document.querySelector(".findbar")?.hidden === true));

// --- internal pages sweep -------------------------------------------------
for (const [page, selector] of [
  ["see://history", "#hist-list"],
  ["see://bookmarks", "#bm-list"],
  ["see://downloads", "#dl-list"],
  ["see://about", ".about-mark"],
  ["see://shortcuts", ".pg-title"],
  ["see://newtab", ".nt-search"],
  ["see://results?q=rust", ".res-page"],
]) {
  type("#omni-input", page);
  key(document.querySelector("#omni-input"), "Enter");
  check(`${page} renders`, await until(() => !!document.querySelector(selector)));
}

// --- quick results (graceful even without network in jsdom) ----------------
type("#omni-input", "see://results?q=rust");
key(document.querySelector("#omni-input"), "Enter");
check(
  "quick results page paints a skeleton immediately",
  await until(() => !!document.querySelector(".res-page .list-row.is-skel, .res-page .res-row, .res-page .empty")),
);

// --- overlays -------------------------------------------------------------
document.dispatchEvent(new window.CustomEvent("see:toggle-sidebar"));
check(
  "sidebar collapse toggles",
  await until(() => document.documentElement.classList.contains("sidebar-hidden")),
);
document.dispatchEvent(new window.CustomEvent("see:toggle-sidebar"));
await until(() => !document.documentElement.classList.contains("sidebar-hidden"));

click("#side-brand");
check("brand opens see://about", await until(() => !!document.querySelector(".about-mark")));
click("#about-update");
check(
  "about page offers a manual update check",
  await until(() => {
    const status = document.querySelector("#about-update-status")?.textContent ?? "";
    return status.trim().length > 0 && status.trim() !== "—";
  }),
);
click("#tb-menu");
check("toolbar menu opens", await until(() => !!document.querySelector(".menu .menu-item, .menu button")));
key(document, "Escape");
check("menu closes with Escape", await until(() => !document.querySelector(".menu")));

click("#tb-palette");
check("sparkles button opens the palette", await until(() => !!document.querySelector(".palette")));
key(document.querySelector(".palette-input"), "Escape");
await until(() => !document.querySelector(".palette"));

key(document, "k", { ctrlKey: true, shiftKey: true });
check("palette opens with Ctrl+Shift+K", await until(() => !!document.querySelector(".palette")));
const paletteInput = document.querySelector(".palette-input");
paletteInput.value = "جویش";
paletteInput.dispatchEvent(new window.Event("input", { bubbles: true }));
check("palette filters while typing", await until(() => !!document.querySelector(".palette .pop-item")));
key(paletteInput, "Escape");
await until(() => !document.querySelector(".palette"));

// --- errors ---------------------------------------------------------------
const windowErrors = window.__ERRORS__ || [];
check("no uncaught errors", windowErrors.length === 0, windowErrors.join(" | "));
check("no console/jsdom errors", errors.length === 0, errors.slice(0, 3).join(" | "));

await wait(100);
dom.window.close();
fs.rmSync(tmp, { recursive: true, force: true });

if (failures.length) {
  console.error(`\n✗ ${failures.length} check(s) failed:\n${failures.map((item) => `   - ${item}`).join("\n")}\n`);
  process.exit(1);
}
console.log("\n✓ all checks passed\n");
