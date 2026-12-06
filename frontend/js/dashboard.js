import { CategoryService, DashboardService, ProductService, StockService } from './services.js';
import {
  escapeHtml,
  formatCurrency,
  formatCurrencyCompact,
  formatDateTime,
  formatNumber,
  getInitials,
  getStockStatus,
  initLucide,
  initShell,
  renderTableLoading,
  showToast,
} from './ui.js';

const elements = {
  totalProducts: document.getElementById('stat-total-products'),
  totalCategories: document.getElementById('stat-total-categories'),
  totalValue: document.getElementById('stat-total-value'),
  totalUnits: document.getElementById('stat-total-units'),
  lowStock: document.getElementById('stat-low-stock'),
  outOfStock: document.getElementById('stat-out-of-stock'),
  chart: document.getElementById('inventory-chart'),
  chartTotal: document.getElementById('chart-total'),
  lowStockList: document.getElementById('low-stock-list'),
  movementsBody: document.getElementById('recent-movements-body'),
};

function setLoadingState() {
  if (elements.chart) {
    elements.chart.innerHTML = `
      <div class="chart-loading">
        <span class="spinner spinner--dark" aria-hidden="true"></span>
        <span>Loading inventory overview…</span>
      </div>
    `;
  }

  if (elements.lowStockList) {
    elements.lowStockList.innerHTML = `
      <li class="low-stock-loading">
        <span class="spinner spinner--dark" aria-hidden="true"></span>
        <span>Loading low stock products…</span>
      </li>
    `;
  }

  renderTableLoading(elements.movementsBody, 5, 'Loading recent movements…');
}

function applyStats(stats, products) {
  const totalUnits = products.reduce((total, product) => total + Number(product.quantity || 0), 0);

  elements.totalProducts.textContent = formatNumber(stats.totalProducts);
  elements.totalCategories.textContent = formatNumber(stats.totalCategories);
  elements.totalValue.textContent = formatCurrency(stats.totalStockValue);
  elements.totalUnits.textContent = formatNumber(totalUnits);
  elements.lowStock.textContent = formatNumber(stats.lowStockCount);
  elements.outOfStock.textContent = formatNumber(stats.outOfStockCount);
  elements.chartTotal.textContent = formatCurrency(stats.totalStockValue);
}

function niceMaximum(value) {
  if (!Number.isFinite(value) || value <= 0) return 100;
  const magnitude = 10 ** Math.floor(Math.log10(value));
  const normalized = value / magnitude;

  if (normalized <= 1) return magnitude;
  if (normalized <= 2) return 2 * magnitude;
  if (normalized <= 5) return 5 * magnitude;
  return 10 * magnitude;
}

function renderChart(products, categories) {
  const categoryMap = new Map(categories.map((category) => [String(category.id), category.name]));
  const totals = categories.map((category) => ({
    name: category.name,
    value: products
      .filter((product) => String(product.categoryId) === String(category.id))
      .reduce(
        (total, product) => total + Number(product.price || 0) * Number(product.quantity || 0),
        0,
      ),
  }));

  const uncategorised = products.filter(
    (product) => !categoryMap.has(String(product.categoryId)),
  );
  if (uncategorised.length > 0) {
    totals.push({
      name: 'Uncategorised',
      value: uncategorised.reduce(
        (total, product) => total + Number(product.price || 0) * Number(product.quantity || 0),
        0,
      ),
    });
  }

  const largestValue = Math.max(...totals.map((item) => item.value), 0);
  const axisMax = niceMaximum(largestValue);
  const axisLabels = [axisMax, axisMax * 0.75, axisMax * 0.5, axisMax * 0.25, 0];
  const summary = totals
    .map((item) => `${item.name}: ${formatCurrency(item.value)}`)
    .join(', ');

  const bars = totals
    .map((item) => {
      const height = axisMax > 0 ? Math.max((item.value / axisMax) * 100, item.value > 0 ? 1.5 : 0) : 0;
      return `
        <div class="chart__group" title="${escapeHtml(item.name)}: ${formatCurrency(item.value)}">
          <div class="chart__bar-area">
            <div class="chart__bar" style="height: ${height.toFixed(2)}%">
              <span class="chart__value">${formatCurrencyCompact(item.value)}</span>
            </div>
          </div>
          <span class="chart__label">${escapeHtml(item.name)}</span>
        </div>
      `;
    })
    .join('');

  elements.chart.innerHTML = `
    <div class="chart__axis" aria-hidden="true">
      ${axisLabels.map((label) => `<span>${formatCurrencyCompact(label)}</span>`).join('')}
    </div>
    <div class="chart__plot">
      <div class="chart__grid" aria-hidden="true">
        <span></span><span></span><span></span><span></span><span></span>
      </div>
      <div class="chart__bars">${bars}</div>
    </div>
  `;

  elements.chart.setAttribute(
    'aria-label',
    `Inventory value by category. ${summary}.`,
  );
}

