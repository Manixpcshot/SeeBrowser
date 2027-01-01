## SeeBrowser v2.2.1 — جست‌وجویی که همیشه جواب می‌دهد

**مشکل «لوده می‌شه و هیچی نمی‌آد» ریشه‌کن شد:** حالا اگر نمایشگر نتواند صفحهٔ گوگل را باز کند،
خود SeeBrowser نتایج واقعی را می‌آورد و نشان می‌دهد.

### ✨ تازه در ۲.۲.۱

- ⚡ **نتایج سریع (`see://results`)** — همان جست‌وجو در **Rust** از نسخهٔ سادهٔ HTML
  DuckDuckGo (HTML و Lite) و Mojeek گرفته و پارس می‌شود و SeeBrowser خودش رندر می‌کند:
  نتایج و لینک واقعی، بدون iframe، بدون CORS، بدون نیاز به جاوااسکریپت.
- ⏳ **صفحهٔ گیرکرده دیگر الکی لود نمی‌کند** — اگر تا ۱۲ ثانیه رویداد پایان بارگذاری نیاید،
  کارت نجات می‌آید: **نمایش نتایج سریع** · **تلاش دوباره** · **باز کردن در مرورگر سیستم**
  (اسپینر نوار ابزار هم همان‌جا می‌ایستد).
- ⌨️ **همیشه یک کلید فاصله دارد** — در نوار آدرس برای هر عبارت ردیف «نتایج سریع» هست
  (`↓ ↵`)، در صفحهٔ تب جدید هم دکمهٔ مخصوص خودش.
- 🩺 **درباره → عیب‌یابی** حالا آخرین رویدادهای بارگذاری (زمان، نوع، آدرس) را نشان می‌دهد.
- 🔧 Rust: ماژول `search` + `reqwest` (rustls)، فرمان `quick_search` با تایم‌اوت ۹ ثانیه و
  زنجیرهٔ موتورهای جایگزین.

### ⬇️ دانلود

- 🪟 `SeeBrowser_2.2.1_x64-setup.exe` (نصاب — از نسخهٔ ۲.۲.۰ به بعد خودکار به‌روز می‌شود) ·
  `…_x64_en-US.msi` · `…_x64-portable.zip`
- 🐧 `…_amd64.AppImage` · `.deb` · `.rpm` · `…_linux-portable.tar.gz`
- 🍎 `.dmg` (اگر رانر مک آماده باشد)
- 🌐 `SeeBrowser-website.zip`

---

**English.** v2.2.1 makes search always answer. If the native view cannot render Google, the same query is
fetched and parsed in Rust from the plain-HTML endpoints of DuckDuckGo (HTML + Lite) and Mojeek, then rendered
by SeeBrowser itself (`see://results`) — real links, no iframe, no CORS, no JavaScript needed. A page that never
finishes loading now resolves after 12 s into a recovery card (Show quick results / Try again / Open in system
browser) and the spinner stops. Quick results are one keystroke away from the omnibox (`↓ ↵`) and from the new-tab
hero. About → Diagnostics lists the last load events. New Rust `search` module + `reqwest` (rustls), command
`quick_search` with a 9 s timeout and an engine fallback chain.
