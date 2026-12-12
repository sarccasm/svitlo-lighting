# Svitlo Lighting

Відкрийте index.html у браузері або розмістіть вміст цієї папки на статичному хостингу. Сайт працює без збірки й зовнішніх бібліотек.

- index.html — текст сторінки, контакти, розділи й метадані.
- catalog.js — категорії, назви, підписи та фотографії карток. Під час додавання позицій вибирайте наявний ідентифікатор категорії. У products зберігаються моделі з Instagram. variants містить розміри й ціни в гривнях, post — ідентифікатор допису, illustrativePhoto — позначку ілюстрації з джерела. У каталог внесено лише перевірені моделі.
- styles.css — кольори, верстка та анімації.
- site.js — меню, фільтрація, поява секцій та рух фотографії.
- assets/ — локальні оптимізовані фотографії WebP і знак.

Фільтри бренду, кольору й матеріалу використовують назви, описи та варіанти в catalog.js. Список підтримуваних значень задано в `facets` у site.js. Межі повзунка обчислюються за цінами каталогу. Якщо в картці кілька варіантів, для сортування за ціною береться найдешевший із відомою ціною.

## Тестове оформлення

Реквізити отримувача та точне призначення платежу задані в об’єкті `bank` у order.js. Магазин підтверджує суму та наявність перед оплатою і перевіряє переказ окремо.

Підказки населених пунктів і відділень завантажуються з публічного API Нової пошти через delivery.js. Поля доставки підтримують ручне введення.

Для локальної серверної перевірки запустіть `node checkout-server.cjs` у папці проєкту й відкрийте `http://127.0.0.1:4173`. Сервер бере ціни з власної копії каталогу, перевіряє кількість, контакти та поля доставки. Тестовий маршрут підтверджує суму без запису заявки, листів чи оплат. Статична версія сайту зберігає локальну перевірку форми.

Для розгортання в Render використовуйте Blueprint із гілки `checkout-staging`. Render генерує `TEST_SITE_PASSWORD`. Для входу на тестовий сайт використовуйте ім’я `test`. Ключ `RESEND_API_KEY` додається лише в кабінеті Render. Для тестового відправника Resend прив’яжіть акаунт до тестової адреси `a.fivko@gmail.com`. Сервер надсилає тільки на цю адресу. Без ключа форма лише перевіряє тестову суму.

Адреса походить із картки Google Maps. Instagram підтверджує профіль і тематику магазину. Для додавання телефону та годин роботи потрібні актуальні дані від власника. Після вибору публічного домену вкажіть абсолютну адресу сторінки та фото для карток соцмереж.

## Фотографії

Для обкладинок і прикладів в інтер’єрах використовуються зображення моделей з каталогу. Джерело кожної моделі вказано в її картці.
## Cloudflare Workers

`npx wrangler deploy --dry-run` prepares the public assets and validates the Worker bundle. The public directory is generated from the storefront files and assets, without server files or environment variables.

Set `RESEND_API_KEY` and `TURNSTILE_SECRET_KEY` as Worker secrets and `TURNSTILE_SITE_KEY` as a Worker variable for `svitlo.ucan.group`. The Worker preview serves the catalog with `noindex`; checkout is enabled only on the store domain with all three values configured. The checkout Durable Object shares the same catalog validation and mail transport as Render and keeps both rate limits in one place.

Deploy to a preview URL first, then attach `svitlo.ucan.group` as a Worker Custom Domain after checking the preview. Use the existing Render service as the rollback destination until the production storefront and protected checkout have been verified.
