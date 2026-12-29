<h1 align="center">Mi Home Desktop · کلاینت دسکتاپ Xiaomi Home برای ویندوز</h1>

<p align="center">دستگاه‌های خانهٔ هوشمند را اتاق به اتاق کنترل کنید، کارت دستگاه‌ها را روی دسکتاپ بچسبانید و چند دوربین Xiaomi را هم‌زمان در یک صفحه ببینید.</p>

<p align="center"><strong>فارسی</strong> · <a href="README.en.md" lang="en">English</a></p>

<p align="center">
  <a href="https://github.com/akmfad1/mi-home-desktop/releases/latest"><img alt="آخرین نسخه" src="https://img.shields.io/github/v/release/akmfad1/mi-home-desktop?style=for-the-badge&amp;label=release&amp;color=2563eb"></a>
  <a href="https://github.com/akmfad1/mi-home-desktop/releases"><img alt="شمار دانلودها" src="https://img.shields.io/github/downloads/akmfad1/mi-home-desktop/total?style=for-the-badge&amp;label=downloads&amp;color=0e7490"></a>
</p>

<p align="center">
  <a href="https://github.com/akmfad1/mi-home-desktop/releases/latest"><strong>دانلود نسخهٔ ویندوز</strong></a> ·
  <a href="https://mijia.panda626.site/">وب‌سایت</a> ·
  <a href="https://mijia.panda626.site/demo/">نمایش آنلاین</a> ·
  <a href="docs/MCP.md">راهنمای MCP</a> ·
  <a href="https://github.com/akmfad1/mi-home-desktop/issues">گزارش مشکل</a>
</p>

Mi Home Desktop (米家桌面版) یک کلاینت مستقل و متن‌باز برای Xiaomi Home (Mi Home) است. کد QR ورود را با اپ موبایل Mi Home اسکن کنید تا خانه‌ها و دستگاه‌های همان حساب Xiaomi روی رایانه در دسترس باشند. سرور داخلی Model Context Protocol (MCP) هم دستیارهای هوش مصنوعی سازگار را به خانهٔ هوشمند شما وصل می‌کند.

![صفحهٔ اصلی Mi Home Desktop؛ بالا انتخاب خانه و اتاق، پایین کارت‌های کنترل دستگاه‌ها](docs/screenshots/home.webp)

## دربارهٔ این شاخه

