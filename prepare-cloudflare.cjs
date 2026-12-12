const { cpSync, mkdirSync, readFileSync, writeFileSync } = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const build = path.join(__dirname, '.cloudflare');
const staticFiles = path.join(build, 'static');
mkdirSync(staticFiles, { recursive: true });
const catalog = readFileSync(path.join(__dirname, 'catalog.js'), 'utf8');
const products = vm.runInNewContext(`${catalog}\n;catalog.products`, {}, { timeout: 1000 });
writeFileSync(path.join(build, 'products.json'), JSON.stringify(products));
for (const name of ['index.html', 'catalog.js', 'site.js', 'order.js', 'delivery.js', 'styles.css', 'robots.txt', 'sitemap.xml', 'assets']) {
  cpSync(path.join(__dirname, name), path.join(staticFiles, name), { recursive: true });
}
