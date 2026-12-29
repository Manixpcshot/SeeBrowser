<div align="center">
  <img src="website/assets/logo.png" width="120" alt="SeeBrowser" />
  <h1>SeeBrowser</h1>
  <p><b>مرورگر وب اوپن‌سورس، آرام و روشن — ساخته‌شده با Rust</b></p>
  <p>A calm, beautiful, open-source web browser built with <b>Rust</b> + <b>Tauri</b>, wired to <b>Google Search</b>.</p>
  <p>
    <a href="https://github.com/Manixpcshot/SeeBrowser/releases"><img alt="Release" src="https://img.shields.io/github/v/release/Manixpcshot/SeeBrowser?display_name=tag&style=flat-square"></a>
    <img alt="License MIT" src="https://img.shields.io/badge/license-MIT-2dd4bf?style=flat-square">
    <img alt="Rust" src="https://img.shields.io/badge/Rust-%F0%9F%A6%80-orange?style=flat-square">
    <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-2.0-3178c6?style=flat-square">
    <img alt="Platforms" src="https://img.shields.io/badge/Windows%20%7C%20macOS%20%7C%20Linux-8b5cf6?style=flat-square">
  </p>
  <p>
    <a href="#-امکانات">✨ امکانات</a> ·
    <a href="#-جستجو-با-google">🔎 Google</a> ·
    <a href="#-معماری">🧱 معماری</a> ·
    <a href="#-بیلد-از-روی-سورسکد">🛠️ بیلد</a> ·
    <a href="docs/AUDIT.md">🔍 بازبینی ۱.۳ → ۲.۰</a> ·
    <a href="docs/DESIGN.md">🎨 طراحی</a> ·
    <a href="docs/SERVO.md">🦀 Servo</a>
  </p>
</div>

---

## ✨ امکانات

- **نوار کنار عمودی با «فضاها»** — تب‌ها مثل Zen/Arc در ستون کنار می‌نشینند؛ هر فضا (شخصی، کار، …) تب‌های خودش را دارد.
  تب‌ها را با درگ جابه‌جا کنید، سنجاق کنید، تکثیر کنید یا به فضای دیگری منتقل کنید.
- **جستجوی واقعی در Google** — نوار نشانی با پیشنهادهای زندهٔ گوگل (JSONP، بدون پروکسی)، کادر جستجوی بزرگ
  در صفحهٔ تب جدید، چیپ تعویض موتور، و نتایج واقعی google.com با ورود به حساب.
- **پالت فرمان (`Ctrl/⌘ + K`)** — فرمان‌ها، تب‌های باز، تاریخچه، نشانک‌ها، فضاها و جستجوی وب در یک کادر
  با ناوبری کامل کیبورد.
- **طراحی جدی، دو پوسته** — سیستم توکن کامل (رنگ/شعاع/سایه/حرکت)، ۶ رنگ تأکیدی، حالت تیره و روشن،
  تراکم راحت/فشرده، و **فونت‌های Vazirmatn + Inter به‌صورت بسته‌بندی‌شده** (بدون CDN).
- **انگلیسی به‌عنوان زبان اصلی، فارسی یک کلیک دورتر** — رابط پیش‌فرض انگلیسی است و فارسی به‌صورت کامل (RTL،
  فونت وزیرمتن، اعداد و تاریخ `Intl`) با یک انتخاب در تنظیمات برمی‌گردد؛ هیچ متنی نیمه‌فارسی/نیمه‌انگلیسی نمی‌ماند.
- **بازخورد فوری** — به‌محض Enter، عنوان تب، نوار پیشرفت زیر نوار ابزار و کارت «در حال باز شدن» با آدرس مقصد
  ظاهر می‌شوند؛ پیشنهادهای گوگل هم با مهلت ۱٫۲ ثانیه و بدون قفل‌کردن رابط می‌آیند.
- **تب‌های واقعی مثل کروم** — هر تب یک وب‌ویوی نیتیو؛ بازگردانی نشست، بازگرداندن تب بسته‌شده، تب خصوصی،
  جستجو در تب‌ها، و ساخت **تنبل** وب‌ویوها (۲۰ تب بازیابی‌شده = یک وب‌ویو تا وقتی فعال شود).
- **حریم خصوصی** — مسدودکنندهٔ دامنه/عنصر تبلیغ و ردیاب با شمارندهٔ هر صفحه، تب خصوصی بدون تاریخچه،
  و حالت تیرهٔ اجباری به‌صورت **اختیاری** (پیش‌فرض خاموش).
- **نشانک‌ها، تاریخچه و دانلودها** با صفحه‌های جستجوپذیر؛ نام‌گذاری امن فایل‌ها و حالت پرتابل بدون نصب.
- **موتور قابل‌تعویض** — WebView سیستمی (Chromium/WebKit) به‌صورت پیش‌فرض و مسیر آزمایشی **Servo** ([docs/SERVO.md](docs/SERVO.md)).
- **سبک و تست‌شده** — هستهٔ Rust + Tauri (بدون Electron)، پوستهٔ TypeScript ماژولار، تست دود خودکار (`npm run smoke`).

## 🔎 جستجو با Google

