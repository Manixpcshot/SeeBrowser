## SeeBrowser v2.0.0 — «آرام و روشن»

بازسازی کامل مرورگر: پوستهٔ رابط از صفر، طراحی تازه و اتصال واقعی به **Google**.
هستهٔ Rust (وب‌ویوی نیتیو برای هر تب، ذخیره‌سازی JSON اتمیک، حالت پرتابل، لایهٔ موتور) همان هستهٔ محکمی است که از قبل داشتیم.
فهرست کامل تغییرات: [`CHANGELOG.md`](https://github.com/Manixpcshot/SeeBrowser/blob/main/CHANGELOG.md) ·
بازبینی نسخهٔ قبلی و تصمیم‌های این نسخه: [`docs/AUDIT.md`](https://github.com/Manixpcshot/SeeBrowser/blob/main/docs/AUDIT.md)

### ✨ تازه در ۲.۰

- 🔎 **جستجو با Google** — پیشنهاد زندهٔ گوگل (JSONP، بدون سرور میانی)، چیپ موتور در نوار نشانی، کادر ۵۶px در تب جدید، «حس شانس» و آیکون سایت‌ها از سرویس گوگل
- ▦ **نوار کنار با فضاها** — تب‌های عمودی، سنجاق‌کردن، درگ برای جابه‌جایی و گروه‌بندی تب‌ها در فضاها
- ⌘ **پالت فرمان** با `Ctrl/⌘+K` — فرمان‌ها، تب‌ها، تاریخچه، نشانک‌ها، فضاها و جستجوی وب
- 🎨 **طراحی توکن‌محور** — ۶ رنگ تأکیدی، تیره/روشن، دو تراکم، فونت‌های وزیرمتن + Inter به‌صورت بسته‌بندی‌شده (بدون CDN) و RTL واقعی
- ⚡ **وب‌ویوی تنبل** — بازگرداندن ۲۰ تب فقط یک وب‌ویو می‌سازد
- 🛡 مسدودکنندهٔ تبلیغ/ردیاب با شمارندهٔ هر صفحه، تب خصوصی، نوار یافتن، حالت تیرهٔ اجباری اختیاری
- 🧪 **کیفیت** — `tsc + vite build`، تست دود ۴۵ مرحله‌ای (JSDOM) و CI تازهٔ وب

### 📦 فایل‌های این نسخه

- `Source code (zip)` / `Source code (tar.gz)` — سورس‌کد کامل (خودکار توسط گیت‌هاب)
- `SeeBrowser-website.zip` — سایت معرفی، آمادهٔ آپلود روی هر هاست استاتیک

> نصب‌کننده‌های دسکتاپ (Windows `exe/msi` + پرتابل، macOS `dmg`، Linux `AppImage/deb/rpm` + پرتابل)
> توسط `.github/workflows/release.yml` ساخته و به همین صفحه اضافه می‌شوند.

---

**English.** SeeBrowser 2.0 is a from-scratch rebuild of the browser chrome: a space-based vertical sidebar, a command palette (`Ctrl/⌘+K`), a token-based design system with bundled Vazirmatn + Inter and first-class RTL, lazily created native webviews, and a real **Google Search** integration (live JSONP autocomplete, engine chip, favicon service). Built with Rust + Tauri; rendering engines: Chromium/WebKit WebView (default) + Servo (experimental — see `docs/SERVO.md`).
