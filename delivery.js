const deliveryLookup = (() => {
  const endpoint = 'https://api.novaposhta.ua/v2.0/json/';
  const cityInput = document.querySelector('#checkout-city');
  const branchInput = document.querySelector('#checkout-branch');
  let selectedCity = null;

  async function query(modelName, calledMethod, methodProperties, signal) {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
      body: JSON.stringify({ modelName, calledMethod, methodProperties }),
      signal,
    });
    if (!response.ok) throw new Error('Directory HTTP error');
    const result = await response.json();
    if (!result.success) throw new Error('Directory search error');
    return result.data;
  }

  function suggestions(input, search, { minLength, searchOnFocus = false, onEdit, onSelect }) {
    const list = document.getElementById(input.getAttribute('aria-controls'));
    const status = document.getElementById(input.getAttribute('aria-describedby'));
    let timer;
    let controller;
    let matches = [];
    let active = -1;

    function close() {
      clearTimeout(timer);
      controller?.abort();
      list.hidden = true;
      list.replaceChildren();
      input.setAttribute('aria-expanded', 'false');
      input.removeAttribute('aria-activedescendant');
      if (status.textContent === 'Пошук…') status.textContent = '';
      matches = [];
      active = -1;
    }

    function choose(option) {
      input.value = option.label;
      close();
      status.textContent = '';
      onSelect?.(option);
      input.dispatchEvent(new Event('change', { bubbles: true }));
    }

    function scheduleSearch() {
      close();
      status.textContent = '';
      const term = input.value.trim();
      if (term.length < minLength) return;
      timer = setTimeout(async () => {
        const request = new AbortController();
        controller = request;
        status.textContent = 'Пошук…';
        try {
          const results = await search(term, request.signal);
          if (request.signal.aborted) return;
          matches = results ?? [];
          status.textContent = results === null
            ? 'Для підказок виберіть населений пункт зі списку.'
            : matches.length ? 'Виберіть зі списку або продовжуйте вводити.' : 'Збігів немає. Можна ввести вручну.';
          if (!matches.length) return;
          list.replaceChildren(...matches.map((option, index) => {
            const row = document.createElement('li');
            row.id = `${list.id}-${index}`;
            row.setAttribute('role', 'option');
            row.setAttribute('aria-selected', 'false');
            row.textContent = option.label;
            row.addEventListener('pointerdown', event => event.preventDefault());
            row.addEventListener('click', () => choose(option));
            return row;
          }));
          list.hidden = false;
          input.setAttribute('aria-expanded', 'true');
        } catch {
          if (!request.signal.aborted) status.textContent = 'Підказки недоступні. Введіть дані вручну.';
        }
      }, 300);
    }

    input.addEventListener('input', () => {
      onEdit?.();
      scheduleSearch();
    });
    if (searchOnFocus) input.addEventListener('focus', scheduleSearch);

    input.addEventListener('blur', close);
    input.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !list.hidden) {
        event.preventDefault();
        event.stopPropagation();
        close();
      }
      if (!matches.length) return;
      if (event.key === 'Enter' && active >= 0) {
        event.preventDefault();
        choose(matches[active]);
      }
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
      event.preventDefault();
      active = event.key === 'ArrowDown' ? Math.min(active + 1, matches.length - 1) : Math.max(active - 1, 0);
      for (const [index, row] of [...list.children].entries()) row.setAttribute('aria-selected', String(index === active));
      const row = list.children[active];
      input.setAttribute('aria-activedescendant', row.id);
      row.scrollIntoView({ block: 'nearest' });
    });
    return close;
  }

  const closeBranch = suggestions(branchInput, async (term, signal) => {
    if (!selectedCity) return null;
    const properties = {
      SettlementRef: selectedCity.ref,
      Limit: '50', Page: '1',
    };
    const searchTerm = term.replace(/^№\s*/u, '');
    if (searchTerm) properties.FindByString = searchTerm;
    const rows = await query('AddressGeneral', 'getWarehouses', properties, signal);
    return rows.filter(row => row.CategoryOfWarehouse === 'Branch').slice(0, 10).map(row => ({ label: row.Description }));
  }, { minLength: 0, searchOnFocus: true });

  const closeCity = suggestions(cityInput, async (term, signal) => {
    const rows = await query('Address', 'searchSettlements', { CityName: term, Limit: '10', Page: '1' }, signal);
    return (rows[0]?.Addresses ?? []).map(city => ({ label: city.Present, ref: city.Ref }));
  }, {
    minLength: 2,
    onEdit() {
      selectedCity = null;
      branchInput.value = '';
      closeBranch();
      document.querySelector('#branch-status').textContent = '';
    },
    onSelect(city) {
      selectedCity = city;
      if (!branchInput.disabled) branchInput.focus();
    },
  });

  return { close() { closeCity(); closeBranch(); } };
})();
