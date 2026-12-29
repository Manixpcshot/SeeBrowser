## SeeBrowser v2.2.0 — auto-update

**از این نسخه به بعد، برنامه خودش می‌فهمد نسخهٔ تازه‌ای آمده و با یک کلیک به‌روز می‌شود** — با امضای
رمزنگاری‌شده، یعنی هیچ بسته‌ای بدون تأیید امضا نصب نمی‌شود.

### ✨ تازه در ۲.۲

- 🔄 **به‌روزرسانی درون‌برنامه‌ای** — حدود ۴ ثانیه بعد از باز شدن، نسخهٔ دسکتاپ فایل
  `releases/latest/download/latest.json` را می‌پرسد؛ اگر نسخهٔ تازه‌ترِ *امضاشده* باشد، چیزی در نوار ابزار
  ظاهر می‌شود: **Update 2.2.0**. یک کلیک = دانلود + بررسی امضا + نصب + راه‌اندازی مجدد.
  اگر به‌روز باشید هیچ کاری در پس‌زمینه انجام نمی‌شود و نسخهٔ وب هرگز چیزی نصب نمی‌کند.
- 🧾 **درباره → به‌روزرسانی‌ها** — روش (روشن/دستی)، نسخهٔ نصب‌شده و وضعیت زندهٔ بررسی؛
  وقتی نسخهٔ تازه باشد دکمهٔ «دانلود و نصب» همان‌جا هست.
- 🔐 **امضا** — کلید عمومی در `tauri.conf.json` است و کلید خصوصی هرگز در مخزن قرار نمی‌گیرد؛
  بیلد فقط وقتی artifact به‌روزرسانی می‌سازد که کلید در CI موجود باشد (`docs/BUILD.md`).

> به‌روزرسانی خودکار برای بستهٔ **NSIS (exe)** و **AppImage** کار می‌کند. نسخهٔ `msi`، `deb` و `rpm`
> باید مثل قبل با دانلود بستهٔ تازه جای‌گزین شود.

### ⬇️ دانلود

- 🪟 `SeeBrowser_2.2.0_x64-setup.exe` (نصاب، از این به بعد خودبه‌خود به‌روز می‌شود) ·
  `SeeBrowser_2.2.0_x64_en-US.msi` · `SeeBrowser_2.2.0_x64-portable.zip`
- 🐧 `SeeBrowser_2.2.0_amd64.AppImage` · `.deb` · `.rpm` · `SeeBrowser_2.2.0_linux-portable.tar.gz`
- 🍎 `.dmg`
- 🌐 `SeeBrowser-website.zip` · سورس‌کد

---

**English.** v2.2.0 adds signed in-app updates: about 4 s after boot the desktop build asks
`releases/latest/download/latest.json`, and if a newer **signed** build exists an `Update 2.2.0` chip appears in
the toolbar — one click downloads, verifies the signature, installs and relaunches. `see://about → Updates`
shows the mode, the installed version and a live status. The private signing key never enters the repository;
the release workflow only emits updater artifacts (latest.json + .sig) when `TAURI_SIGNING_PRIVATE_KEY` is set.
Self-update applies to the NSIS installer and the AppImage; MSI/deb/rpm are replaced by downloading the package.
