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

function renderProducts(category = 'all', announce = false) {
  const examples = catalog.examples.filter(item => category === 'all' || item.category === category);
  for (const button of filters.querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(button.value === category));
  }
  const cards = examples.map((example, index) => {
    const card = document.createElement('article');
    card.className = 'product-card';
    const frame = document.createElement('div');
    frame.className = 'photo';
    frame.append(photo(example));
    const copy = document.createElement('div');
    copy.className = 'product-copy';
    const title = document.createElement('h3');
    title.textContent = example.title;
    const description = document.createElement('p');
    description.textContent = example.description;
    copy.append(title, description);
    card.append(frame, copy);
    observe(card, index);
    return card;
  });
  for (const card of products.children) reveal?.unobserve(card);
  products.replaceChildren(...cards);
  if (announce) status.textContent = `Прикладів у добірці: ${cards.length}`;
}

for (const [index, category] of catalog.categories.entries()) {
  const link = document.createElement('a');
  link.className = 'category-card';
  link.href = '#featured';
  const title = document.createElement('h3');
  title.textContent = category.title;
  const image = photo(category);
  image.alt = '';
  link.append(image, title);
  link.addEventListener('click', () => renderProducts(category.id, true));
  observe(link, index);
  categoryList.append(link);
}

for (const category of [{ id: 'all', title: 'Усі типи' }, ...catalog.categories]) {
  const button = document.createElement('button');
  button.type = 'button';
  button.value = category.id;
  button.textContent = category.title;
  button.addEventListener('click', () => renderProducts(category.id, true));
  filters.append(button);
}
filters.hidden = false;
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
