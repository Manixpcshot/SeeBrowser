## SeeBrowser v2.1.0 — English-first, faster feedback, visible failures

زبان اصلی رابط حالا **انگلیسی** است (فارسی کامل و یک انتخاب دورتر)، جستجو بازخورد فوری می‌دهد، و اگر برنامه
در شروع کار نکند دیگر پنجرهٔ سیاه بی‌پیام نمی‌بینید.

فهرست کامل تغییرات: [`CHANGELOG.md`](https://github.com/Manixpcshot/SeeBrowser/blob/main/CHANGELOG.md) ·
بازبینی نسخهٔ ۱.۳ و تصمیم‌های بازسازی: [`docs/AUDIT.md`](https://github.com/Manixpcshot/SeeBrowser/blob/main/docs/AUDIT.md)

### ✨ تازه در ۲.۱

- 🇬🇧 **انگلیسی، زبان اصلی رابط** — پوسته با `lang="en" dir="ltr"` بالا می‌آید، صفحهٔ تب جدید هم یکدست
  انگلیسی است (YouTube/Wikipedia/News/…)، و پروفایل‌های قدیمی یک‌بار به انگلیسی مهاجرت می‌کنند.
  فارسی همچنان درجه‌یک است (RTL، فونت وزیرمتن، اعداد/تاریخ `Intl`) و انتخاب شما دیگر بازنویسی نمی‌شود.
- ⚡ **جستجوی فوری‌تر** — عنوان تب عبارت جستجو را نشان می‌دهد (نه `google.com`)، یک نوار پیشرفت نازک زیر
  نوار ابزار و یک کارت «در حال باز شدن» با آیکون و آدرس مقصد تا آماده‌شدن صفحه، مهلت پیشنهادهای گوگل
  ۱٫۲ ثانیه (قبلاً ۲٫۵)، و حذف ده‌ها فراخوانی IPC تکراری در زمان لود.
- 🧯 **خطاهای قابل‌دیدن** — اگر رابط قبل از پایان بوت خطا بدهد، کارت خطا با متن خطا، دکمهٔ «بارگذاری مجدد»
  و «کپی جزئیات» نمایش داده می‌شود؛ خطاهای بعدی فقط لاگ می‌شوند.
- 🔄 **بررسی به‌روزرسانی** در صفحهٔ درباره — نسخهٔ اجرا‌شده را با آخرین ریلیز گیت‌هاب مقایسه می‌کند.
  (بررسی دستی است؛ به‌روزرسانی خودکار هنوز فعال نیست — بخش «Auto-update» در `docs/BUILD.md`.)
- 🏷 چیپ `Demo` در حالت وب توضیح می‌دهد کدام قابلیت‌ها فقط در نسخهٔ دسکتاپ وجود دارند.

### ⬇️ دانلود

- 🪟 **Windows 10/11 (x64):** `SeeBrowser_2.1.0_x64-setup.exe` (نصاب) یا `SeeBrowser_2.1.0_x64_en-US.msi`
- 🎒 **Windows پرتابل:** `SeeBrowser_2.1.0_x64-portable.zip` — باز کنید و `SeeBrowser.exe` را اجرا کنید
- 🐧 **Linux:** `SeeBrowser_2.1.0_amd64.AppImage` · `…_amd64.deb` · `…-1.x86_64.rpm` · `…_linux-portable.tar.gz`
- 🍎 **macOS:** فایل `.dmg`
- 🌐 **وب‌سایت:** `SeeBrowser-website.zip`
- 📄 **سورس‌کد:** `Source code (zip)` / `Source code (tar.gz)`

> نیازمندی ویندوز: WebView2 Runtime (روی ویندوز ۱۱ و ویندوز ۱۰ به‌روز از پیش نصب است).
> اگر برنامه بالا نیامد، حالا کارت خطا با متن دقیق نشان داده می‌شود — همان متن را برای رفع سریع بفرستید.

---

**English.** SeeBrowser 2.1 makes English the primary UI language (Persian stays first-class and selectable),
makes searching feel immediate (the tab title shows the query, a progress line and an “opening…” card appear at
once, suggestions time out after 1.2 s, fewer native IPC round-trips while a page loads), shows a readable error
card when the shell fails to boot instead of a silent black window, and adds **About → Check for updates**
(manual check against the newest GitHub release; no silent self-update yet).
Built with Rust + Tauri; rendering engines: Chromium/WebKit WebView (default) + Servo (experimental).
