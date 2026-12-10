export function preparePrices(items, now = new Date()) {
  const active = items.filter(item => {
    const start = Date.parse(item.effectiveStartDate);
    const end = item.effectiveEndDate ? Date.parse(item.effectiveEndDate) : Infinity;
    return Number.isFinite(start) && start <= now.getTime() && end >= now.getTime()
      && item.currencyCode === 'USD' && item.type === 'Consumption'
      && Number.isFinite(item.retailPrice) && item.retailPrice >= 0
      && item.meterId && item.productName && item.meterName && item.unitOfMeasure;
  });
  const groups = new Map();
  for (const item of active) {
    const key = [item.meterId, item.skuId, item.productId, item.armRegionName].join('|');
    const group = groups.get(key) || [];
    group.push(item);
    groups.set(key, group);
  }
  let excluded = 0;
  const prices = [];
  for (const [id, group] of groups) {
    if (group.some(item => Number(item.tierMinimumUnits) > 0)) {
      excluded++;
      continue;
    }
    group.sort((a, b) => Date.parse(b.effectiveStartDate) - Date.parse(a.effectiveStartDate));
    prices.push({ ...group[0], id });
  }
  prices.sort((a, b) => a.productName.localeCompare(b.productName) || a.meterName.localeCompare(b.meterName));
  return { prices, excluded };
}

export function calculateTotal(entries) {
  return entries.reduce((sum, entry) => sum + entry.retailPrice * entry.quantity, 0);
}

