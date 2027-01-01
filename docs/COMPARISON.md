# How SeeBrowser opens a page — and how the real browsers do it

This note exists because "the page never appeared" was a real, reproducible bug.
Instead of guessing, SeeBrowser's tab code was compared against reference
implementations (Chromium, Firefox, the Tauri multiwebview example, the WRY
runtime sources). The comparison found the cause, and this file records the
result so nobody has to rediscover it.

## 1. The models, side by side

| Project | Unit that renders a page | Where the UI lives | Isolation |
| --- | --- | --- | --- |
| **Chromium / Edge / Brave** | A renderer **process** per site instance, composited by the browser process | Its own views (not a webview) drawn by the browser process | Site isolation + sandbox |
| **Firefox** | `docshell` per tab inside a content process (`e10s`/Fission) | XUL/HTML chrome in the parent process | Process per site + sandbox |
| **WebKitGTK / WKWebView shells** | A `WebKitWebView` per tab, parented into a GTK container / `NSView` | The shell app's own container | Web process per view |
| **Tauri (WRY) app with child webviews** — *this is us* | One native webview **per tab**, added as a *child* of the window that also hosts the chrome webview | The chrome is itself a webview (`main`) | Same engine process; separate profiles only for private tabs |
| **Electron / CEF shells** | One `BrowserView`/`WebContents` per tab inside one window | The chrome window is a web page | Shared process (unless `--site-per-process`) |

SeeBrowser is deliberately in the Tauri row: Rust + the platform engine
(WebView2/Chromium on Windows, WKWebView on macOS, WebKitGTK on Linux), no
bundled Chromium, no Electron — that constraint is a product requirement.

## 2. What the reference implementation does (tauri `examples/multiwebview`)

```rust
let window = tauri::window::WindowBuilder::new(app, "main").build()?;
let _webview = window.add_child(
    tauri::webview::WebviewBuilder::new("main1", url).auto_resize(),
    LogicalPosition::new(0., 0.),
    LogicalSize::new(width / 2., height / 2.),
)?; // ← inside setup(), or inside an *async* command
```

Two properties matter:

1. **`add_child` is called where it cannot run on the UI thread** — `setup()`
   (before the event loop starts) or an `async` command.
2. The Tauri API docs say so explicitly, on `WebviewBuilder::new`:

   > On Windows, this function deadlocks when used in a **synchronous command**
   > or event handlers (tauri-apps/wry#583). You should use `async` commands and
   > separate threads when creating webviews.

## 3. The bug this comparison exposed

`src-tauri/src/commands.rs` had:

```rust
#[tauri::command]
pub fn tab_create(app: AppHandle, window: Window, …) {   // ← synchronous
    window.add_child(builder, …)                          // ← blocks until the UI thread runs it
}
```

A synchronous Tauri command already runs **on the runtime/UI thread**. So
`add_child` posted a job to the thread it was blocking and then waited for it:
a deadlock. Consequences the user actually saw:

* no page view was ever created (`hostDiagnostics().views` stayed empty);
* the `invoke("tab_create")` promise never resolved, so the UI kept its
  "loading" ghost and toolbar spinner forever;
* the app felt frozen ("گیر می‌کند") while the settings/history UI still
  responded to already-queued work.

The same class of bug existed in **`window_toggle_maximize`** and
**`window_toggle_fullscreen`** (`is_maximized()` / `is_fullscreen()` are
blocking `window_getter!` round-trips into the event loop) and in
**`tab_devtools`** (`is_devtools_open()` is also a blocking getter).

### The fix

| Command | Before | Now |
| --- | --- | --- |
| `tab_create` | `fn` + `add_child` | **`async fn`**, window resolved from `AppHandle` inside the body |
| every `tab_*` operation | `fn` | **`async fn`** (they all talk to the runtime message loop) |
| `window_minimize/maximize/fullscreen/close` | `fn` + blocking getters | **`async fn`** |
| `tab_devtools` | `fn` + blocking getter | **`async fn`** |

Also added, on the JS side (`src/ui/webview.ts`): a **10 s timeout** around
`createTab` so any future stall becomes the visible *"this page isn't loading"*
card (with quick results) instead of an endless spinner, plus two extra
re-layout nudges after creation, because a freshly shown child webview can keep
a blank surface until it is laid out again.

## 4. Pitfall checklist (verified against the sources above)

| Pitfall | Chromium/WebKit behaviour | SeeBrowser |
| --- | --- | --- |
| Creating a view on the UI thread | n/a (browser process spawns renderers) | ✅ async commands only |
| View created before layout has a size | first frame is clipped | ✅ bounds clamped to ≥1 px and re-applied after create + on `ResizeObserver` |
| Hidden view keeps painting / steals input | show/hide is compositor-level | ✅ `set_visible` only for the active tab, overlays hide it |
| DPI scaling | physical vs logical confusion shifts/clips views | ✅ bounds are logical px from `getBoundingClientRect()`, which is what `add_child` expects |
| Popup windows (`target=_blank`) | new tab in the same window | ✅ `on_new_window` → new SeeBrowser tab |
| Downloads | browser download manager | ✅ `on_download` → OS Downloads + toast |
| Page never loads (DNS/TLS/captcha/hang) | error page | ✅ 12 s stall detector → recovery card → in-app quick results (DuckDuckGo/Mojeek, fetched in Rust) |
| Cookies for private tabs | incognito profile | ✅ per-tab `data_directory` + `incognito` |
| Ads/trackers | extension or engine list | ✅ host-based blocker in `on_navigation` |
| Crash isolation per tab | separate processes | ❌ not possible in the WRY model — one engine process per webview, a hung page is killed with *Stop* / recovery card |

## 5. How this was verified without a GUI

* `cargo` compiles + `tauri build` packages on Windows, macOS and Linux in CI
  (`.github/workflows/build.yml`), and the release workflow ships the same
  three bundles.
* `npm run smoke` runs the chrome in jsdom (49 checks) including the quick
  results page.
* The Rust comment on `tab_create` names the upstream issue, so a future
  refactor cannot silently reintroduce the sync command.

The one thing no CI can prove is the OS compositor: a child webview must be
*created off the UI thread* (fixed) and *sized after layout* (covered). If a
build still shows an empty page area, `see://about → Diagnostics` now lists the
last load events, which distinguishes "never created" from "created, never
loaded" in one glance.
