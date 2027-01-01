# Building SeeBrowser

## Prerequisites

| Tool | Version | Notes |
|---|---|---|
| Rust | stable (via [rustup](https://rustup.rs)) | `rustup default stable` |
| Node.js | 22.22+ | required by the smoke test (jsdom 31) |
| Windows only | MSVC Build Tools + WebView2 Runtime | WebView2 ships with Windows 11 / Edge; the SeeBrowser installer bootstraps it if missing |
| Linux only | `libwebkit2gtk-4.1-dev libappindicator3-dev librsvg2-dev patchelf` | `sudo apt install …` |
| macOS only | Xcode Command Line Tools | `xcode-select --install` |

## Development

```bash
npm install
npm run tauri dev        # full app with hot-reload
npm run dev              # browser UI only, in "web demo" mode (iframe tabs)
```

### Scripts

| Script | What it does |
|---|---|
| `npm run dev` | Vite on `0.0.0.0:5173`, demo host (iframe tabs, `localStorage`) |
| `npm run build` | `tsc --noEmit` **and** `vite build` → `dist/` |
| `npm run preview` | serve the production bundle |
| `npm run smoke` | headless smoke test: esbuild bundle of `src/main.ts` + JSDOM, 20 assertions |
| `npm run tauri …` | Tauri CLI (`dev`, `build`, `icon`) |

Fonts are **bundled** (`@fontsource-variable/vazirmatn`, `@fontsource-variable/inter`) — no
network access is required at runtime and nothing is loaded from a CDN.

### Source layout

```
src/lib/    state model, store, host bridge, i18n, search, DOM helpers
src/ui/     sidebar, toolbar, omnibox, palette, menus, popover, modal, webview, …
src/pages/  new tab, settings, history, bookmarks, downloads, about, shortcuts
src/styles/ base tokens, chrome, pages, overlays
```
Architecture and design rules: [AUDIT.md](AUDIT.md), [DESIGN.md](DESIGN.md).

The web-demo mode (plain `npm run dev`) is handy for UI work: the same
chrome UI runs in any browser; tabs use iframes and storage uses
localStorage. Some sites refuse iframe embedding there — the desktop app
has no such limit.

## Production build (installers)

```bash
npm run tauri build
```

Outputs (in `src-tauri/target/release/bundle/`):

- **Windows:** `nsis/SeeBrowser_*_x64-setup.exe`, `msi/SeeBrowser_*.msi`
- **macOS:** `dmg/SeeBrowser_*.dmg`, `macos/SeeBrowser.app`
- **Linux:** `appimage/SeeBrowser_*.AppImage`, `deb/SeeBrowser_*.deb`

## Releasing (maintainers)

Releases are fully automated by GitHub Actions:

```bash
# bump version in package.json + src-tauri/Cargo.toml + src-tauri/tauri.conf.json, then:
git tag v2.0.0
git push origin v2.0.0
```

Releases need the workflow token to be allowed to write: **Settings → Actions →
General → Workflow permissions → “Read and write permissions”**. Without it the
`Build & publish release` step stops with *“Resource not accessible by
integration”* (it cannot create the release or upload assets).

`.github/workflows/web.yml` (type-check + build + smoke, no Rust needed) runs on
every push/PR as a first line of defence. `.github/workflows/release.yml` builds all three platforms and publishes a
GitHub Release with the installers. Every push also runs
`.github/workflows/build.yml`, whose artifacts can be downloaded from the
run page. The website (`website/`) deploys to GitHub Pages via
`.github/workflows/pages.yml` and automatically links the latest release.

## Version pairing

The Tauri CLI aborts the build when the `tauri` **crate** and the
`@tauri-apps/api` **npm package** resolve to different major.minor versions
("Found version mismatched Tauri packages"). Both are therefore pinned to the
same minor:

| side | pin |
| --- | --- |
| `src-tauri/Cargo.toml` | `tauri = "~2.13"` (caret would allow 2.14 → break) |
| `package.json` | `@tauri-apps/api: "~2.13.0"`, `@tauri-apps/cli: "^2.13.1"` |

When bumping Tauri, bump **both** in the same commit.

## Auto-update

SeeBrowser ships the signed-update pipeline of Tauri 2 (`tauri-plugin-updater` +
`tauri-plugin-process`). Behaviour:

- ~4 s after boot the desktop app asks
  `https://github.com/Manixpcshot/SeeBrowser/releases/latest/download/latest.json`.
  If a newer **signed** build exists, a chip appears in the toolbar
  (`Update 2.2.0`); one click downloads it, verifies the signature, installs
  and relaunches. Nothing happens when you are up to date.
- `see://about → Check for updates` runs the same check on demand and shows the
  result; in the browser demo it falls back to comparing with the newest GitHub
  release (no install).
- The public key lives in `tauri.conf.json → plugins.updater.pubkey`; the
  private half never enters the repository.

### One-time setup (maintainer)

1. Generate a key pair **once** (keep the private half safe — losing it means
   no further updates can be signed):

   ```bash
   npm run tauri signer generate -w ~/.seebrowser/updater.key
   ```

   The matching public key is already committed; regenerate and replace
   `plugins.updater.pubkey` only if you rotate the key.
2. Add the private key to the repository so CI can sign builds:
   **Settings → Secrets and variables → Actions → New repository secret**
   - `TAURI_SIGNING_PRIVATE_KEY` — contents of `~/.seebrowser/updater.key`
   - `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` — only if you set a password
3. That's it. `.github/workflows/release.yml` turns on
   `bundle.createUpdaterArtifacts` only when the secret exists (the bundler
   refuses to build updater artifacts unsigned), so releases keep working
   before and after this step; signed `latest.json` + `*.sig` files are attached
   to every release automatically from then on.

### Caveats

- Only the **NSIS** (`.exe`) and **AppImage** builds self-update; MSI, `.deb`
  and `.rpm` installs must be replaced by downloading the new package.
- The updater endpoint must be reachable over HTTPS; the app never accepts an
  update whose signature does not match `pubkey`.

## Icons

Master icon: `src-tauri/icons/app-icon.png` (1024×1024, generated by
`scripts/make-logo.py`, needs `pip install pillow`). Regenerate all
platform sizes with:

```bash
python3 scripts/make-logo.py
npm run icons            # = tauri icon src-tauri/icons/app-icon.png
```

## Troubleshooting

- **`WebView2` errors on old Windows** — install the
  [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/) (the
  SeeBrowser NSIS installer does this automatically for end users).
- **Linux: `webkit2gtk-4.1 not found`** — install the header package listed
  above; on some distros it is `libwebkit2gtk-4.1-dev`, on Fedora
  `webkit2gtk4.1-devel`.
- **Tabs show a blank area in dev** — make sure you run `npm run tauri dev`
  (not only the Vite server) for native webviews.
- **Servo build** — see [SERVO.md](SERVO.md).
