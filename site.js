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
const filterToggle = document.querySelector('#toggle-filters');
const filterCount = document.querySelector('#filter-count');
const maxPrice = document.querySelector('#max-price');
const priceValue = document.querySelector('#price-value');
const sort = document.querySelector('#catalog-sort');
const defaultSort = sort.querySelector('[value="default"]');
const chips = document.querySelector('#active-filter-chips');
const resetFilters = document.querySelector('#reset-filters');
const priceFormat = new Intl.NumberFormat('uk-UA', { style: 'currency', currency: 'UAH', maximumFractionDigits: 2, minimumFractionDigits: 0 });
const nameSort = new Intl.Collator('uk', { numeric: true });
const instagramAlphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

function instagramPostOrder(shortcode) {
  // Instagram shortcodes encode the chronological media ID in a custom Base64 alphabet.
  if (!/^[A-Za-z0-9_-]+$/.test(shortcode ?? '')) return 0n;
  return [...shortcode].reduce((id, char) => id * 64n + BigInt(instagramAlphabet.indexOf(char)), 0n);
}

const facets = [
  { id: 'brand', choices: [
    ['Lumiart Atelier', /\bLumiart Atelier\b/i], ['HOROZ Electric', /\bHoroz\b/i],
    ['FERON', /\bFeron\b/i], ['Ardero', /\bArdero\b/i],
  ] },
  { id: 'color', choices: [
    ['Білий', /білий|біла|біле|білому/iu, '#f6f3eb'],
    ['Чорний', /чорн(?:ий|а|е|ому|им|ого|ою)/iu, '#292723'],
    ['Золотий', /золот(?:ий|а|е|і|ому|им|ого|ою|ист)/iu, '#b39555'],
    ['Хром', /(?<!\p{L})хром(?!ат)|хромован/iu, '#b9bcbe'],
    ['Бронза', /бронз(?:ов|а|і|у)/iu, '#8d6847'],
    ['Сріблястий', /срібляст|срібн(?:ий|а|е|им|ого|ою)/iu, '#c8c6be'],
  ] },
  { id: 'material', choices: [
    ['Метал', /(?<!\p{L})метал(?!ізован)/iu], ['Скло', /(?<!\p{L})скл(?:о|а|ом|я|у|і)/iu],
    ['Кришталь', /(?<!\p{L})криштал/iu], ['Акрил', /(?<!\p{L})акрил/iu],
    ['Алюміній', /(?<!\p{L})алюміні/iu], ['Латунь', /(?<!\p{L})латун/iu],
    ['Кераміка', /(?<!\p{L})(?:керамі|порцелян)/iu], ['Пластик', /(?<!\p{L})пластик|ABS-пласт/iu],
    ['Силікон', /(?<!\p{L})силікон/iu],
  ] },
];

