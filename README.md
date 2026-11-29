# Production Partners — Phase 01

پچ مستقل PHP برای هدر، هیرو Cinematic Split & Expand و گالری پنج‌تصویری I as Idea. این پروژه هنوز به وردپرس یا فرم نهایی اتصال ندارد. تمامی تصاویر پیش‌فرض، طرح شماتیک آزمایشی هستند و هیچ پروژه واقعی مشتری را نمایش نمی‌دهند.

## راه‌اندازی روی Windows

پیش‌نیاز: PHP 8+ روی PATH؛ Node.js و npm فقط برای نصب GSAP یا تست‌های JavaScript؛ Git برای اعمال پچ.

فایل `production-partners-phase01.patch` را بیرون از پوشه پروژه قرار دهید (مثلاً `D:\code project\production-partners-phase01.patch`). در PowerShell:

```powershell
New-Item -ItemType Directory -Force 'D:\code project\production-partners' | Out-Null
Set-Location 'D:\code project\production-partners'
git apply --check '..\production-partners-phase01.patch'
git apply '..\production-partners-phase01.patch'
```

اگر پروژه قبلاً فایل‌های هم‌نام دارد، اول از آن نسخه پشتیبان بگیرید؛ پچ فقط برای ایجاد فایل‌هاست، نه جایگزینی پروژه موجود. نیازی به `git init` نیست. به جای پچ می‌توانید ZIP را مستقیماً در همین پوشه استخراج کنید؛ هر دو خروجی یکسان هستند، از هر دو با هم استفاده نکنید.

```powershell
php -S localhost:8000
```

در مرورگر `http://localhost:8000/` را باز کنید. PHP Built-in Server فقط برای توسعه محلی است.

### نصب کتابخانه اختیاری

```powershell
npm install
```

نسخه ثابت GSAP 3.13.0 نصب می‌شود؛ اسکریپت `postinstall` فایل‌های GSAP Core و ScrollTrigger را در `assets/vendor/` کپی می‌کند. PHP به صورت خودکار در صورت وجود هر دو فایل، آن‌ها را بارگذاری می‌کند. ScrollTrigger در حالت موجود، برای notification/refresh اسکرول به کار می‌رود و GSAP Core انیمیشن ورود تیتر را اجرا می‌کند. منطق اصلی هندسه و pinning با CSS sticky و rAF است و کاملاً مستقل از نصب npm کار می‌کند. از GSAP Flip یا Lenis استفاده نشده؛ انتقال مستقیماً با هندسه عناصر انجام می‌شود و اسکرول طبیعی حفظ شده است. نصب npm و اجرای شاخه GSAP در محیط ساخت به علت عدم دسترسی شبکه آزمایش نشده‌اند. فایل lock پس از npm install در لوکال تولید می‌شود.

## تنظیم عکس‌ها — فقط config/media.php

در `config/media.php` به جای مقدار `url` هر slot، مسیر نسبی فایل یا URL مستقیم HTTPS را بنویسید. مسیرهای نسبی نسبت به index.php هستند؛ آدرس Windows مانند `D:\...` در HTML قابل استفاده نیست. تصاویر را در `assets/images/` قرار دهید. URL آلبوم Google Photos آدرس مستقیم تصویر نیست.

| کلید | تصویر | اندازه پیشنهادی | کاربرد |
|---|---|---|---|
| hero.url | `assets/images/hero.webp` | 1920×1080 یا 2560×1440 | تصویر تمام‌صفحه، ترجیحاً رنگی و یک پروژه کامل |
| projects[0].url | `assets/images/project-01.webp` | 1600×1600 یا بیشتر | Wall Graphics / تصویر شاخص |
| projects[1].url | `assets/images/project-02.webp` | 1200×900 | Window Graphics |
| projects[2].url | `assets/images/project-03.webp` | 1200×900 | Multi-Layer Signage |
| projects[3].url | `assets/images/project-04.webp` | 1200×900 | Exterior Signage |
| projects[4].url | `assets/images/project-05.webp` | 1200×900 | Floor Graphics |
| logo | `assets/images/logo-white.svg` | SVG | لوگوی واقعی، اختیاری؛ حالت روشن هدر آن را مشکی می‌کند |

برای هر عکس `focal` درصدهای X و Y برای تنظیم مرکز برش است: `[50,50]` یعنی وسط. عنوان و alt هر پروژه را مطابق تصویر واقعی تغییر دهید. پس‌زمینه هیرو تزئینی است و alt آن در HTML خالی است تا صفحه‌خوان محتوای تکراری نخواند. نسخه سیاه‌وسفید هیرو با CSS از همان عکس رنگی ساخته می‌شود، بنابراین نیازی به فایل دوم نیست. تصاویر محلی بهینه WebP یا AVIF ترجیح داده می‌شوند. Canvas از تصویر اصلی رنگی استفاده می‌کند و پیکسل‌ها را نمی‌خواند؛ اگر آدرس خارجی مانع بارگذاری تصویر شود از نسخه محلی استفاده کنید.

تا وقتی فایل‌هایی با نام `-demo.svg` استفاده شوند، صفحه دارای meta robots=noindex,nofollow و گالری دارای یادداشت آزمایشی است. بعد از جایگزینی تمام آن‌ها، این وضعیت به‌طور خودکار رفع می‌شود. مجوز انتشار پروژه‌های White-Label را با کارفرما تأیید کنید.

