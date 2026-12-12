const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const vm = require('node:vm');
const { isIP } = require('node:net');
const { timingSafeEqual, createHash, createHmac } = require('node:crypto');
const digest = value => createHash('sha256').update(value).digest();
const recipient = 'melnychukviktor251@gmail.com';

const files = new Set(['index.html', 'catalog.js', 'order.js', 'delivery.js', 'site.js', 'styles.css',
  'robots.txt', 'sitemap.xml']);
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.webp': 'image/webp',
  '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8' };

function validateOrder(payload, products) {
  if (!payload || !Array.isArray(payload.items) || !payload.items.length || payload.items.length > 100) {
    throw new Error('Додайте від 1 до 100 різних позицій.');
  }
  const seen = new Set();
  const items = payload.items.map(line => {
    const { post, index, quantity } = line ?? {};
    const product = products.get(post);
    if (!Number.isInteger(index) || index < 0 || !Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
      throw new Error('Перевірте варіант і кількість. Дозволено від 1 до 99 одиниць.');
    }
    const variant = product?.variants[index];
    if (!variant) throw new Error('Цього товару або варіанта немає в каталозі.');
    const key = `${post}:${index}`;
    if (seen.has(key)) throw new Error('Кожен варіант товару має бути в кошику один раз.');
    seen.add(key);
    const unitCents = Math.round(variant.price * 100);
    if (!Number.isFinite(variant.price) || unitCents <= 0 || !Number.isSafeInteger(unitCents * quantity)) {
      throw new Error('Ціну одного з товарів потрібно уточнити в магазині.');
    }
    return { title: product.title, variant: variant.label, quantity, unitCents, subtotalCents: unitCents * quantity };
  });
  const totalCents = items.reduce((sum, line) => sum + line.subtotalCents, 0);
  if (!Number.isSafeInteger(totalCents)) throw new Error('Перевірте суму замовлення.');

  const details = payload.details ?? {};
  const field = (key, max) => {
    if (typeof details[key] !== 'string' || !details[key].trim() || details[key].length > max) {
      throw new Error('Перевірте контактні дані та поля доставки.');
    }
    return details[key].trim();
  };
  field('name', 80);
  field('surname', 80);
  const phone = field('phone', 25);
  const digits = phone.replace(/[^0-9]/g, '');
  if (!/^\+?[0-9(). -]+$/.test(phone) || !/^(?:380|0)[0-9]{9}$/.test(digits) ||
      (phone.startsWith('+') && !digits.startsWith('380'))) throw new Error('Перевірте номер телефону.');
  const delivery = field('delivery', 10);
  if (!['pickup', 'branch', 'courier'].includes(delivery) || !['receipt', 'iban'].includes(details.payment)) {
    throw new Error('Виберіть спосіб доставки та оплати.');
  }
  if (delivery !== 'pickup' && !/\p{L}/u.test(field('city', 160))) throw new Error('Укажіть населений пункт.');
  if (delivery === 'branch' && !/[\p{L}\p{N}]/u.test(field('branch', 180))) throw new Error('Укажіть відділення.');
  if (delivery === 'courier') {
    const address = field('address', 160);
    if (!/\p{L}/u.test(address) || !/\p{N}|б\s*\/\s*н|без номера/iu.test(address)) {
      throw new Error('Укажіть вулицю та номер будинку.');
    }
  }
  return { test: true, currency: 'UAH', items, totalCents };
}

function renderCheckoutPage(html, { publicOrders, turnstileSiteKey }) {
  const page = html.replace('<body id="top">', publicOrders
    ? '<body id="top" data-test-order-api data-public-orders>' : '<body id="top" data-test-order-api>');
  if (!publicOrders || !turnstileSiteKey) return page;
  if (!/^[\w-]{1,128}$/.test(turnstileSiteKey)) throw new Error('Invalid Turnstile site key');
  return page
    .replace('</head>', '  <script defer src="https://challenges.cloudflare.com/turnstile/v0/api.js"></script>\n</head>')
    .replace('<!-- checkout-verification -->', `<div class="cf-turnstile" data-sitekey="${turnstileSiteKey}" data-action="checkout" data-appearance="interaction-only" data-size="flexible"></div>`);
}