function searchWords(value) {
  return value.normalize('NFKC').toLocaleLowerCase('uk-UA')
    .replace(/['’ʼ]/gu, '').match(/[\p{L}\p{N}]+/gu) ?? [];
}

const searchableProducts = catalog.products.map(item => {
  const words = searchWords([item.title, item.description, ...item.variants.map(variant => variant.label)].join(' '));
  const prices = item.variants.map(variant => variant.price).filter(Number.isFinite);
  const finish = item.description.split(/[.!?]/u).filter(sentence =>
    /оздоблен|покритт|колір|кольору|корпус|основ/iu.test(sentence) && !/кольорова (?:RGB|підсвітка)/iu.test(sentence));
  const sources = {
    brand: item.title,
    color: [item.title, ...finish, ...item.variants.map(variant => variant.label)].join(' ')
      .replace(/(?:тепл|холодн|нейтральн)[аеий]+ біл[аеий]+|біл[аеий]+ світл[оаи]/giu, ''),
    material: `${item.title} ${item.description}`,
  };
  const tags = facets.map(facet => facet.choices.filter(([, pattern]) => pattern.test(sources[facet.id])).map(([label]) => label));
  return { item, text: words.join(' '), compact: words.join(''), tags, prices, price: prices.length ? Math.min(...prices) : null, postOrder: instagramPostOrder(item.post) };
});
const prices = searchableProducts.flatMap(product => product.prices);
const priceCeiling = Math.max(...prices);
const priceFloor = Math.min(...prices);
maxPrice.min = priceFloor;
maxPrice.max = priceCeiling;
maxPrice.value = priceCeiling;
document.querySelector('#price-min').textContent = priceFormat.format(priceFloor);
document.querySelector('#price-max').textContent = priceFormat.format(priceCeiling);

const facetInputs = facets.map(({ id, choices }, index) => {
  const group = document.querySelector(`#filter-${id}s`);
  const values = new Set(searchableProducts.flatMap(product => product.tags[index]));
  const inputs = [];
  for (const [label,, color] of choices) {
    if (!values.has(label)) continue;
    const entry = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.value = label;
    input.addEventListener('change', () => renderProducts());
    entry.append(input);
    if (color) {
      const swatch = document.createElement('span');
      swatch.className = 'color-swatch';
      swatch.style.backgroundColor = color;
      swatch.setAttribute('aria-hidden', 'true');
      entry.append(swatch);
    }
    entry.append(label);
    group.append(entry);
    inputs.push(input);
  }
  group.closest('fieldset').hidden = !inputs.length;
  return inputs;
});

const pageSize = 16;
const pagination = document.querySelector('#catalog-pagination');
const loadMore = document.querySelector('#load-more');
const pageNav = document.querySelector('#product-pages');
let selection = catalog.products;
let currentPage = 1;
let activeCategory = 'all';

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

function renderProducts(category = activeCategory) {
  activeCategory = category;
  defaultSort.textContent = category === 'chandelier' ? 'Спочатку новіші' : 'За порядком каталогу';
  const terms = searchWords(searchInput.value);
  const limit = maxPrice.valueAsNumber;
  const hasPrice = limit < priceCeiling;
  const checked = facetInputs.map(inputs => inputs.filter(input => input.checked));
  const priceText = `До ${priceFormat.format(limit)}`;
  priceValue.textContent = priceText;
  maxPrice.setAttribute('aria-valuetext', priceText);
  clearSearch.hidden = !searchInput.value;
  const matches = searchableProducts
    .filter(({ item, text, compact, tags, price }) => (category === 'all' || item.category === category)
      && (!hasPrice || (price !== null && price <= limit))
      && checked.every((inputs, index) => !inputs.length || inputs.some(input => tags[index].includes(input.value)))
      && terms.every(term => text.includes(term)
        || (/\p{L}/u.test(term) && /\p{N}/u.test(term) && compact.includes(term))));
  if (sort.value === 'name-asc') {
    matches.sort((a, b) => nameSort.compare(a.item.title, b.item.title));
  } else if (sort.value !== 'default') {
    const direction = sort.value === 'price-asc' ? 1 : -1;
    matches.sort((a, b) => (a.price === null) - (b.price === null) || direction * (a.price - b.price));
  } else if (category === 'chandelier') {
    matches.sort((a, b) => Number(b.postOrder - a.postOrder));
  }
  selection = matches.map(({ item }) => item);
  for (const button of filters.querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(button.value === category));
  }
  const active = [];
  if (category !== 'all') {
    active.push({ label: visibleCategories.find(item => item.id === category).title, remove: () => { activeCategory = 'all'; } });
  }
  if (hasPrice) active.push({ label: priceText, remove: () => { maxPrice.value = priceCeiling; } });
  for (const input of checked.flat()) {
    active.push({ label: input.value, remove: () => { input.checked = false; } });
  }
  renderChips(active);
  renderPage(1);
}

function renderChips(active) {
  filterCount.textContent = active.length ? ` · ${active.length}` : '';
  filterCount.hidden = !active.length;
  chips.hidden = !active.length;
  resetFilters.disabled = !active.length && !searchInput.value;
  chips.replaceChildren(...active.map(({ label, remove }, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-label', `Прибрати фільтр: ${label}`);
    const cross = document.createElement('span');
    cross.setAttribute('aria-hidden', 'true');
    cross.textContent = '×';
    button.append(label, cross);
    button.addEventListener('click', () => {
      remove();
      renderProducts();
      (chips.children[Math.min(index, chips.children.length - 1)] ?? status).focus();
    });
    return button;
  }));
}

function renderPage(page, { append = false, focus = false } = {}) {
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
    const image = photo(example);
    frame.append(image);
    if (example.additionalPhotos?.length) {
      const photos = [example, ...example.additionalPhotos];
      const controls = document.createElement('div');
      controls.className = 'product-photos';
      controls.setAttribute('role', 'group');
      controls.setAttribute('aria-label', `Фото — ${example.title}`);
      for (const [index, picture] of photos.entries()) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = index + 1;
        button.setAttribute('aria-label', `Фото ${index + 1} з ${photos.length}: ${picture.alt}`);
        button.setAttribute('aria-pressed', String(index === 0));
        button.addEventListener('click', () => {
          image.src = `assets/${picture.image}`;
          image.alt = picture.alt;
          controls.querySelector('[aria-pressed="true"]').setAttribute('aria-pressed', 'false');
          button.setAttribute('aria-pressed', 'true');
        });
        controls.append(button);
      }
      frame.append(controls);
    }
    const copy = document.createElement('div');
    copy.className = 'product-copy';
    const title = document.createElement('h3');
    title.textContent = example.title;
    const description = document.createElement('p');
    description.textContent = example.description;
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
    copy.append(title, description, sourceInfo, order.controls(example));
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
    empty.textContent = 'Товарів за цим запитом немає. Спробуйте змінити пошук або фільтри.';
    products.append(empty);
  }
  status.textContent = `Знайдено: ${selection.length}${pageCount > 1 ? ` · Сторінка ${currentPage} з ${pageCount}` : ''}`;
  if (focus && cards.length) {
    const target = cards[0].querySelector('h3');
    target.tabIndex = -1;
    cards[0].classList.add('shown');
    target.focus({ preventScroll: true });
    cards[0].scrollIntoView({ block: 'start' });
  }
}

