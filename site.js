const menu = document.querySelector('.menu-toggle');
const nav = document.querySelector('#nav');
const closeMenu = () => menu.setAttribute('aria-expanded', 'false');
menu.hidden = false;
menu.addEventListener('click', () => {
  menu.setAttribute('aria-expanded', menu.getAttribute('aria-expanded') === 'false');
});
nav.addEventListener('click', (event) => {
  if (event.target.closest('a')) closeMenu();
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
    closeMenu();
    menu.focus();
  }
});

const motion = matchMedia('(prefers-reduced-motion: reduce)');
const reveal = 'IntersectionObserver' in window && !motion.matches
  ? new IntersectionObserver((entries, observer) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add('shown');
      observer.unobserve(entry.target);
    }
  }, { threshold: 0.1 })
  : null;

function observe(card, index) {
  card.dataset.reveal = '';
  card.style.setProperty('--delay', `${index % 4 * 65}ms`);
  reveal?.observe(card);
}

function photo({ image, alt }) {
  const img = document.createElement('img');
  img.src = `assets/${image}`;
  img.alt = alt;
  img.loading = 'lazy';
  img.decoding = 'async';
  return img;
}

const filters = document.querySelector('#filters');
const products = document.querySelector('#product-list');
const status = document.querySelector('#product-status');
const categoryList = document.querySelector('#category-list');
const searchForm = document.querySelector('#catalog-search');
const searchInput = document.querySelector('#product-search');
const clearSearch = document.querySelector('#clear-search');

function searchWords(value) {
  return value.normalize('NFKC').toLocaleLowerCase('uk-UA')
    .replace(/['’ʼ]/gu, '').match(/[\p{L}\p{N}]+/gu) ?? [];
}

const searchableProducts = catalog.products.map(item => {
  const words = searchWords([item.title, item.description, ...item.variants.map(variant => variant.label)].join(' '));
  return { item, text: words.join(' '), compact: words.join('') };
});

const priceFormat = new Intl.NumberFormat('uk-UA');
const pageSize = 16;
const pagination = document.querySelector('#catalog-pagination');
const loadMore = document.querySelector('#load-more');
const pageNav = document.querySelector('#product-pages');
let selection = catalog.products;
let currentPage = 1;
let activeCategory = 'all';
let searching = false;

function renderPagination(pageCount) {
  pagination.hidden = pageCount <= 1;
  loadMore.hidden = currentPage >= pageCount;
  pageNav.replaceChildren();
  if (pagination.hidden) return;

  function pageButton(label, page, accessibleLabel) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.setAttribute('aria-label', accessibleLabel);
    button.setAttribute('aria-controls', 'product-list');
    button.addEventListener('click', () => renderPage(page, { focus: true }));
    return button;
  }

  if (currentPage > 1) {
    pageNav.append(pageButton('‹', currentPage - 1, 'Попередня сторінка'));
  }
  const pages = [...new Set([1, currentPage - 1, currentPage, currentPage + 1, pageCount])]
    .filter(page => page >= 1 && page <= pageCount).sort((a, b) => a - b);
  for (const [index, page] of pages.entries()) {
    if (index && page - pages[index - 1] > 1) {
      const gap = document.createElement('span');
      gap.textContent = '…';
      gap.setAttribute('aria-hidden', 'true');
      pageNav.append(gap);
    }
    const button = pageButton(String(page), page, `Сторінка ${page}`);
    if (page === currentPage) button.setAttribute('aria-current', 'page');
    pageNav.append(button);
  }
  if (currentPage < pageCount) {
    pageNav.append(pageButton('›', currentPage + 1, 'Наступна сторінка'));
  }
}

loadMore.addEventListener('click', () => renderPage(currentPage + 1, { append: true, focus: true }));

function renderProducts(category = activeCategory, announce = false) {
  activeCategory = category;
  const terms = searchWords(searchInput.value);
  searching = terms.length > 0;
  clearSearch.hidden = !searchInput.value;
  status.classList.toggle('sr-only', !searching);
  selection = searchableProducts
    .filter(({ item, text, compact }) => (category === 'all' || item.category === category)
      && terms.every(term => text.includes(term)
        || (/\p{L}/u.test(term) && /\p{N}/u.test(term) && compact.includes(term))))
    .map(({ item }) => item);
  for (const button of filters.querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(button.value === category));
  }
  renderPage(1, { announce });
}