async function createServer({ password, mailKey, orderMailUrl, orderMailSecret, publicOrderOrigin,
  additionalPublicOrderOrigin, turnstileSiteKey, turnstileSecret, hosted = false, productCatalog,
  clientAddress, sendFetch = fetch } = {}) {
  if (orderMailUrl && (!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(orderMailUrl) ||
      typeof orderMailSecret !== 'string' || orderMailSecret.length < 32)) throw new Error('Invalid order mail configuration');
  const publicOrders = Boolean(publicOrderOrigin);
  if (Boolean(turnstileSiteKey) !== Boolean(turnstileSecret) ||
      (turnstileSiteKey && !/^[\w-]{1,128}$/.test(turnstileSiteKey))) throw new Error('Invalid Turnstile configuration');
  const turnstileEnabled = publicOrders && Boolean(turnstileSecret);
  const publicOrderOrigins = new Set([publicOrderOrigin, additionalPublicOrderOrigin].filter(Boolean));
  if (publicOrders && !mailKey && !orderMailUrl) throw new Error('Public orders require an email transport');
  const expectedAuth = !publicOrders && password && digest('Basic ' + Buffer.from(`test:${password}`).toString('base64'));
  let windowStart = 0;
  let recentRequests = 0;
  const clientRequests = new Map();
  let verificationWindow = 0;
  const verificationAttempts = new Map();
  if (!productCatalog) {
    const source = await fs.readFile(path.join(__dirname, 'catalog.js'), 'utf8');
    productCatalog = vm.runInNewContext(`${source}\n;catalog.products`, {}, { timeout: 1000 });
  }
  const products = new Map(productCatalog.map(product => [product.post, product]));
  return http.createServer(async (req, res) => {
    const send = (status, value) => {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(value));
    };
    let url;
    try { url = new URL(req.url, 'http://localhost'); }
    catch { return send(400, { error: 'Некоректна адреса запиту.' }); }
    if (url.pathname === '/health' && req.method === 'GET') return send(200, { ok: true });
    if (expectedAuth && !timingSafeEqual(expectedAuth, digest(req.headers.authorization ?? ''))) {
      res.setHeader('WWW-Authenticate', 'Basic realm="Svitlo test checkout", charset="UTF-8"');
      return send(401, { error: 'Потрібен доступ до тестового сайту.' });
    }
    if (url.pathname === '/api/test-order') {
      if (req.method !== 'POST') return send(405, { error: 'Потрібен POST.' });
      if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] ?? '')) return send(415, { error: 'Потрібен JSON.' });
      if (publicOrders && !publicOrderOrigins.has(req.headers.origin)) return send(403, { error: 'Відкрийте форму магазину.' });
      try {
        const chunks = [];
        let size = 0;
        for await (const chunk of req.iterator({ destroyOnReturn: false })) {
          size += chunk.length;
          if (size > 16384) {
            res.setHeader('Connection', 'close');
            return send(413, { error: 'Забагато даних.' });
          }
          chunks.push(chunk);
        }
        const payload = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        const result = validateOrder(payload, products);
        result.test = !publicOrders;
        if (!mailKey && !orderMailUrl) return send(200, result);
        if (!/^[0-9a-f-]{36}$/i.test(payload.requestId ?? '')) return send(400, { error: 'Повторіть оформлення з форми.' });
        const customer = payload.details;
        if (publicOrders) {
          const forwarded = hosted ? req.headers['x-forwarded-for']?.split(',').at(-1)?.trim() : undefined;
          const client = clientAddress?.(req) ?? (forwarded && isIP(forwarded) ? forwarded : req.socket.remoteAddress);
          if (turnstileEnabled) {
            const token = payload.turnstileToken;
            if (typeof token !== 'string' || !token || token.length > 2048) {
              return send(403, { error: 'Пройдіть перевірку безпеки та повторіть.' });
            }
            const now = Date.now();
            if (now - verificationWindow >= 60000) { verificationWindow = now; verificationAttempts.clear(); }
            const bucket = verificationAttempts.size >= 2048 && !verificationAttempts.has(client) ? 'overflow' : client;
            const attempts = verificationAttempts.get(bucket) ?? 0;
            if (attempts >= 12) {
              res.setHeader('Retry-After', Math.ceil((verificationWindow + 60000 - now) / 1000));
              return send(429, { error: 'Забагато спроб перевірки. Спробуйте за хвилину.' });
            }
            verificationAttempts.set(bucket, attempts + 1);
            let verification;
            try {
              const response = await sendFetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
                method: 'POST', body: new URLSearchParams({ secret: turnstileSecret, response: token }),
                signal: AbortSignal.timeout(5000),
              });
              if (!response.ok) throw new Error('Turnstile unavailable');
              verification = await response.json();
            } catch {
              return send(503, { error: 'Перевірка безпеки тимчасово недоступна. Спробуйте ще раз.' });
            }
            if (verification?.success !== true || verification.action !== 'checkout' ||
                verification.hostname !== new URL(req.headers.origin).hostname) {
              return send(403, { error: 'Перевірку безпеки не пройдено. Спробуйте ще раз.' });
            }
          }
          const now = Date.now();
          if (now - windowStart >= 60000) { windowStart = now; recentRequests = 0; clientRequests.clear(); }
          // Use the address appended by the hosting ingress, not a caller-provided prefix.
          const count = clientRequests.get(client) ?? 0;
          if (count >= 3 || recentRequests >= 10) {
            res.setHeader('Retry-After', Math.ceil((windowStart + 60000 - now) / 1000));
            return send(429, { error: 'Забагато заявок. Спробуйте за хвилину.' });
          }
          clientRequests.set(client, count + 1);
          recentRequests++;
        }
        const delivery = {
          pickup: 'Самовивіз', branch: 'Нова пошта · у відділення', courier: 'Нова пошта · кур’єром',
        }[customer.delivery];
        const location = {
          pickup: [], branch: [customer.city, customer.branch], courier: [customer.city, customer.address],
        }[customer.delivery];
        const lines = result.items.map(item => `${item.title} ${item.variant} × ${item.quantity} — ${(item.subtotalCents / 100).toFixed(2)} грн`);
        const body = {
          from: 'Svitlo Lighting <orders@orders.ucan.group>',
          to: [recipient],
          subject: publicOrders ? 'Нове замовлення Svitlo Lighting' : 'Тестове замовлення Svitlo Lighting',
          text: [
            publicOrders ? 'Нова заявка. Підтвердіть наявність і суму покупцю.' : 'Тестове замовлення. Оплату не проведено.',
            `Номер заявки: ${payload.requestId}`, ...lines,
            `Сума: ${(result.totalCents / 100).toFixed(2)} грн`,
            `Покупець: ${customer.name.trim()} ${customer.surname.trim()}`,
            `Телефон: ${customer.phone.trim()}`,
            `Доставка: ${[delivery, ...location].map(value => value.trim()).join(', ')}`,
            `Оплата: ${customer.payment === 'receipt' ? 'при отриманні' : 'за реквізитами після підтвердження'}`,
            typeof customer.comment === 'string' ? customer.comment.slice(0, 500) : '',
          ].filter(Boolean).join('\n'),
        };
        try {
          if (orderMailUrl) {
            const timestamp = Date.now();
            const message = body.text;
            const signature = createHmac('sha256', orderMailSecret)
              .update(JSON.stringify([payload.requestId, timestamp, message])).digest('hex');
            const mail = await sendFetch(orderMailUrl, {
              method: 'POST', headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ requestId: payload.requestId, timestamp, message, signature }),
              signal: AbortSignal.timeout(15000),
            });
            if (!mail.ok || (await mail.json()).ok !== true) throw new Error('Email rejected');
          } else {
            const mail = await sendFetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: { Authorization: `Bearer ${mailKey}`, 'Content-Type': 'application/json', 'Idempotency-Key': payload.requestId },
            body: JSON.stringify(body), signal: AbortSignal.timeout(12000),
            });
            if (!mail.ok || !(await mail.json()).id) throw new Error('Email rejected');
          }
        } catch {
          return send(502, { error: 'Суму перевірено. Не вдалося підтвердити надсилання замовлення.' });
        }
        return send(200, { ...result, emailAccepted: true });
      } catch (error) {
        return send(400, { error: error instanceof SyntaxError ? 'Некоректний JSON.' : error.message });
      }
    }
    const name = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    if (req.method !== 'GET' || (!files.has(name) && !/^assets\/(?:products\/)?[\w.-]+\.(?:webp|svg)$/.test(name))) {
      return send(404, { error: 'Сторінку не знайдено.' });
    }
    try {
      let content = await fs.readFile(path.join(__dirname, name));
      if (name === 'index.html') content = renderCheckoutPage(content.toString(), { publicOrders, turnstileSiteKey });
      const headers = { 'Content-Type': types[path.extname(name)], 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' };
      if (!publicOrders) headers['X-Robots-Tag'] = 'noindex, nofollow';
      res.writeHead(200, headers);
      res.end(content);
    } catch {
      send(404, { error: 'Сторінку не знайдено.' });
    }
  });
}

