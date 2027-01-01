## SeeBrowser v2.2.2 — دلیل واقعیِ «هیچ‌وقت باز نمی‌شد»

**ریشه پیدا شد.** مقایسهٔ کدمان با اگزَمپل رسمی Tauri و سورس wry نشان داد
`tab_create` یک فرمان **sync** بود و `add_child` صدا می‌زد؛ `add_child` تا وقتی
رشتهٔ اصلی (UI) آن را اجرا نکند برنمی‌گردد — و فرمان sync خودش روی همان رشته
اجرا می‌شد. یعنی **بن‌بست**: نه ویو ساخته می‌شد، نه پرامیس `invoke` جواب می‌داد.
خودِ Tauri این را روی `WebviewBuilder::new` نوشته است (tauri-apps/wry#583).

### ✨ تازه در ۲.۲.۲

- 🧵 **همهٔ فرمان‌های `tab_*` و پنجره `async` شدند** — ساخت ویو از رشتهٔ
  جداگانه انجام می‌شود؛ صفحه باید فوراً ظاهر شود.
- 🪟 **فریزهای نوار عنوان هم رفع شد**: `is_maximized()`، `is_fullscreen()` و
  `is_devtools_open()` هم getterهای بلاک‌کننده‌اند؛ دکمهٔ بزرگ‌کردن، تمام‌صفحه
  و F12 هم بن‌بست می‌کردند. حالا async هستند.
- ⏱ **تایم‌اوت ۱۰ ثانیه‌ای ساخت ویو** در سمت UI: اگر باز هم چیزی گیر کرد،
  کارت «این صفحه باز نمی‌شود» + نتایج سریع می‌آید، نه اسپینر ابدی.
- 🧭 **رسمی‌سازی مجدد چیدمان** بلافاصله بعد از ساخت (ویوی تازه‌ساخته‌شده روی
  ویندوز/مک می‌تواند سطح خالی نگه دارد).
- 📄 `docs/COMPARISON.md` — مقایسهٔ مدل ما با Chromium، Firefox، WebKit و اگزَمپل
  multiwebview تائوری + چک‌لیست دام‌ها و اینکه هر کدام کجا پوشش داده شده.
- نسخه ۲.۲.۲.

### ⬇️ دانلود

- 🪟 `SeeBrowser_2.2.2_x64-setup.exe` · `…_x64_en-US.msi` · `…_x64-portable.zip`
- 🐧 `…_amd64.AppImage` · `.deb` · `.rpm` · `…_linux-portable.tar.gz`
- 🍎 `…_aarch64.dmg`
- 🌐 `SeeBrowser-website.zip`

---

**English.** v2.2.2 fixes the real reason pages never appeared: `tab_create` was a *synchronous* Tauri
command calling `Window::add_child`, which blocks until the UI thread runs it — a deadlock, documented by Tauri
on `WebviewBuilder::new` (wry#583). Every `tab_*` command and the title-bar commands are now `async`;
`is_maximized`/`is_fullscreen`/`is_devtools_open` were blocking getters too, so maximize, full screen and F12
froze as well. The UI also timeouts view creation after 10 s (recovery card with quick results) and re-applies
layout right after creation. `docs/COMPARISON.md` compares our model with Chromium, Firefox, WebKit shells and
the official multiwebview example, including the pitfall checklist behind this fix.
