import { httpServerHandler } from 'cloudflare:node';
import { DurableObject } from 'cloudflare:workers';
import checkout from './checkout-server.cjs';
import products from './.cloudflare/products.json';

const storeOrigin = 'https://svitlo.ucan.group';

export class Checkout extends DurableObject {
  async fetch(request) {
    const env = this.env;
    if (!env.RESEND_API_KEY || !env.TURNSTILE_SITE_KEY || !env.TURNSTILE_SECRET_KEY) {
      return Response.json({ error: 'Оформлення тимчасово недоступне.' }, { status: 503 });
    }
    this.handler ??= checkout.createServer({
      publicOrderOrigin: storeOrigin,
      productCatalog: products,
      clientAddress: req => req.headers['cf-connecting-ip'] || 'unknown',
      mailKey: env.RESEND_API_KEY,
      turnstileSiteKey: env.TURNSTILE_SITE_KEY,
      turnstileSecret: env.TURNSTILE_SECRET_KEY,
    }).then(server => httpServerHandler(server));
    const handler = await this.handler;
    return handler.fetch(request);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/test-order') {
      if (url.origin !== storeOrigin || request.headers.get('origin') !== storeOrigin) {
        return Response.json({ error: 'Відкрийте форму магазину.' }, { status: 403 });
      }
      return env.CHECKOUT.getByName('public-orders').fetch(request);
    }
    if (url.pathname === '/health') return Response.json({ ok: true });
    const asset = await env.ASSETS.fetch(request);
    if (url.pathname !== '/' || !asset.ok || request.method !== 'GET') return asset;
    const html = checkout.renderCheckoutPage(await asset.text(), {
      publicOrders: url.origin === storeOrigin && Boolean(env.RESEND_API_KEY && env.TURNSTILE_SITE_KEY && env.TURNSTILE_SECRET_KEY),
      turnstileSiteKey: env.TURNSTILE_SITE_KEY,
    });
    const headers = new Headers(asset.headers);
    for (const name of ['etag', 'content-length', 'content-encoding']) headers.delete(name);
    headers.set('cache-control', 'no-store');
    if (url.origin !== storeOrigin) headers.set('x-robots-tag', 'noindex');
    return new Response(html, { headers });
  },
};