module.exports = { createServer, renderCheckoutPage };
if (require.main === module) {
  const hosted = process.env.RENDER === 'true';
  const password = process.env.TEST_SITE_PASSWORD;
  const publicOrders = hosted && process.env.PUBLIC_ORDERS === 'true';
  if (publicOrders && !process.env.RENDER_EXTERNAL_URL) throw new Error('Missing public checkout URL');
  if (hosted && (!password || password.length < 16)) {
    console.error('Set TEST_SITE_PASSWORD (at least 16 characters).');
    process.exit(1);
  }
  createServer({
    hosted,
    password,
    turnstileSiteKey: process.env.TURNSTILE_SITE_KEY,
    turnstileSecret: process.env.TURNSTILE_SECRET_KEY,
    mailKey: hosted ? process.env.RESEND_API_KEY : undefined,
    orderMailUrl: hosted ? process.env.ORDER_MAIL_URL : undefined,
    orderMailSecret: hosted ? process.env.ORDER_MAIL_SECRET : undefined,
    publicOrderOrigin: publicOrders ? new URL(process.env.RENDER_EXTERNAL_URL).origin : undefined,
    additionalPublicOrderOrigin: publicOrders ? 'https://svitlo.ucan.group' : undefined,
  }).then(server => server.listen(hosted ? Number(process.env.PORT || 10000) : 4173, hosted ? '0.0.0.0' : '127.0.0.1', () => {
    console.log('Svitlo Lighting test checkout ready');
  })).catch(error => { console.error(error.message); process.exitCode = 1; });
}
