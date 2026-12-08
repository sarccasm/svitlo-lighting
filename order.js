const order = (() => {
  const cart = new Map();
  const dialog = document.querySelector('#order-dialog');
  const opener = document.querySelector('#open-order');
  const form = document.querySelector('#order-form');
  const items = document.querySelector('#order-items');
  const summary = document.querySelector('#order-summary');
  const status = document.querySelector('#cart-status');
  const count = document.querySelector('#order-count');
  const money = new Intl.NumberFormat('uk-UA', { maximumFractionDigits: 2 });
  const format = amount => `${money.format(amount)} грн`;
  const variantText = ({ label, price }) => {
    const amount = Number.isFinite(price) ? `${money.format(price)}\u00a0грн` : 'Ціну уточнять';
    return label ? `${amount} — ${label}` : amount;
  };
  let lastTrigger = opener;

  function refresh() {
    count.textContent = [...cart.values()].reduce((sum, line) => sum + line.quantity, 0);
    document.querySelector('#order-empty').hidden = cart.size > 0;
    form.hidden = !cart.size;
    items.replaceChildren();
    let total = 0;
    let quote = false;
    const lines = [];
    for (const [key, { title, variant, quantity }] of cart) {
      const item = document.createElement('li');
      const name = variant.label ? `${title} — ${variant.label}` : title;
      const known = Number.isFinite(variant.price);
      const subtotal = known ? variant.price * quantity : null;
      total += subtotal ?? 0;
      quote ||= !known;
      const line = `${name} × ${quantity} — ${known ? format(subtotal) : 'Ціну уточнять'}`;
      lines.push(line);
      const label = document.createElement('span');
      label.textContent = line;
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'button button-outline';
      remove.textContent = 'Видалити';
      remove.setAttribute('aria-label', `Видалити ${name}`);
      remove.addEventListener('click', () => {
        cart.delete(key);
        refresh();
        (items.querySelector('button') ?? document.querySelector('#close-order')).focus();
      });
      item.append(label, remove);
      items.append(item);
    }
    const amount = quote ? `Відомі ціни: ${format(total)}. Решту цін уточнять.` : `Орієнтовна сума: ${format(total)}`;
    document.querySelector('#order-total').textContent = amount;
    summary.value = [...lines, amount].join('\n');
  }

  opener.hidden = false;
  opener.addEventListener('click', () => {
    lastTrigger = opener;
    refresh();
    dialog.showModal();
  });
  document.querySelector('#close-order').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => (lastTrigger.isConnected ? lastTrigger : opener).focus());
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!cart.size) return;
    refresh();
    const details = new FormData(form);
    const subject = 'Тестове замовлення Svitlo Lighting';
    const body = [
      'Тестове замовлення',
      summary.value,
      `Ім’я: ${details.get('name')}`,
      `Телефон: ${details.get('phone')}`,
      `Коментар: ${details.get('comment') || '—'}`,
    ].join('\n\n');
    location.href = `mailto:a.fivko@gmail.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  });

  return {
    controls(product) {
      const controls = document.createElement('form');
      controls.className = 'product-order';
      const variants = product.variants.length ? product.variants : [{ label: '', price: null }];
      let variant;
      if (variants.length > 1) {
        variant = document.createElement('select');
        variant.required = true;
        variant.setAttribute('aria-label', `Оберіть варіант — ${product.title}`);
        const prompt = new Option('Оберіть варіант', '');
        prompt.disabled = true;
        variant.add(prompt);
        for (const [index, option] of variants.entries()) {
          variant.add(new Option(variantText(option), index));
        }
        variant.value = '';
        const variantField = document.createElement('div');
        variantField.className = 'product-variant';
        const variantValue = document.createElement('span');
        variantValue.className = 'product-variant-value';
        variantValue.setAttribute('aria-hidden', 'true');
        const showVariant = () => {
          variantValue.textContent = variant.selectedOptions[0].textContent;
        };
        showVariant();
        variant.addEventListener('change', showVariant);
        variantField.append(variant, variantValue);
        controls.append(variantField);
      } else {
        const price = document.createElement('div');
        price.className = 'product-price';
        price.textContent = variantText(variants[0]);
        controls.append(price);
      }
      const quantity = document.createElement('input');
      quantity.type = 'number';
      quantity.min = '1';
      quantity.max = '99';
      quantity.value = '1';
      quantity.required = true;
      quantity.setAttribute('aria-label', `Кількість — ${product.title}`);
      const add = document.createElement('button');
      add.type = 'submit';
      add.className = 'button button-outline';
      add.textContent = 'До кошика';
      controls.append(quantity, add);
      controls.addEventListener('submit', event => {
        event.preventDefault();
        const variantIndex = Number(variant?.value ?? 0);
        const key = `${product.post}:${variantIndex}`;
        const existing = cart.get(key)?.quantity ?? 0;
        cart.set(key, { title: product.title, variant: variants[variantIndex], quantity: Math.min(99, existing + quantity.valueAsNumber) });
        refresh();
        status.textContent = `${product.title} додано до кошика. У кошику ${count.textContent} одиниць.`;
        lastTrigger = add;
        dialog.showModal();
      });
      return controls;
    },
  };
})();