function renderLowStock(products) {
  const attention = products
    .filter((product) => Number(product.quantity) <= Number(product.minStock))
    .sort((a, b) => {
      const aOut = Number(a.quantity) <= 0 ? 0 : 1;
      const bOut = Number(b.quantity) <= 0 ? 0 : 1;
      if (aOut !== bOut) return aOut - bOut;
      return Number(a.quantity) - Number(b.quantity) || a.name.localeCompare(b.name);
    })
    .slice(0, 5);

  if (attention.length === 0) {
    elements.lowStockList.innerHTML = `
      <li class="low-stock-empty">
        <span class="low-stock-empty__icon" aria-hidden="true"><i data-lucide="check-circle-2"></i></span>
        <h3>Everything is well stocked</h3>
        <p>No products are currently at or below their minimum threshold.</p>
      </li>
    `;
    initLucide();
    return;
  }

  elements.lowStockList.innerHTML = attention
    .map((product) => {
      const status = getStockStatus(product.quantity, product.minStock);
      const isOut = status.key === 'out';

      return `
        <li class="low-stock-item ${isOut ? 'low-stock-item--out' : ''}">
          <span class="avatar-initial" aria-hidden="true">${escapeHtml(getInitials(product.name))}</span>
          <div class="low-stock-item__info">
            <span class="low-stock-item__name" title="${escapeHtml(product.name)}">${escapeHtml(product.name)}</span>
            <span class="low-stock-item__meta">${escapeHtml(product.sku)} · Min ${formatNumber(product.minStock)}</span>
          </div>
          <span class="low-stock-item__stock">
            ${isOut ? 'Out' : `${formatNumber(product.quantity)} left`}
            <span>${isOut ? 'reorder now' : `min ${formatNumber(product.minStock)}`}</span>
          </span>
        </li>
      `;
    })
    .join('');
}

function renderMovements(movements) {
  const recent = [...movements]
    .sort((a, b) => new Date(b.date) - new Date(a.date))
    .slice(0, 6);

  if (recent.length === 0) {
    elements.movementsBody.innerHTML = `
      <tr>
        <td colspan="5">
          <div class="empty-state">
            <span class="empty-state__icon" aria-hidden="true"><i data-lucide="history"></i></span>
            <h3>No stock movements yet</h3>
            <p>Stock in and stock out activity will appear here.</p>
          </div>
        </td>
      </tr>
    `;
    initLucide();
    return;
  }

  elements.movementsBody.innerHTML = recent
    .map((movement) => {
      const isIn = movement.type === 'in';

      return `
        <tr>
          <td>
            <div class="product-cell">
              <span class="avatar-initial" aria-hidden="true">${escapeHtml(getInitials(movement.productName))}</span>
              <span class="product-cell__name">${escapeHtml(movement.productName)}</span>
            </div>
          </td>
          <td>
            <span class="badge ${isIn ? 'badge--success' : 'badge--danger'}">
              ${isIn ? 'Stock in' : 'Stock out'}
            </span>
          </td>
          <td class="numeric">
            <span class="movement-quantity ${isIn ? 'movement-quantity--in' : 'movement-quantity--out'}">
              ${isIn ? '+' : '−'}${formatNumber(movement.quantity)}
            </span>
          </td>
          <td class="nowrap">${escapeHtml(formatDateTime(movement.date))}</td>
          <td>
            <div class="user-cell">
              <span class="avatar-initial avatar-initial--sm" aria-hidden="true">${escapeHtml(getInitials(movement.user))}</span>
              ${escapeHtml(movement.user)}
            </div>
          </td>
        </tr>
      `;
    })
    .join('');
}

function renderLoadError(error) {
  console.error('[StockWise] Dashboard load failed.', error);
  showToast(error.message || 'Could not load dashboard data.', { type: 'error' });

  if (elements.chart) {
    elements.chart.innerHTML = `
      <div class="empty-state">
        <span class="empty-state__icon" aria-hidden="true"><i data-lucide="bar-chart-3"></i></span>
        <h3>Chart unavailable</h3>
        <p>Check the API connection and refresh the page.</p>
      </div>
    `;
  }

  if (elements.lowStockList) {
    elements.lowStockList.innerHTML = `
      <li class="low-stock-loading">Low stock products could not be loaded.</li>
    `;
  }

  elements.movementsBody.innerHTML = `
    <tr>
      <td colspan="5">
        <div class="empty-state">
          <span class="empty-state__icon" aria-hidden="true"><i data-lucide="alert-circle"></i></span>
          <h3>Could not load stock movements</h3>
          <p>Check the API connection and refresh the page.</p>
        </div>
      </td>
    </tr>
  `;

  initLucide();
}

async function loadDashboard() {
  setLoadingState();

  try {
    const [stats, products, categories, movements] = await Promise.all([
      DashboardService.getStats(),
      ProductService.getAll(),
      CategoryService.getAll(),
      StockService.getAll(),
    ]);

    applyStats(stats, products);
    renderChart(products, categories);
    renderLowStock(products);
    renderMovements(movements);
    initLucide();
  } catch (error) {
    renderLoadError(error);
  }
}

initShell();
loadDashboard();