| بخش | کاری که می‌کند |
|---|---|
| نوار نشانی | تایپ کنید و Enter بزنید → `google.com/search?q=…`؛ اگر آدرس باشد مستقیم باز می‌شود |
| پیشنهاد زنده | نقطهٔ پایانی autocomplete گوگل از طریق `<script>` (JSONP) — بدون CORS و بدون سرور میانی |
| صفحهٔ تب جدید | کادر ۵۶px با نشان چهاررنگ Google، پیشنهادهای زنده و دکمهٔ «حس شانس» (`&btnI=1`) |
| تعویض موتور | چیپ موتور در نوار نشانی / تنظیمات / پالت — Google پیش‌فرض، Brave، DuckDuckGo، Bing |
| آیکون سایت‌ها | `google.com/s2/favicons` + آواتار حرفیِ رنگی به‌عنوان جایگزین |
| آفلاین | پیشنهاد از تاریخچه، نشانک‌ها و تب‌های باز — همیشه کار می‌کند |

## 🧱 معماری

```
src-tauri/                 هستهٔ Rust (دست‌نخورده از ۱.۳): هر تب = یک وب‌ویوی نیتیو
  commands.rs              سطح IPC: tab_create/navigate/… + رویدادهای see-tab-event
  engine/                  لایهٔ موتور قابل‌تعویض (webview | servo)
  store.rs                 ذخیره‌سازی JSON اتمیک + حالت پرتابل

src/                       پوستهٔ رابط (TypeScript، از صفر بازنویسی‌شده در ۲.۰)
  main.ts                  بوت‌استرپ: ذخیره‌گاه، میزبان، میان‌برها
  lib/                     bus · dom · host · state · store · i18n · search · util · types
  ui/                      sidebar · toolbar · omnibox · palette · menus · modal · popover · webview · wall · findbar · toast
  pages/                   newtab · settings · history · bookmarks · downloads · about · shortcuts
  styles/                  base (توکن‌ها) · chrome (پوسته) · pages · overlays
```

`state.tabs` تنها منبع حقیقت است؛ هر عملیات رویداد منتشر می‌کند و `ui/webview.ts` وضعیت را روی
وب‌ویوهای نیتیو همگام می‌کند (ساخت تنبل، بستن، مخفی‌کردن زیر پاپ‌آپ، هم‌اندازه‌شدن). جزئیات بیشتر در
[docs/AUDIT.md](docs/AUDIT.md) و [docs/DESIGN.md](docs/DESIGN.md).

## 🛠️ بیلد از روی سورس‌کد

پیش‌نیاز: [Rust](https://rustup.rs) (stable) و Node.js 22+ — در لینوکس همچنین
`libwebkit2gtk-4.1-dev libappindicator3-dev librsvg2-dev patchelf`.

```bash
npm install
npm run tauri dev      # برنامهٔ کامل با هات‌ریلود
npm run dev            # فقط پوستهٔ رابط در مرورگر («دموی وب»)
npm run build          # type-check + بیلد پوسته
npm run smoke          # تست دود خودکار (JSDOM)
npm run tauri build    # نصاب‌ها: exe/msi · dmg · AppImage/deb
```

> **دموی وب:** همان رابط در هر مرورگری اجرا می‌شود؛ تب‌ها iframe می‌شوند و ذخیره‌سازی در `localStorage` است.
> بعضی سایت‌ها (از جمله خود Google) اجازهٔ نمایش در قاب را نمی‌دهند؛ در این حالت SeeBrowser یک صفحهٔ
> «دیوار» طراحی‌شده با دکمهٔ «باز کردن نسخهٔ واقعی» نشان می‌دهد. نسخهٔ دسکتاپ هیچ محدودیتی ندارد.

## ⬇️ دانلود

از صفحهٔ **[Releases](https://github.com/Manixpcshot/SeeBrowser/releases)**:

| سیستم‌عامل | فایل |
|---|---|
| 🪟 Windows 10/11 (64-bit) | `SeeBrowser_*_x64-setup.exe` (نصاب) یا `.msi` |
| 🍎 macOS (Intel + Apple Silicon) | `.dmg` |
| 🐧 Linux | `.AppImage` یا `.deb` |

نسخهٔ پرتابل: `SeeBrowser_*_x64-portable.zip` / `*_linux-portable.tar.gz` — کنار فایل اجرایی
`portable.txt` بسازید تا همهٔ داده‌ها در پوشهٔ `data/` همان‌جا بماند.

## ⌨️ میان‌برها

`Ctrl/⌘+K` پالت فرمان · `Ctrl+T` تب جدید · `Ctrl+W` بستن تب · `Ctrl+Shift+T` بازگرداندن تب ·
`Ctrl+L` نوار نشانی · `Ctrl+F` یافتن در صفحه · `Ctrl+Shift+P` تب خصوصی · `Ctrl+H/J/D` تاریخچه/دانلودها/نشانک ·
`Ctrl+±/0` بزرگ‌نمایی · `Ctrl+1…9` تب‌ها · `F11` تمام‌صفحه · `F12` ابزار توسعه‌دهنده.

## 🌱 وضعیت پروژه

- ✅ ۲.۰ — بازسازی کامل پوسته، طراحی و اتصال Google ([CHANGELOG](CHANGELOG.md))
- 🔜 صفحهٔ خطا، نمای تقسیم‌شده، پروفایل‌های چندگانه، تست E2E در CI

پروانه: [MIT](LICENSE) · ساخته‌شده با Rust، Tauri و TypeScript.