const categoryCounts = new Map([['all', catalog.products.length]]);
for (const product of catalog.products) {
  categoryCounts.set(product.category, (categoryCounts.get(product.category) ?? 0) + 1);
}
const visibleCategories = catalog.categories.filter(category => categoryCounts.has(category.id));

for (const [index, category] of visibleCategories.entries()) {
  const link = document.createElement('a');
  link.className = 'category-card';
  link.href = '#featured';
  const title = document.createElement('h3');
  title.textContent = category.title;
  const image = photo(category.image ? category : catalog.products.find(product => product.category === category.id));
  image.alt = '';
  link.append(image, title);
  link.addEventListener('click', () => renderProducts(category.id));
  observe(link, index);
  categoryList.append(link);
}

for (const category of [{ id: 'all', title: 'Усі типи' }, ...visibleCategories]) {
  const button = document.createElement('button');
  button.type = 'button';
  button.value = category.id;
  const count = document.createElement('span');
  count.className = 'category-count';
  count.textContent = categoryCounts.get(category.id);
  count.setAttribute('aria-hidden', 'true');
  button.append(category.title, count);
  button.addEventListener('click', () => renderProducts(category.id));
  filters.append(button);
}
filterToggle.closest('.catalog-refine').hidden = false;
filterToggle.addEventListener('click', () => {
  const open = filterToggle.getAttribute('aria-expanded') === 'true';
  filterToggle.setAttribute('aria-expanded', String(!open));
});
document.querySelector('#show-filtered').addEventListener('click', () => {
  filterToggle.setAttribute('aria-expanded', 'false');
  status.focus({ preventScroll: true });
  status.scrollIntoView({ block: 'nearest' });
});
maxPrice.addEventListener('input', () => renderProducts());
sort.addEventListener('change', () => renderProducts());
resetFilters.addEventListener('click', () => {
  maxPrice.value = priceCeiling;
  searchInput.value = '';
  for (const input of facetInputs.flat()) input.checked = false;
  filters.querySelector('[value=all]').focus({ preventScroll: true });
  renderProducts('all');
});
searchForm.hidden = false;
sort.closest('.catalog-toolbar').hidden = false;
searchForm.addEventListener('submit', event => event.preventDefault());
searchInput.addEventListener('input', () => renderProducts());
clearSearch.addEventListener('click', () => {
  searchInput.value = '';
  searchInput.focus();
  renderProducts();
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