function renderPage(page, { append = false, focus = false, announce = true } = {}) {
  const pageCount = Math.ceil(selection.length / pageSize);
  currentPage = Math.min(page, Math.max(1, pageCount));
  const start = (currentPage - 1) * pageSize;
  const cards = selection.slice(start, start + pageSize).map((example, index) => {
    const card = document.createElement('article');
    card.className = 'product-card';
    const frame = document.createElement('div');
    frame.className = 'photo';
    const framing = catalog.photoFraming?.[example.post];
    if (framing) {
      const [position, scale] = framing;
      frame.style.setProperty('--photo-position', position);
      frame.style.setProperty('--photo-scale', scale);
    }
    frame.append(photo(example));
    const copy = document.createElement('div');
    copy.className = 'product-copy';
    const title = document.createElement('h3');
    title.textContent = example.title;
    const description = document.createElement('p');
    description.textContent = example.description;
    const prices = document.createElement('ul');
    prices.className = 'product-prices';
    const variants = example.variants.length ? example.variants : [{ label: '', price: null }];
    for (const variant of variants) {
      const row = document.createElement('li');
      const price = Number.isFinite(variant.price) ? `${priceFormat.format(variant.price)}\u00a0грн` : 'Уточнити ціну';
      row.textContent = variant.label ? `${variant.label} — ${price}` : price;
      prices.append(row);
    }
    const source = document.createElement('a');
    source.className = 'text-link';
    source.href = `https://www.instagram.com/${example.sourceType === "reel" ? "reel" : "p"}/${example.post}/`;
    source.textContent = 'Допис в Instagram';
    source.setAttribute('aria-label', `Допис в Instagram — ${example.title}`);
    const sourceInfo = document.createElement('div');
    sourceInfo.className = 'product-source';
    if (example.image && example.illustrativePhoto) {
      const note = document.createElement('small');
      note.textContent = 'Ілюстрація з Instagram · AI-позначка';
      sourceInfo.append(note);
    }
    sourceInfo.append(source);
    copy.append(title, description, prices, sourceInfo, order.controls(example));
    card.append(frame, copy);
    observe(card, index);
    return card;
  });
  if (append) {
    products.append(...cards);
  } else {
    for (const card of products.children) reveal?.unobserve(card);
    products.replaceChildren(...cards);
  }
  renderPagination(pageCount);
  if (!cards.length) {
    const empty = document.createElement('p');
    empty.className = 'catalog-empty';
    if (searching) {
      empty.textContent = activeCategory === 'all'
        ? 'Товарів за цим запитом немає. Спробуйте ввести частину назви або моделі.'
        : 'Товарів за цим запитом немає. Спробуйте іншу назву або виберіть «Усі типи».';
    } else {
      empty.textContent = 'Про моделі цієї категорії запитайте в Instagram.';
      const contact = document.createElement('a');
      contact.className = 'text-link';
      contact.href = 'https://www.instagram.com/svitlo.lighting/';
      contact.textContent = 'Відкрити профіль';
      empty.append(' ', contact);
    }
    products.append(empty);
  }
  if (searching) {
    status.textContent = `Знайдено: ${selection.length}${pageCount > 1 ? `. Сторінка ${currentPage} з ${pageCount}.` : ''}`;
  } else if (announce) {
    status.textContent = pageCount
      ? `Сторінка ${currentPage} з ${pageCount}. Показано ${products.children.length} із ${selection.length} товарів.`
      : 'У цій категорії поки немає карток.';
  }
  if (focus && cards.length) {
    const target = cards[0].querySelector('h3');
    target.tabIndex = -1;
    cards[0].classList.add('shown');
    target.focus({ preventScroll: true });
    cards[0].scrollIntoView({ block: 'start' });
  }
}

const visibleCategories = catalog.categories.filter(category =>
  catalog.products.some(product => product.category === category.id));

for (const [index, category] of visibleCategories.entries()) {
  const link = document.createElement('a');
  link.className = 'category-card';
  link.href = '#featured';
  const title = document.createElement('h3');
  title.textContent = category.title;
  const image = photo(category.image ? category : catalog.products.find(product => product.category === category.id));
  image.alt = '';
  link.append(image, title);
  link.addEventListener('click', () => renderProducts(category.id, true));
  observe(link, index);
  categoryList.append(link);
}

for (const category of [{ id: 'all', title: 'Усі типи' }, ...visibleCategories]) {
  const button = document.createElement('button');
  button.type = 'button';
  button.value = category.id;
  button.textContent = category.title;
  button.addEventListener('click', () => renderProducts(category.id, true));
  filters.append(button);
}
filters.hidden = false;
searchForm.hidden = false;
searchForm.addEventListener('submit', event => event.preventDefault());
searchInput.addEventListener('input', () => renderProducts(activeCategory, true));
clearSearch.addEventListener('click', () => {
  searchInput.value = '';
  searchInput.focus();
  renderProducts(activeCategory, true);
});
renderProducts();

if (reveal) {
  document.documentElement.classList.add('reveals');
  document.querySelectorAll('[data-reveal]').forEach(item => reveal.observe(item));
}

const hero = document.querySelector('.hero');
let frame = 0;
function moveHero() {
  frame = 0;
  const offset = Math.min(window.scrollY * .12, hero.offsetHeight * .024);
  hero.style.setProperty('--drift', motion.matches ? '0px' : `${offset}px`);
}
window.addEventListener('scroll', () => {
  if (!frame && !motion.matches) frame = requestAnimationFrame(moveHero);
}, { passive: true });
motion.addEventListener('change', moveHero);
moveHero();