این مخزن ([akmfad1/mi-home-desktop](https://github.com/akmfad1/mi-home-desktop)) یک fork شخصی از [mijia-desktop](https://github.com/ALittlePandaMan/mijia-desktop) است و شاخهٔ `cloud-punch-route` این تغییرها را نسبت به نسخهٔ اصلی دارد:

- **مسیر اتصال TCP 443 به دوربین.** وقتی دوربین در شبکهٔ محلی در دسترس نیست و سرورهای rendezvous روی UDP 32100 پاسخی نمی‌دهند، برنامه مثل اپ Mi Home از راه TCP 443 به سرور relay وصل می‌شود و تصویر زنده را از همان‌جا می‌گیرد. در نمایش زنده، این مسیر پس از relay روی UDP و پیش از UDP punch امتحان می‌شود. پیاده‌سازی در [`src-tauri/src/camera/relay_tcp.rs`](src-tauri/src/camera/relay_tcp.rs) است و روی یک دوربین واقعی آزموده شده است.
- **مسیر UDP punch بازنویسی شده** تا با همهٔ سرورهای rendezvous که ابر Xiaomi برای هر دوربین می‌دهد دست بدهد.
- **رابط انگلیسی.** رابط کاربری، منوی سینی سیستم، تنظیمات، بخش دوربین و پیام‌های خطای عمومی به انگلیسی ترجمه شده‌اند و نام برنامه و نصب‌کننده «Mi Home Desktop» است. صفحه‌های اختصاصی دستگاه‌ها هنوز چینی‌اند.

بستهٔ دانلود این مخزن از همین شاخه ساخته شده و همهٔ این تغییرها را دارد. نسخه‌های [مخزن اصلی](https://github.com/ALittlePandaMan/mijia-desktop/releases) این تغییرها را ندارند.

## دانلود و شروع

برنامه روی **ویندوز ۱۰ و ۱۱ (x64)** اجرا می‌شود و به Microsoft Edge WebView2 Runtime نیاز دارد. نسخهٔ ZIP قابل‌حمل را از [Releaseهای این مخزن](https://github.com/akmfad1/mi-home-desktop/releases/latest) بگیرید.

- **قابل‌حمل (`mi-home-desktop-v…-windows-x64-portable.zip`).** کل بسته را در یک پوشه از حالت فشرده خارج کنید و `mijia-desktop.exe` را اجرا کنید. نصب لازم نیست. برنامه برای تله‌متری سخت‌افزار از سرویس تله‌متری نصب‌شده استفاده می‌کند و اگر نباشد، به رابط‌های حالت کاربر ویندوز و حافظهٔ مشترک AIDA64 (اگر فعال باشد) برمی‌گردد.
- **نصب‌کننده.** این مخزن فعلاً نصب‌کننده منتشر نمی‌کند، چون ساختن سرویس تله‌متری آن به .NET SDK 10.0.404 نیاز دارد. می‌توانید آن را [از سورس بسازید](#اجرا-از-سورس).
- **به‌روزرسانی درون برنامه** به Releaseهای امضاشدهٔ همین مخزن (`akmfad1/mi-home-desktop`) متصل است و برای هر دو نسخهٔ قابل‌حمل و نصب‌کننده از بخش **Settings → About** کار می‌کند. اگر نسخهٔ قدیمی‌تری از این شاخه دارید، یک بار نسخهٔ تازه را دستی از [Releaseهای همین مخزن](https://github.com/akmfad1/mi-home-desktop/releases/latest) بگیرید تا به‌روزرسانی‌های بعدی از درون برنامه انجام شوند.

در شبکه‌های محدود می‌توانید از **Settings → Network** نحوهٔ اتصال برای ورود و درخواست‌های ابری Xiaomi را تنظیم کنید (**System** یا **Direct** فوراً اعمال می‌شود و در حالت **Custom proxy** آدرس proxy را همراه پورت و در صورت نیاز نام کاربری و رمز وارد کرده و **Save** را بزنید؛ دستگاه‌های شبکهٔ محلی همچنان مستقیم وصل می‌شوند و پیش از ورود هم تنظیمات از سینی سیستم در دسترس است).

پس از باز کردن برنامه، کد QR را با اپ موبایل Mi Home اسکن کنید، ورود را تأیید کنید و خانه را انتخاب کنید. امکانات در دسترس به مدل دستگاه، فِرم‌ور و دسترسی‌های حساب بستگی دارد. [پشتیبانی سکوها و داده‌ها](docs/PLATFORMS.md) · [به‌روزرسانی درون برنامه](docs/APP_UPDATES.md) · [دستگاه‌های پشتیبانی‌شده](docs/DEVICE_COVERAGE.md)

## قابلیت‌ها

- **کنترل دستگاه‌ها.** خانه‌ها و اتاق‌ها را مرور کنید، خوانش‌ها و جزئیات را ببینید و دستگاه‌ها را مستقیم از کارتشان کنترل کنید. ترتیب کارت‌ها با کشیدن عوض می‌شود. مدل‌هایی که میان‌بر یا خوانش بیشتری دارند می‌توانند کارت بزرگ داشته باشند.
- **ابزارک‌های دسکتاپ.** کارت دستگاه‌های پرکاربرد را روی دسکتاپ ویندوز بچسبانید. شبکه، فاصله و چیدمان برای هر نمایشگر جداگانه تنظیم می‌شود. [راهنمای ابزارک‌های دسکتاپ](docs/DESKTOP_WIDGETS.md)
- **پایش چنددوربینی.** دوربین‌های یک یا چند خانه را با هم و تمام‌صفحه ببینید. مدل‌های پشتیبانی‌شده بازپخش، مکالمهٔ دوطرفه، عکس فوری و ضبط هم دارند. [پخش ویدیو و سازگاری](docs/VIDEO_PLAYBACK.md)
- **یکپارچگی MCP.** از یک دستیار هوش مصنوعی سازگار بخواهید دستگاه‌ها را کنترل کند، حسگرها را بخواند یا سناریوها را اجرا کند. تطبیق دستگاه‌ها و اجرای فرمان‌ها را سرویس ابری Xiaomi Home انجام می‌دهد. [راه‌اندازی MCP](docs/MCP.md)
- **فروشگاه افزونه.** افزونه‌های مستقل را پیدا، نصب و مدیریت کنید.

### نمایش چنددوربینی

![حالت پایش Mi Home Desktop؛ چهار دوربین در شبکهٔ دو در دو](docs/screenshots/monitor.webp)

تصویرها با دستگاه‌های شبیه‌سازی‌شده و تصویر دوربین ساختگی گرفته شده‌اند.

## افزونه‌ها

1. به **Settings → Plugins → Store** بروید، افزونه را با نامش جست‌وجو و نصب کنید. برای نصب از مخزن یا Release در GitHub، پیوند آن را در کادر جست‌وجو بچسبانید و **View plugin** را بزنید. برای نصب از فایل، **Upload local file** را بزنید و `mijia-plugin.zip` پیوست Release را انتخاب کنید.
2. برای نسخه‌ای که در فهرست فروشگاه نیست، اول دسترسی‌های درخواستی نمایش داده می‌شود و باید نام مخزن یا شناسهٔ افزونه را وارد کنید. پس از نصب، افزونه را در **Installed** فعال کنید. با دکمهٔ چرخ‌دنده آن را تنظیم کنید یا نسخه‌اش را عوض کنید.

برنامه از نسخهٔ v0.1.5 افزونه‌های API v2 را به کار می‌برد. اگر افزونهٔ نصب‌شده‌ای می‌گوید از API قدیمی استفاده می‌کند، آن را حذف کنید و نسخهٔ API v2 آن را از فروشگاه یا فایل ZIP نصب کنید.

برای نمونه، با جست‌وجوی **MCHOSE HUB** می‌توانید ماوس و کیبوردهای سازگار MCHOSE را که با USB یا گیرندهٔ 2.4 گیگاهرتز وصل‌اند مدیریت کنید. MCHOSE HUB v0.1.1 از API v2 استفاده می‌کند و فروشگاه برای کلاینت‌های قدیمی‌تر نسخهٔ v0.1.0 را می‌دهد. [MCHOSE HUB v0.1.1](https://github.com/ALittlePandaMan/mijia-desktop-plugin-MCHOSE-HUB/releases/tag/v0.1.1) · [فهرست افزونه‌های فروشگاه](https://github.com/ALittlePandaMan/mijia-desktop-plugin-registry)

توسعه‌دهنده‌ها می‌توانند با SDK و نمونه‌ها افزونه بنویسند، بسته‌بندی کنند و جداگانه منتشر کنند. وقتی افزونه پس از بازبینی در فهرست قرار گرفت، کاربران آن را با نامش در فروشگاه پیدا می‌کنند. [توسعهٔ افزونه (چینی)](docs/PLUGIN_DEVELOPMENT.md) · [انتشار و ثبت در فروشگاه (چینی)](docs/PLUGIN_PUBLISHING.md)

## اجرا از سورس

[![وضعیت ساخت](https://github.com/ALittlePandaMan/mijia-desktop/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/ALittlePandaMan/mijia-desktop/actions/workflows/ci.yml)

برنامه با Tauri 2، Rust و TypeScript ساخته شده است. Git، Node.js، Rust و [پیش‌نیازهای سیستمی Tauri](https://v2.tauri.app/start/prerequisites/) را نصب کنید و سپس این دستورها را اجرا کنید. شاخهٔ پیش‌فرض این مخزن `cloud-punch-route` است.

```bash
git clone https://github.com/akmfad1/mi-home-desktop.git
cd mi-home-desktop
npm ci
npm run tauri -- dev
```

برای ساخت نصب‌کنندهٔ ویندوز، اول با .NET SDK 10.0.404 دستور `pwsh -File scripts/stage-windows-telemetry.ps1` را اجرا کنید تا سرویس تله‌متری آماده شود، سپس بسته‌بندی Tauri را اجرا کنید.

## بازخورد و مجوز

[فهرست تغییرات](CHANGELOG.md) را ببینید، یا در [GitHub Issues](https://github.com/akmfad1/mi-home-desktop/issues) مشکل را با نسخهٔ برنامه، نسخهٔ ویندوز و مراحل بازتولید گزارش کنید. پیش از ارسال، اطلاعات شخصی را حذف کنید. مشکل‌های خود برنامه را که به تغییرهای این شاخه مربوط نیستند می‌توانید در [مخزن اصلی](https://github.com/ALittlePandaMan/mijia-desktop/issues) هم گزارش کنید.

Mi Home Desktop یک پروژهٔ مستقل است و وابستگی‌ای به Xiaomi یا Mi Home ندارد. کد اصلی با [مجوز MIT](LICENSE) منتشر شده است. منابع گرافیکی، فونت‌ها و وابستگی‌ها مجوز خودشان را دارند. [اطلاعیه‌های شخص ثالث](docs/THIRD_PARTY_NOTICES.md)
