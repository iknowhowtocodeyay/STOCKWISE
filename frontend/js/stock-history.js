import { StockService } from './services.js';
import {
  escapeHtml,
  formatDateTime,
  formatNumber,
  getInitials,
  initLucide,
  initShell,
  renderTableLoading,
  showToast,
} from './ui.js';

const elements = {
  count: document.getElementById('movement-count'),
  tbody: document.getElementById('movements-body'),
};

async function loadMovements() {
  elements.count.textContent = 'Loading…';
  renderTableLoading(elements.tbody, 5, 'Loading stock movements…');

  try {
    const movements = await StockService.getAll();
    renderMovements(movements);
  } catch (error) {
    console.error('[StockWise] Stock history load failed.', error);
    showToast(error.message || 'Could not load stock history.', { type: 'error' });
    elements.count.textContent = 'Unavailable';
    renderLoadError();
  }
}

function renderMovements(movements) {
  const sorted = [...movements].sort((a, b) => new Date(b.date) - new Date(a.date));

  elements.count.textContent = `${formatNumber(sorted.length)} ${
    sorted.length === 1 ? 'movement' : 'movements'
  }`;

  if (sorted.length === 0) {
    elements.tbody.innerHTML = `
      <tr>
        <td colspan="5">
          <div class="empty-state">
            <span class="empty-state__icon" aria-hidden="true"><i data-lucide="history"></i></span>
            <h3>No stock movements yet</h3>
            <p>Stock in and stock out activity will be recorded here.</p>
          </div>
        </td>
      </tr>
    `;
    initLucide();
    return;
  }

  elements.tbody.innerHTML = sorted
    .map((movement) => {
      const isIn = movement.type === 'in';
      const productName = movement.productName || `Product #${movement.productId}`;
      const user = movement.user || 'System';

      return `
        <tr>
          <td>
            <div class="product-cell">
              <span class="avatar-initial" aria-hidden="true">${escapeHtml(getInitials(productName))}</span>
              <span class="product-cell__name">${escapeHtml(productName)}</span>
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
              <span class="avatar-initial avatar-initial--sm" aria-hidden="true">${escapeHtml(getInitials(user))}</span>
              ${escapeHtml(user)}
            </div>
          </td>
        </tr>
      `;
    })
    .join('');

  initLucide();
}

function renderLoadError() {
  elements.tbody.innerHTML = `
    <tr>
      <td colspan="5">
        <div class="empty-state">
          <span class="empty-state__icon" aria-hidden="true"><i data-lucide="alert-circle"></i></span>
          <h3>Could not load stock history</h3>
          <p>Check the API connection and try again.</p>
          <button type="button" class="button button--secondary button--sm" data-action="retry">
            Try again
          </button>
        </div>
      </td>
    </tr>
  `;
  initLucide();
}

elements.tbody.addEventListener('click', (event) => {
  const trigger = event.target.closest('[data-action="retry"]');
  if (trigger) loadMovements();
});

initShell();
loadMovements();
