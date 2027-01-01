# Changelog

## v2.2.2 — the deadlock that hid every page

- **Root cause of "nothing ever loads".** `tab_create` was a *synchronous*
  Tauri command calling `Window::add_child`, which blocks until the UI thread
  runs it — so it waited on the thread it was blocking. Tauri documents this on
  `WebviewBuilder::new` (tauri-apps/wry#583): webviews must be created from
  `async` commands. Every `tab_*` command is now async.
- Same class of freeze fixed in the title bar: `is_maximized()` /
  `is_fullscreen()` / `is_devtools_open()` are blocking runtime getters, so
  *maximize*, *full screen* and *F12* deadlocked too. All async now.
- Frontend: `createTab` has a 10 s timeout, so a stall becomes the visible
  recovery card instead of an endless spinner; the view is re-laid-out right
  after creation (a freshly shown child webview can keep a blank surface).
- New `docs/COMPARISON.md`: how Chromium/Firefox/WebKit shells and the Tauri
  multiwebview example open a page, versus SeeBrowser, with the pitfall
  checklist that produced this fix.
- Version 2.2.2.

## v2.2.1 — search that always answers

- **Quick results (`see://results`).** When Google's page will not render, the
  same query is fetched and parsed **in Rust** from the plain-HTML endpoints of
  DuckDuckGo (HTML + Lite) and Mojeek, then rendered by SeeBrowser itself — real
  results, real links, no embedding, no CORS, no JavaScript requirement.
- **Stalled pages stop pretending.** A native view that never fires a load event
  now resolves after 12 s into a recovery card: *Show quick results* · *Try
  again* · *Open in system browser*. The toolbar spinner stops with it, so a
  blank page can no longer spin forever.
- **Always one keystroke away:** the omnibox offers a *Quick results* row for
  every query, the new-tab hero has a dedicated button, and the address bar
  footer documents `↓ ↵`.
- **About → Diagnostics** now lists the last load events (time, type, url) next
  to the host error, so a report of "it just loads forever" is decisive.
- Rust: new `search` module + `reqwest` (rustls, no OpenSSL), command
  `quick_search` with a 9 s timeout and engine fallback chain.
- Version 2.2.1.

## v2.2.0 — signed auto-update

- **In-app updates (Tauri updater).** The desktop app checks
  `releases/latest/download/latest.json` about 4 s after boot; when a newer
  signed build exists a chip appears in the toolbar (`Update 2.2.0`). One click
  downloads it, verifies the signature, installs and relaunches. Nothing runs in
  the background when you are up to date, and the browser demo never installs.
- `see://about → Updates` now reports the mode (“On — signed builds install
  themselves”), the installed version and a live status, with a
  *Download & install* action when an update is waiting.
- Bundling is signed only when `TAURI_SIGNING_PRIVATE_KEY` is configured
  (`createUpdaterArtifacts` is enabled by the workflow, not hard-coded), so
  releases keep building before the key exists. Setup steps: `docs/BUILD.md`.
- New Rust plugins: `tauri-plugin-updater`, `tauri-plugin-process`; capability
  scopes `updater:default` + `process:default` on the chrome window only.
- Version 2.2.0.

## v2.1.1 — desktop troubleshooting

- **A tab that cannot create its native view now says so.** The page area shows
  the exact error, a *Try again* button, *Open in system browser* and a link to
  diagnostics — never an empty rectangle. View creation is retried three times
  (350 ms / 700 ms backoff) before giving up.
- **see://about → Diagnostics** shows host kind, window size + DPI, the page-area
  rectangle, the number of open native views and the last host error, so a
  “pages don't load” report pins down bounds vs. IPC vs. engine in one screenshot.
- `engine_info` now serialises camelCase (`servoAvailable`/`servoNote`), so About
  finally reports the real engine/servo state instead of “unavailable”.
- Cmd/Ctrl+Shift+A (“Search Tabs” in the native menu) opens the command palette
  instead of doing nothing.
- Bumped to 2.1.1 so the fixed build is distinguishable from 2.1.0.

## v2.1.0 — English-first, faster feedback, visible failures

- **English is the primary UI language now.** `DEFAULT_SETTINGS.language` is
  `en`, the shell boots as `lang="en" dir="ltr"`, and the default speed dial is
  generated per language (`defaultSpeedDial`). Persian remains a first-class
  option with full RTL — switching it in Settings pins the choice
  (`settings.languagePinned`). Legacy stores (schema < 3) are migrated once, so
  an old profile no longer starts half-Persian.
- **Search feels immediate.** The tab title shows the search phrase instead of
  `google.com`, a fine indeterminate progress line runs under the toolbar while
  the page loads, and a calm placeholder (favicon + destination + shimmer) fills
  the page slot while the native view is still being created.
- **Suggestions no longer stall.** The Google JSONP round-trip times out after
  1.2 s (was 2.5 s) and the DuckDuckGo fallback aborts at 1.2 s (was 2.2 s), so
  the list never sits on a spinner.
- **No more invisible-hallucination surprises in the browser demo:** a `Demo`
  chip in the toolbar explains that window buttons (minimise/maximise/close), a
  native view per tab and real Google results only exist in the desktop build.
- **Fewer native round-trips while a page loads:** the view reconciler now
  remembers the last visibility/size it pushed, so a page that keeps firing
  `loading`/`title` events no longer sends one IPC call per open tab per event.
- The marketing site now defaults to English too.
- **Failures are visible now.** If the shell throws before the boot splash
  finishes, SeeBrowser shows a card with the error, a Reload button and a
  “copy details” button instead of a silent black window; later errors are
  logged without interrupting the session.
- **About → Check for updates** compares the running build with the newest
  GitHub release and links to it. (This is a manual check — there is no silent
  self-update yet; see “Auto-update” in docs/BUILD.md.)

## v2.0.0 — «آرام و روشن» · rebuilt from the ground up

A full rebuild of the browser chrome: new architecture, new design system and a
real Google Search integration. The Rust/Tauri core (native webviews, IPC
surface, portable store, Servo engine layer) is unchanged — see
[docs/AUDIT.md](docs/AUDIT.md) for the audit that drove every decision.

**Architecture**
- The 1,172-line `main.ts` monolith is gone. The UI is now 29 focused modules:
  `lib/` (bus, dom, host, state, store, i18n, search, util, types), `ui/`
  (sidebar, toolbar, omnibox, palette, menus, modal, popover, webview, wall,
  findbar, toast) and `pages/` (newtab, settings, history, bookmarks,
  downloads, about, shortcuts).
- `state.tabs` is the single source of truth. Operations publish typed events
  (`tabs · tab · active · settings · spaces · overlay`) and `ui/webview.ts`
  reconciles them onto the native views.
- Native webviews are now created **lazily** (only the tab you actually open) —
  restoring a 20-tab session no longer allocates 20 webviews.

**Google Search**
- Live autocomplete from Google over JSONP (no proxy, no CORS), cached, with a
  2.5 s timeout and a DuckDuckGo fallback; local suggestions (open tabs,
  bookmarks, history) always available.
- Google is the default engine, with a four-colour wordmark, the “G” glyph, an
  engine chip in the omnibox, engine cards in settings and a palette command.
- New tab page: 56 px Google field with live suggestions and “I'm feeling
  lucky”, 8 shortcuts in one row, recent pages, greeting and clock.

**Design**
- Complete token system (surfaces, text, lines, accent + accent-rgb, radii,
  shadows, motion) with 6 accent colours, dark/light themes and
  comfortable/compact density.
- Vazirmatn + Inter variable fonts **bundled** (no CDN, works offline); real
  RTL via logical properties; new icons for every action.
- Vertical sidebar with **Spaces**, pinned tabs, drag-to-reorder, and a rounded
  content panel; the window controls stay in the physical top-right corner.

**New features**
- Command palette (`Ctrl/⌘+K`) with actions, tabs, history, bookmarks, spaces,
  engine switching and web search.
- Spaces (per-space tab sets) with emoji + colour, rename/delete, move-to-space.
- Site popover (security, blocked count, zoom, copy/open external), blocker
  menu, find bar, toasts, window-controls, private tabs, session restore.

**Fixes**
- New-tab clock timer no longer leaks on every re-render.
- “Force dark mode” is now opt-in (it breaks images and `position: fixed`).
- Omnibox shows a short URL while idle and the full URL on focus (no focus race).
- Closing a tab — or turning it into an internal page — closes its webview,
  so no orphaned native views remain.
- Store schema v2 with default merging, caps for bookmarks/history/downloads and
  a debounced write; sessions now remember the space.
- Accessibility: `role="tab"`/`aria-selected`, global `:focus-visible`,
  reduced-motion support, better contrast, Escape/outside-click for every
  floating surface.

**Quality**
- `npm run build` = `tsc --noEmit` + `vite build`.
- `npm run smoke`: a real headless smoke test (esbuild bundle + JSDOM, 47 checks).
- New `web.yml` workflow runs type-check, build and smoke on every push/PR.

## v1.3.0 — 2026-10-28

Chrome-refresh UI + fixes:

- **Window controls fixed & moved to the top-right** — minimize,
  maximize/restore and close now run through dedicated Rust commands
  (no JS Window-API capability chain to fail silently), and the buttons
  are pinned to the physical top-right corner like Chrome on Windows in
  both LTR and RTL languages. Fullscreen (⋮ menu / F11) uses the same path.
- **New-tab (+) button right next to the tabs**, Chrome-style: the tab
  strip now shrink-wraps to its content instead of stretching, and tabs
  use the modern Chrome "floating pill" style with an accent underline
  for the active tab.
- **Search reliability** — navigation/page-open failures are no longer
  swallowed silently; a toast is shown and the tab can be retried. In the
  web-demo preview, Google/Brave searches (which block iframing) are
  routed through a frame-friendly endpoint and YouTube watch pages use
  the official embed player, so search visibly works there too.
- Removed the drag-region attribute from the tab bar container (it could
  swallow clicks); double-clicking the empty title-bar area now toggles
  maximization like Chrome; the active tab is auto-scrolled into view
  when the strip overflows.

## v1.2.0 — 2026-10-27

Portable builds + bug fixes:

- **Portable builds (no installation)** — `SeeBrowser_*_x64-portable.zip`
  (Windows) and `SeeBrowser_*_linux-portable.tar.gz`: unzip and run.
  A `portable.txt` marker makes the app keep *all* data (settings,
  bookmarks, history, profiles) in a `data/` folder next to the
  executable — nothing is written to `%APPDATA%`/home. The About page
  shows a "Portable" badge in this mode.
- **`SeeBrowser-website.zip`** is attached to every release so the site
  can be hosted on any static host/domain; the Pages workflow is now
  manual-only (`workflow_dispatch`).
- **Privacy fix:** a private tab's on-disk profile (`ephemeral/<tab>`)
  is now wiped when the tab closes.
- **Downloads:** percent-encoded file names are decoded, unsafe
  characters sanitized, and existing files are no longer overwritten
  (`file.zip` → `file (1).zip`, like Chrome).
- **Fix:** duplicate `tab_create` calls could reload a page; creation is
  now guarded on both the JS and Rust sides.
- History/bookmarks list clicks navigate the current tab (like Chrome);
  Ctrl/Cmd+click still opens a background tab.

## v1.1.0 — 2026-10-26

Chrome-polish & bugfix release:

- **Keyboard shortcuts now work while a web page has focus** (hidden native
  accelerator menu in Rust: Ctrl+T/W/L/F/H/J/D/R/P, zoom, Ctrl+Tab, Ctrl+1–9,
  F11 fullscreen, F12, …) with double-fire protection
- **Tab search** dropdown (button + `Ctrl+Shift+A`): open tabs & recently closed
- **Site information** popup from the lock icon: connection security, blocked
  count, engine, Copy URL / Open in system browser
- New tabs open **right after the current tab** (like Chrome); `Alt+Enter`
  opens the typed address in a new tab; "Switch to this tab" omnibox suggestion
- Omnibox **zoom chip** (click to reset), downloads **unseen badge**, first-click
  select-all in the address bar, `Esc` stops loading
- Speed Dial on the New Tab page is now editable (add/remove shortcuts)
- Tabs: close button on hover/active only, narrower minimum width, thin
  scrollbars, globe fallback icon, drag the window by the empty tab strip
- Fixes: toast was hidden behind the native page view (now shown in the chrome
  strip); ghost placeholder while menus cover the page; New-Tab clock timer
  leak; internal tab titles now follow language changes; choosing the Servo
  engine explains its custom-build requirement

## v1.0.0 — 2026-10-26

First release of SeeBrowser 🎉

- Chrome-like multi-tab browsing — one native webview per tab (Tauri multi-webview, Rust)
- Pluggable rendering engines: **Chromium/WebKit WebView** (default) + **Servo/libservo** (experimental)
- Dark mode everywhere: dark/light/system UI + forced dark mode for websites
- Search engines: **Google** & **Brave** (+ DuckDuckGo, Bing) with omnibox suggestions
- Bookmarks, history, downloads managers; bookmarks bar; session restore
- Ad & tracker blocker with per-page counter
- Private tabs (isolated storage, no history)
- Deep customization: accent color, density, vertical tabs, homepage, startup mode,
  default zoom, User-Agent presets, custom CSS injection
- Persian (RTL) + English UI
- Find-in-page, zoom, print, DevTools (F12), full keyboard shortcuts
- Installers for Windows (.exe/.msi), macOS (.dmg), Linux (.AppImage/.deb) via GitHub Actions
