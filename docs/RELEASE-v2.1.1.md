## SeeBrowser v2.1.1 — desktop troubleshooting

این نسخه برای همان مشکلی است که گفتید: «برنامه باز می‌شود ولی صفحه‌ها لود نمی‌شوند». حالا اگر ساخت نمایشگر
نیتیو یک تب شکست بخورد، **خودِ برنامه دلیلش را نشان می‌دهد** — دیگر هیچ‌جا مستطیل خالی نمی‌ماند.

### 🔧 در این نسخه

- **خطای تب، با متن دقیق** — اگر `WebView` برای یک تب ساخته نشود، ناحیهٔ صفحه کارت خطا با متن خطای
  Rust، دکمهٔ «تلاش دوباره»، «باز کردن در مرورگر سیستم» و لینک «عیب‌یابی» نشان می‌دهد.
  ساخت نمایشگر سه بار (با ۳۵۰ و ۷۰۰ میلی‌ثانیه فاصله) تلاش می‌شود.
- **About → Diagnostics** — میزبان (`tauri`/`demo`)، اندازهٔ پنجره و DPI، مستطیل ناحیهٔ صفحه، تعداد
  نمایشگرهای باز و آخرین خطا. یک اسکرین‌شات از این کارت دقیقاً می‌گوید مشکل از ابعاد است، از IPC یا از موتور.
- **رفع باگ گزارش موتور** — `engine_info` با نام‌های camelCase سریال می‌شود؛ قبلاً صفحهٔ درباره به‌جای وضعیت
  واقعی موتور/Servo، «در دسترس نیست» نشان می‌داد.
- **`Ctrl/⌘+Shift+A`** (Search Tabs در منوی بومی) حالا پالت فرمان را باز می‌کند (قبلاً هیچ نمی‌کرد).

### 🩺 اگر صفحه‌ها هنوز لود نشدند

۱. `see://about` را باز کنید (دکمهٔ لوگو در نوار کنار یا درباره از منو) و از کارت **Diagnostics** عکس بگیرید.
۲. اگر کارت خطای تب آمد، متن داخل کادر خطا را بفرستید — همان پیام دقیقاً نقطهٔ خرابی است.
۳. تا رسیدن پاسخ، دکمهٔ **«باز کردن در مرورگر سیستم»** همان صفحه را بیرون از SeeBrowser باز می‌کند.

### ⬇️ دانلود

- 🪟 `SeeBrowser_2.1.1_x64-setup.exe` (نصاب) · `SeeBrowser_2.1.1_x64_en-US.msi` · `…_x64-portable.zip`
- 🐧 `SeeBrowser_2.1.1_amd64.AppImage` · `.deb` · `.rpm` · `…_linux-portable.tar.gz`
- 🍎 `.dmg`
- 🌐 `SeeBrowser-website.zip` · سورس‌کد (zip/tar.gz)

---

**English.** v2.1.1 makes desktop failures explain themselves: a tab whose native view cannot be created
shows the exact error with *Try again*, *Open in system browser* and a diagnostics link (creation is retried
three times), and **see://about → Diagnostics** reports the host, window size + DPI, the page-area rectangle,
open native views and the last host error. It also fixes `engine_info` serialisation (camelCase) and makes
Cmd/Ctrl+Shift+A open the command palette.