if (typeof document !== 'undefined') {
  const $ = selector => document.querySelector(selector);
  const state = { prices: [], entries: [], loading: false, error: '', fetchedAt: null, excluded: 0, selectedCategory: 'all', search: '', request: 0 };
  const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 8 });
  const rate = value => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 8 }).format(value);
  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
  const categories = [
    { id: 'all', label: 'Todos os serviços', icon: '✳', match: () => true },
    { id: 'models', label: 'Modelos de IA', icon: '◈', match: p => p.serviceName === 'Foundry Models' },
    { id: 'tools', label: 'Ferramentas de IA', icon: '✦', match: p => p.serviceName === 'Foundry Tools' },
    { id: 'other', label: 'Outros serviços', icon: '◇', match: p => !['Foundry Models', 'Foundry Tools'].includes(p.serviceName) },
  ];
  const glyph = p => p.serviceName === 'Foundry Models' ? '◈' : p.serviceName === 'Foundry Tools' ? '✦' : '◇';
  const quantityText = p => `${escapeHtml(p.unitOfMeasure)} · ${escapeHtml(p.meterName)}`;

  function renderCategories() {
    $('#categories').innerHTML = categories.map(category => {
      const count = state.prices.filter(category.match).length;
      return `<button class="category ${state.selectedCategory === category.id ? 'active' : ''}" data-category="${category.id}" aria-pressed="${state.selectedCategory === category.id}"><span class="category-icon">${category.icon}</span><span>${category.label}</span><span class="category-count">${count}</span></button>`;
    }).join('');
  }

  function renderCatalog() {
    const filter = categories.find(c => c.id === state.selectedCategory);
    const query = state.search.trim().toLocaleLowerCase();
    const matches = state.prices.filter(p => filter.match(p) && `${p.productName} ${p.meterName} ${p.skuName}`.toLocaleLowerCase().includes(query));
    $('#results-count').textContent = state.loading ? 'Consultando medidores...' : `${matches.length.toLocaleString('pt-BR')} medidores encontrados`;
    if (state.loading) {
      $('#catalog').innerHTML = '<div class="catalog-message"><span class="spinner"></span> Buscando preços diretamente no Azure...</div>';
      return;
    }
    if (state.error) {
      $('#catalog').innerHTML = `<div class="catalog-message error"><strong>Não foi possível carregar os preços.</strong><p>${escapeHtml(state.error)}</p><button class="retry" id="retry">Tentar novamente</button></div>`;
      return;
    }
    if (!matches.length) {
      $('#catalog').innerHTML = '<div class="catalog-message">Nenhum medidor encontrado. Experimente outra busca ou região.</div>';
      return;
    }
    $('#catalog').innerHTML = matches.slice(0, 60).map(p => `<article class="product-card" draggable="true" data-id="${escapeHtml(p.id)}">
      <div class="product-top"><span class="product-icon">${glyph(p)}</span><button class="add-button" data-add="${escapeHtml(p.id)}" aria-label="Adicionar ${escapeHtml(p.productName)}: ${escapeHtml(p.meterName)}">+</button></div>
      <div class="product-service">${escapeHtml(p.serviceName)}</div>
      <h3>${escapeHtml(p.productName)}</h3>
      <p class="meter-name">${escapeHtml(p.meterName)}</p>
      <div class="product-bottom"><span><strong>${rate(p.retailPrice)}</strong><small> / ${escapeHtml(p.unitOfMeasure)}</small></span><span class="drag-hint" aria-hidden="true">⠿</span></div>
    </article>`).join('');
    if (matches.length > 60) $('#catalog').insertAdjacentHTML('beforeend', `<p class="more-results">Mostrando 60 de ${matches.length.toLocaleString('pt-BR')} resultados. Refine sua busca para encontrar outros medidores.</p>`);
  }

  function renderEstimate() {
    const total = calculateTotal(state.entries);
    $('#total').textContent = money.format(total);
    $('#item-count').textContent = `${state.entries.length} ${state.entries.length === 1 ? 'medidor' : 'medidores'}`;
    $('#estimate-list').innerHTML = state.entries.length ? state.entries.map(entry => `<div class="estimate-item">
      <div class="estimate-item-heading"><span class="estimate-icon">${glyph(entry)}</span><div><strong>${escapeHtml(entry.productName)}</strong><span>${escapeHtml(entry.meterName)}</span></div><button class="remove-button" data-remove="${escapeHtml(entry.entryId)}" aria-label="Remover ${escapeHtml(entry.productName)}: ${escapeHtml(entry.meterName)}">×</button></div>
      <div class="estimate-meta">${escapeHtml(entry.armRegionName)} · ${rate(entry.retailPrice)} / ${escapeHtml(entry.unitOfMeasure)}</div>
      <div class="quantity-row"><label for="quantity-${entry.entryId}">Quantidade mensal <span>(${escapeHtml(entry.unitOfMeasure)})</span></label><input id="quantity-${entry.entryId}" data-quantity="${entry.entryId}" type="number" min="0" step="any" value="${entry.quantity}" aria-describedby="unit-${entry.entryId}"></div>
      <span class="sr-only" id="unit-${entry.entryId}">Quantidade em unidades de cobrança de ${quantityText(entry)}</span>
      <div class="item-total">Subtotal <strong>${money.format(entry.retailPrice * entry.quantity)}</strong></div>
    </div>`).join('') : `<div class="empty-state"><div class="empty-graphic" aria-hidden="true"><span>+</span><i></i><b>✳</b></div><strong>Seu espaço está pronto</strong><p>Arraste um medidor para cá ou use o botão + para começar a montar sua estimativa.</p></div>`;
    $('#clear').hidden = !state.entries.length;
  }

  function renderStatus() {
    const status = $('#api-status');
    status.className = `api-status ${state.error ? 'is-error' : state.loading ? 'is-loading' : ''}`;
    status.innerHTML = `<span></span>${state.error ? 'Conexão indisponível' : state.loading ? 'Consultando API' : 'Preços da API Azure'}`;
    $('#updated').textContent = state.fetchedAt ? `Consultado em ${new Date(state.fetchedAt).toLocaleString('pt-BR')}` : 'Aguardando consulta';
    $('#tier-note').textContent = state.loading || state.error ? '' : `${state.excluded.toLocaleString('pt-BR')} medidores com preços por faixa omitidos.`;
  }

  function render() { renderCategories(); renderCatalog(); renderEstimate(); renderStatus(); }
  async function loadPrices() {
    const request = ++state.request;
    state.loading = true; state.error = ''; state.prices = []; state.fetchedAt = null;
    render();
    try {
      const response = await fetch(`./api/prices?region=${encodeURIComponent($('#region').value)}`);
      if (!response.ok && location.hostname.endsWith('.github.io')) {
        throw new Error('O GitHub Pages não executa o servidor de preços. É necessário configurar uma API intermediária para consultar os valores.');
      }
      if (!response.ok) {
        const contentType = response.headers.get('content-type') || '';
        const data = contentType.includes('application/json') ? await response.json() : null;
        throw new Error(data?.error || `Erro HTTP ${response.status}`);
      }
      const data = await response.json();
      if (request !== state.request) return;
      const result = preparePrices(data.items);
      state.prices = result.prices; state.excluded = result.excluded; state.fetchedAt = data.fetchedAt;
    } catch (error) {
      if (request !== state.request) return;
      state.error = error.message || 'Verifique sua conexão e tente novamente.';
    } finally {
      if (request === state.request) { state.loading = false; render(); }
    }
  }
  function addPrice(id) {
    const price = state.prices.find(item => item.id === id);
    if (!price) return;
    state.entries.push({ ...price, quantity: 1, entryId: crypto.randomUUID() });
    renderEstimate();
  }
  $('#region').addEventListener('change', loadPrices);
  $('#search').addEventListener('input', event => { state.search = event.target.value; renderCatalog(); });
  $('#categories').addEventListener('click', event => {
    const button = event.target.closest('[data-category]');
    if (!button) return;
    state.selectedCategory = button.dataset.category; renderCategories(); renderCatalog();
  });
  $('#catalog').addEventListener('click', event => {
    const add = event.target.closest('[data-add]');
    if (add) addPrice(add.dataset.add);
    if (event.target.closest('#retry')) loadPrices();
  });
  $('#catalog').addEventListener('dragstart', event => {
    const card = event.target.closest('[data-id]');
    if (card) { event.dataTransfer.setData('text/plain', card.dataset.id); event.dataTransfer.effectAllowed = 'copy'; }
  });
  const dropZone = $('#estimate');
  dropZone.addEventListener('dragover', event => { event.preventDefault(); event.dataTransfer.dropEffect = 'copy'; dropZone.classList.add('drag-over'); });
  dropZone.addEventListener('dragleave', event => { if (!dropZone.contains(event.relatedTarget)) dropZone.classList.remove('drag-over'); });
  dropZone.addEventListener('drop', event => { event.preventDefault(); dropZone.classList.remove('drag-over'); addPrice(event.dataTransfer.getData('text/plain')); });
  $('#estimate-list').addEventListener('click', event => {
    const button = event.target.closest('[data-remove]');
    if (!button) return;
    state.entries = state.entries.filter(item => item.entryId !== button.dataset.remove); renderEstimate();
  });
  $('#estimate-list').addEventListener('input', event => {
    if (!event.target.matches('[data-quantity]')) return;
    const entry = state.entries.find(item => item.entryId === event.target.dataset.quantity);
    const number = event.target.valueAsNumber;
    if (!entry || !Number.isFinite(number) || number < 0) {
      event.target.setCustomValidity('Informe um número maior ou igual a zero.');
      $('#total').textContent = '—';
      event.target.closest('.estimate-item').querySelector('.item-total strong').textContent = '—';
      return;
    }
    event.target.setCustomValidity('');
    entry.quantity = number;
    event.target.closest('.estimate-item').querySelector('.item-total strong').textContent = money.format(entry.retailPrice * number);
    const invalid = [...$('#estimate-list').querySelectorAll('[data-quantity]')].some(input => !input.validity.valid);
    $('#total').textContent = invalid ? '—' : money.format(calculateTotal(state.entries));
  });
  $('#clear').addEventListener('click', () => { state.entries = []; renderEstimate(); });
  loadPrices();
}