## ساختار

- `index.php`: نقطه ورود، metadata، footer موقت و dialog پروژه
- `components/header.php`: هدر ثابت، منوی ریسپانسیو و CTA
- `components/hero.php`: هیرو، چهار پنل و پنج کارت گالری
- `config/media.php`: فایل متمرکز تمامی تصاویر و عناوین
- `config/site.php`: برند، آدرس سایت اصلی و مقصد CTA (فعلاً mailto؛ پیش از انتشار تأیید شود)
- `assets/css/main.css`: tokens، چیدمان، ریسپانسیو، fallback و CSS 3D
- `assets/js/flip-tiles.js`: موتور مستقل Canvas برای flip پیکسلی شبه سه‌بعدی، بدون وابستگی به سورس اصلی
- `assets/js/hero-controller.js`: هندسه، توالی حرکت، همگام‌سازی اسکرول و حالت معکوس
- `assets/js/header.js`: مدیریت منوی موبایل
- `assets/js/math.js`: توابع interpolation و crop
- `assets/js/main.js`: نقطه ورود و dialog پروژه
- `scripts/install-vendor.mjs`: نصب فایل‌های vendor
- `tests/`: تست محاسبات و smoke test مرورگر

## رفتار نهایی

1. تصویر یکپارچه با 93% grayscale؛ ماوس کاشی‌های رنگی را با یک چرخش نمایشی mixed-axis نشان می‌دهد و با خروج ماوس کاشی‌ها آرام بازمی‌گردند. این موتور Canvas 2D بازسازی مستقل است، نه کپی یا اجرای پکیج Flip Tiles مرجع؛ شبیه‌سازی چرخش کاشی‌ها با projection انجام می‌شود، نه WebGL واقعی.
2. در 0–11.5% اسکرول، فریم فعلی کاشی‌ها fade می‌شود و تصویر اصلی به رنگ کامل می‌رسد. متن و overlay به‌تدریج محو می‌شوند.
3. در 13–35%، چهار برش بدون پرش از همان تصویر، از هم فاصله می‌گیرند.
4. در 35–69%، چهار پنل با CSS rotateY و stagger به پشت می‌چرخند؛ هر پنل یک عکس متفاوت نشان می‌دهد.
5. در 70–100%، کارت‌ها به گرید نامتقارن منتقل می‌شوند و تصویر پنجم با clip-path ظاهر می‌شود.
6. گالری در انتها قابل کلیک و دارای dialog قابل بستن با Escape است؛ اسکرول معکوس تمام مرحله‌ها را بازمی‌گرداند. لینک Explore Our Work مستقیماً به انتهای انیمیشن می‌پرد و برای افرادی که نمی‌خواهند آن را طی کنند مناسب است.
7. در دستگاه‌های لمسی Hover اجرا نمی‌شود؛ در ارتفاع کافی، ترنزیشن کوتاه‌تر و گرید موبایل 1+2+2 اجرا می‌شود. در viewport کوتاه‌تر از 620px یا عرض کمتر از 320px، یا با Reduced Motion، نسخه ثابت و اسکرول معمولی نمایش داده می‌شود. اگر JS خاموش باشد، گالری و لینک‌ها همچنان در HTML در دسترس‌اند.

فواصل اسکرول و آستانه‌ها در `hero-controller.js`، اندازه و شعاع کاشی‌ها در `flip-tiles.js` و رنگ و تایپوگرافی در `main.css` قابل تنظیم هستند. انیمیشن‌ها به Canvas/WebGL خارجی، CDN یا درخواست شبکه در حالت پایه وابسته نیستند.

## تست

```powershell
php -l index.php
npm run check
```

تست مرورگر اختیاری با Python و Playwright:

```powershell
python -m pip install playwright
python -m playwright install chromium
# در ترمینال دیگری PHP server را اجرا کنید
$env:BASE_URL = 'http://localhost:8000/'
python tests/browser-smoke.py
```

تست پیش‌فرض بدون BASE_URL فایل PHP را render و CSS/JS/تصاویر آزمایشی را inline می‌کند؛ برای اجرای تست با تصاویر پیش‌فرض طراحی شده است. در محیط ساخت به علت محدودیت دسترسی Chromium به URL محلی، تست مرورگر در همین حالت inline اجرا شد؛ HTTP با curl به صورت جداگانه بررسی شد. تست‌های مرورگر شامل desktop 1440×900، mobile 390×844، حالت reduced motion، landscape کوتاه، نبود JS، hover canvas، اسکرول جلو/عقب، منو، پیوند نمونه‌کار و dialog هستند. Safari، Firefox، دستگاه فیزیکی و شاخه GSAP هنوز نیاز به تست واقعی دارند.

## خارج از محدوده Phase 01

فرم، سایر سکشن‌ها، CMS، بهینه‌سازی تصاویر واقعی، لوگوی رسمی و integration سایت اصلی در این فاز انجام نشده‌اند. هدر فقط لینک‌هایی را دارد که اکنون مقصد واقعی دارند؛ CTA موقت ایمیل است. فایل‌ها را پس از تأیید URL نهایی و ساختار CMS در قالب اصلی سایت ادغام کنید.
