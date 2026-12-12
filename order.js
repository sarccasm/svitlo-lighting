const order = (() => {
  const cart = new Map();
  const catalogByPost = new Map(catalog.products.map(product => [
    product.post, { title: product.title, variants: structuredClone(product.variants) },
  ]));
  const unpricedVariant = { label: '', price: null };

  function cartLine(post, index, quantity) {
    const product = catalogByPost.get(post);
    if (!product || !Number.isInteger(index) || !Number.isInteger(quantity) || quantity < 1 || quantity > 99) return null;
    const variant = product.variants.length ? product.variants[index] : index === 0 ? unpricedVariant : null;
    if (!variant) return null;
    const cents = variant.price == null ? null : Math.round(variant.price * 100);
    if (cents !== null && (!Number.isFinite(variant.price) || variant.price <= 0 || !Number.isSafeInteger(cents * quantity))) return null;
    return { title: product.title, variant, quantity, cents };
  }
  const dialog = document.querySelector('#order-dialog');
  const opener = document.querySelector('#open-order');
  const form = document.querySelector('#order-form');
  const items = document.querySelector('#order-items');
  const summary = document.querySelector('#order-summary');
  const status = document.querySelector('#cart-status');
  const count = document.querySelector('#order-count');
  const bankPayment = document.querySelector('#bank-payment');
  const bankDetails = document.querySelector('#bank-details');
  const bankStatus = document.querySelector('#bank-status');
  const checkoutStatus = document.querySelector('#checkout-status');
  const publicOrders = document.body.hasAttribute('data-public-orders');
  const received = document.querySelector('#order-received');
  let submitting = false;
  let lastTestSubmission;
  if (publicOrders) {
    document.querySelector('.order-test-note').textContent = 'Магазин використає контактні дані й адресу доставки, щоб підтвердити та виконати ваше замовлення.';
    form.querySelector('[type="submit"]').textContent = 'Оформити замовлення';
  }
  const closeOrder = document.querySelector('#close-order');
  const bankConsent = form.elements.showBank;
  const bank = {
    recipient: 'ФОП МЕЛЬНИЧУК ВІКТОР ВОЛОДИМИРОВИЧ',
    iban: 'UA983052990000026003011811095',
    taxId: '3097922758',
    purpose: 'оплата за товар',
  };
  const money = new Intl.NumberFormat('uk-UA', { maximumFractionDigits: 2 });
  const format = amount => `${money.format(amount)} грн`;
  const variantText = ({ label, price }) => {
    const amount = Number.isFinite(price) ? `${money.format(price)}\u00a0грн` : 'Ціну уточнять';
    return label ? `${amount} — ${label}` : amount;
  };
  let lastTrigger = opener;

  function updateDelivery() {
    deliveryLookup.close();
    const delivery = form.elements.delivery.value;
    document.querySelector('#pickup-location').hidden = delivery !== 'pickup';
    const fields = { city: ['branch', 'courier'].includes(delivery), branch: delivery === 'branch', address: delivery === 'courier' };
    for (const [name, visible] of Object.entries(fields)) {
      const input = form.elements[name];
      document.querySelector(`#delivery-${name}`).hidden = !visible;
      input.disabled = !visible;
      input.required = visible;
    }
  }

  function updatePayment() {
    if (document.body.hasAttribute('data-test-order-api')) {
      bankPayment.hidden = true;
      bankConsent.disabled = true;
      return;
    }
    const usesBank = form.elements.payment.value === 'iban';
    bankPayment.hidden = !usesBank;
    bankConsent.disabled = !usesBank;
    if (!usesBank) bankConsent.checked = false;
    bankDetails.hidden = !usesBank || !bankConsent.checked;
    bankStatus.textContent = '';
  }

  function resetPaymentPreview() {
    bankConsent.checked = false;
    updatePayment();
  }

  for (const [id, value] of [
    ['bank-recipient', bank.recipient], ['bank-iban', bank.iban],
    ['bank-tax-id', bank.taxId], ['bank-purpose', bank.purpose],
  ]) {
    document.getElementById(id).textContent = value;
  }
  for (const [id, value] of [
    ['copy-iban', bank.iban], ['copy-tax-id', bank.taxId], ['copy-purpose', bank.purpose],
  ]) {
    document.getElementById(id).addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(value);
        bankStatus.textContent = 'Скопійовано.';
      } catch {
        bankStatus.textContent = 'Виділіть текст і скопіюйте вручну.';
      }
    });
  }

  form.addEventListener('change', event => {
    if (event.target.name === 'delivery') updateDelivery();
    if (event.target.name === 'payment' || event.target === bankConsent) updatePayment();
    resetCheckoutStatus();
  });
  form.addEventListener('input', resetCheckoutStatus);

  function resetCheckoutStatus() {
    const notice = publicOrders ? 'Магазин зв’яжеться з вами, щоб підтвердити наявність, суму й доставку.' : 'Онлайн-надсилання замовлень ще готуємо.';
    if (checkoutStatus.textContent !== notice) checkoutStatus.textContent = notice;
  }
  if (publicOrders) resetCheckoutStatus();

  function refresh() {
    count.textContent = [...cart.values()].reduce((sum, line) => sum + line.quantity, 0);
    document.querySelector('#order-empty').hidden = cart.size > 0 || !received.hidden;
    form.hidden = !cart.size;
    items.replaceChildren();
    let total = 0;
    let quote = false;
    const lines = [];
    for (const [key, { post, index, quantity }] of cart) {
      const lineData = cartLine(post, index, quantity);
      if (!lineData) continue;
      const { title, variant, cents } = lineData;
      const item = document.createElement('li');
      const name = variant.label ? `${title} — ${variant.label}` : title;
      const known = cents !== null;
      const subtotal = known ? cents * quantity : null;
      total += subtotal ?? 0;
      quote ||= !known;
      const line = `${name} × ${quantity} — ${known ? format(subtotal / 100) : 'Ціну уточнять'}`;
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
        resetPaymentPreview();
        resetCheckoutStatus();
        refresh();
        (items.querySelector('button') ?? document.querySelector('#close-order')).focus();
      });
      item.append(label, remove);
      items.append(item);
    }
    const amount = quote ? `Відомі ціни: ${format(total / 100)}. Решту цін уточнять.` : `Орієнтовна сума: ${format(total / 100)}`;
    document.querySelector('#order-total').textContent = amount;
    summary.value = [...lines, amount].join('\n');
  }

  opener.hidden = false;
  opener.addEventListener('click', () => {
    lastTrigger = opener;
    refresh();
    dialog.showModal();
  });
  closeOrder.addEventListener('click', () => dialog.close());
  dialog.addEventListener('cancel', event => { if (submitting) event.preventDefault(); });
  dialog.addEventListener('close', () => {
    deliveryLookup.close();
    (lastTrigger.isConnected ? lastTrigger : opener).focus();
  });
  function validateCheckoutFields() {
    const phone = form.elements.phone;
    const value = phone.value.trim();
    const digits = value.replace(/[^0-9]/g, '');
    const validPhone = /^\+?[0-9(). -]+$/.test(value) && /^(?:380|0)[0-9]{9}$/.test(digits)
      && (!value.startsWith('+') || digits.startsWith('380'));
    phone.setCustomValidity(validPhone || !value ? '' : 'Введіть український номер у форматі +380XXXXXXXXX або 0XXXXXXXXX.');
    for (const name of ['city', 'branch', 'address']) {
      const input = form.elements[name];
      const normalized = input.value.trim();
      const hasName = /\p{L}/u.test(normalized);
      const valid = name === 'address'
        ? hasName && /\p{N}|б\s*\/\s*н|без номера/iu.test(normalized)
        : hasName || (name === 'branch' && /\p{N}/u.test(normalized));
      input.setCustomValidity(!input.disabled && input.value && !valid ? 'Введіть змістовне значення для доставки.' : '');
    }
  }

  form.addEventListener('input', validateCheckoutFields);
  form.addEventListener('change', validateCheckoutFields);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!cart.size || submitting) return;
    validateCheckoutFields();
    if (!form.reportValidity()) return;
    if ([...cart.values()].some(({ post, index, quantity }) => !cartLine(post, index, quantity))) {
      checkoutStatus.textContent = 'Не вдалося перевірити кошик. Перевиберіть товари.';
      return;
    }
    refresh();
    if (document.body.hasAttribute('data-test-order-api')) {
      const submit = form.querySelector('[type="submit"]');
      if (submit.disabled) return;
      const details = Object.fromEntries(new FormData(form));
      const verificationWidget = form.querySelector('.cf-turnstile');
      const turnstileToken = details['cf-turnstile-response'];
      delete details['cf-turnstile-response'];
      if (verificationWidget && !turnstileToken) {
        checkoutStatus.textContent = 'Дочекайтеся перевірки безпеки або пройдіть її, якщо з’явився запит.';
        return;
      }
      delete details.items;
      delete details.showBank;
      const payload = { items: [...cart.values()], details };
      const contents = JSON.stringify(payload);
      if (lastTestSubmission?.contents !== contents) lastTestSubmission = { contents, id: crypto.randomUUID() };
      submit.disabled = true;
      submitting = true;
      closeOrder.disabled = true;
      form.inert = true;
      checkoutStatus.textContent = publicOrders ? 'Надсилаємо замовлення…' : 'Сервер перевіряє тестове замовлення…';
      try {
        const response = await fetch('/api/test-order', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...payload, requestId: lastTestSubmission.id, turnstileToken }),
        });
        const result = await response.json();
        if (publicOrders && response.ok && result.test === false && result.emailAccepted) {
          received.textContent = `Замовлення надіслано. Сума товарів — ${format(result.totalCents / 100)}. Магазин зв’яжеться з вами для підтвердження.`;
          received.hidden = false;
          cart.clear();
          form.reset();
          updateDelivery();
          lastTestSubmission = undefined;
          refresh();
          received.focus();
          return;
        }
        checkoutStatus.textContent = response.ok && result.test === true
          ? `Сервер підтвердив тестову суму ${format(result.totalCents / 100)}. ${result.emailAccepted ? 'Поштовий сервіс прийняв тестовий лист.' : 'Надсилання пошти вимкнене.'} Оплату не проведено.`
          : result.error || 'Сервер не підтвердив замовлення.';
      } catch {
        checkoutStatus.textContent = 'Сервер недоступний. Дані залишилися у формі.';
      } finally {
        submitting = false;
        closeOrder.disabled = false;
        form.inert = false;
        submit.disabled = false;
        if (verificationWidget) window.turnstile?.reset(verificationWidget);
      }
      return;
    }
    checkoutStatus.textContent = 'Дані перевірено. Замовлення не надіслано, бо онлайн-надсилання ще готуємо.';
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
        const requested = quantity.valueAsNumber;
        if (!cartLine(product.post, variantIndex, requested)) return;
        if (existing + requested > 99) {
          quantity.setCustomValidity('У кошику може бути максимум 99 одиниць цього варіанта.');
          quantity.reportValidity();
          quantity.setCustomValidity('');
          return;
        }
        cart.set(key, { post: product.post, index: variantIndex, quantity: existing + requested });
        received.hidden = true;
        resetPaymentPreview();
        resetCheckoutStatus();
        refresh();
        status.textContent = `${product.title} додано до кошика. У кошику ${count.textContent} одиниць.`;
        lastTrigger = add;
        dialog.showModal();
      });
      return controls;
    },
  };
})();
