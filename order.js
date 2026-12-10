const order = (() => {
  const cart = new Map();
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
  const confirmation = document.querySelector('#checkout-confirmation');
  const submitOrder = form.querySelector('button[type=submit]');
  const closeOrder = document.querySelector('#close-order');
  const checkoutFields = form.querySelector('.checkout-fields');
  const bankConsent = form.elements.showBank;
  const bank = {
    recipient: 'ФОП МЕЛЬНИЧУК ВІКТОР ВОЛОДИМИРОВИЧ',
    iban: 'UA983052990000026003011811095',
    taxId: '3097922758',
    purpose: 'оплата за товар',
  };
  // Public Web3Forms form identifier for the verified test inbox.
  const orderAccessKey = '';
  const money = new Intl.NumberFormat('uk-UA', { maximumFractionDigits: 2 });
  const format = amount => `${money.format(amount)} грн`;
  const variantText = ({ label, price }) => {
    const amount = Number.isFinite(price) ? `${money.format(price)}\u00a0грн` : 'Ціну уточнять';
    return label ? `${amount} — ${label}` : amount;
  };
  let lastTrigger = opener;
  let reference = '';
  let sending = false;
  const orderReference = () => reference ||= crypto.randomUUID().replaceAll('-', '').slice(0, 12).toUpperCase();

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
    const usesBank = form.elements.payment.value === 'iban';
    bankPayment.hidden = !usesBank;
    bankConsent.disabled = !usesBank;
    if (!usesBank) bankConsent.checked = false;
    bankDetails.hidden = !usesBank || !bankConsent.checked;
    bankStatus.textContent = '';
  }

  function resetPaymentPreview() {
    reference = '';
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
    if (sending) return;
    const notice = orderAccessKey ? 'Тестову заявку буде передано на пошту через Web3Forms.' : 'Онлайн-надсилання замовлень ще готуємо.';
    if (checkoutStatus.textContent !== notice) checkoutStatus.textContent = notice;
  }
  resetCheckoutStatus();
  if (orderAccessKey) submitOrder.textContent = 'Надіслати тестове замовлення';

  function setSending(pending) {
    sending = pending;
    submitOrder.disabled = pending;
    submitOrder.textContent = pending ? 'Надсилаємо…' : 'Надіслати тестове замовлення';
    closeOrder.disabled = pending;
    checkoutFields.inert = pending;
    items.inert = pending;
  }

  function refresh() {
    count.textContent = [...cart.values()].reduce((sum, line) => sum + line.quantity, 0);
    document.querySelector('#order-empty').hidden = cart.size > 0 || !confirmation.hidden;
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
        resetPaymentPreview();
        resetCheckoutStatus();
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
  closeOrder.addEventListener('click', () => dialog.close());
  dialog.addEventListener('cancel', event => {
    if (sending) event.preventDefault();
  });
  dialog.addEventListener('close', () => {
    deliveryLookup.close();
    (lastTrigger.isConnected ? lastTrigger : opener).focus();
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!cart.size || sending) return;
    if (!orderAccessKey) {
      checkoutStatus.textContent = 'Дані перевірено. Замовлення не надіслано, бо онлайн-надсилання ще готуємо.';
      return;
    }
    const details = new FormData(form);
    const chosenLabel = name => form.querySelector(`[name="${name}"]:checked`).labels[0].textContent.trim();
    const location = [details.get('city'), details.get('branch'), details.get('address')]
      .map(value => value?.trim()).filter(Boolean);
    const reference = orderReference();
    const message = [
      'Тестова заявка Svitlo Lighting.',
      summary.value,
      `Покупець: ${details.get('name').trim()} ${details.get('surname').trim()}`,
      `Телефон: ${details.get('phone').trim()}`,
      `Доставка: ${[chosenLabel('delivery'), ...location].join(', ')}`,
      `Оплата: ${chosenLabel('payment')}`,
      details.get('payment') === 'iban' ? `Призначення платежу: ${bank.purpose}` : '',
      details.get('comment').trim() ? `Коментар: ${details.get('comment').trim()}` : '',
    ].filter(Boolean).join('\n\n');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    setSending(true);
    checkoutStatus.textContent = 'Надсилаємо тестове замовлення…';
    try {
      const response = await fetch('https://api.web3forms.com/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          access_key: orderAccessKey,
          subject: `Тестове замовлення Svitlo Lighting №${reference}`,
          from_name: 'Svitlo Lighting',
          message,
          botcheck: details.has('botcheck'),
        }),
        signal: controller.signal,
      });
      const result = await response.json();
      if (!response.ok || result.success !== true) throw new Error('Submission was not accepted');
      cart.clear();
      form.reset();
      updateDelivery();
      resetPaymentPreview();
      confirmation.textContent = `Тестове замовлення №${reference} надіслано.`;
      confirmation.hidden = false;
      refresh();
      confirmation.focus();
    } catch {
      checkoutStatus.textContent = 'Не вдалося підтвердити надсилання. Дані збережено у формі. Спробуйте ще раз.';
    } finally {
      clearTimeout(timer);
      setSending(false);
    }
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
        confirmation.hidden = true;
        const existing = cart.get(key)?.quantity ?? 0;
        cart.set(key, { title: product.title, variant: variants[variantIndex], quantity: Math.min(99, existing + quantity.valueAsNumber) });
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
