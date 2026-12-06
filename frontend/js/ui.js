import { IS_MOCK_MODE } from './config.js';

/**
 * Shared UI helpers: navigation shell, modals, toasts, formatting and small
 * accessibility utilities. Page modules own rendering; these helpers stay generic.
 */

const currencyFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
});

const compactCurrencyFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
});

const numberFormatter = new Intl.NumberFormat('en-US');

const dateFormatter = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});

const timeFormatter = new Intl.DateTimeFormat('en-US', {
  hour: 'numeric',
  minute: '2-digit',
});

export function formatCurrency(value) {
  return currencyFormatter.format(Number(value) || 0);
}

export function formatCurrencyCompact(value) {
  return compactCurrencyFormatter.format(Number(value) || 0);
}

export function formatNumber(value) {
  return numberFormatter.format(Number(value) || 0);
}

export function formatDateTime(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return `${dateFormatter.format(date)} · ${timeFormatter.format(date)}`;
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function getInitials(name) {
  const words = String(name ?? '')
    .replace(/[^a-zA-Z0-9 ]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (words.length === 0) return '?';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

/**
 * Product stock status shared by dashboard and product pages.
 */
export function getStockStatus(quantity, minStock) {
  const qty = Number(quantity) || 0;
  const threshold = Number(minStock) || 0;

  if (qty <= 0) {
    return { key: 'out', label: 'Out of stock', className: 'badge--danger' };
  }
  if (qty <= threshold) {
    return { key: 'low', label: 'Low stock', className: 'badge--warning' };
  }
  return { key: 'in', label: 'In stock', className: 'badge--success' };
}

export function initLucide() {
  if (window.lucide && typeof window.lucide.createIcons === 'function') {
    // All icons are decorative: their label comes from the surrounding text or aria-label.
    window.lucide.createIcons({
      attrs: { 'stroke-width': 1.8, 'aria-hidden': 'true', focusable: 'false' },
    });
  }
}

/* -------------------------------------------------------------------------- */
/* Navigation shell                                                           */
/* -------------------------------------------------------------------------- */

let shellInitialized = false;

export function initShell() {
  updateModeIndicators();
  setActiveNavLink();
  initSidebar();
  initModalDismissal();
  initLucide();

  if (!shellInitialized) {
    shellInitialized = true;
    document.addEventListener('keydown', handleModalKeyboard);
  }
}

function updateModeIndicators() {
  const label = document.querySelector('[data-mode-label]');
  const pill = document.querySelector('[data-mode-pill]');

  if (label) label.textContent = IS_MOCK_MODE ? 'Demo mode' : 'Live API';
  if (pill) pill.classList.toggle('mode-pill--live', !IS_MOCK_MODE);

  document.querySelectorAll('[data-demo-only]').forEach((element) => {
    element.hidden = !IS_MOCK_MODE;
  });
}

function setActiveNavLink() {
  const currentPage = window.location.pathname.split('/').pop() || 'index.html';

  document.querySelectorAll('.nav-link').forEach((link) => {
    const href = link.getAttribute('href');
    const isActive = href === currentPage;
    link.classList.toggle('is-active', isActive);

    if (isActive) {
      link.setAttribute('aria-current', 'page');
    } else {
      link.removeAttribute('aria-current');
    }
  });
}

function initSidebar() {
  const sidebar = document.getElementById('sidebar');
  if (!sidebar) return;

  const overlay = document.querySelector('[data-sidebar-overlay]');
  const openButton = document.querySelector('[data-sidebar-open]');
  const closeButton = sidebar.querySelector('[data-sidebar-close]');
  const mobileQuery = window.matchMedia('(max-width: 1024px)');
  let previousFocus = null;

  const isOpen = () => sidebar.classList.contains('is-open');

  function openSidebar() {
    if (!mobileQuery.matches) return;
    previousFocus = document.activeElement;
    sidebar.classList.add('is-open');
    if (overlay) overlay.hidden = false;
    document.body.classList.add('nav-open');
    openButton?.setAttribute('aria-expanded', 'true');
    closeButton?.focus();
  }

  function closeSidebar({ restoreFocus = true } = {}) {
    if (!isOpen()) return;
    sidebar.classList.remove('is-open');
    if (overlay) overlay.hidden = true;
    document.body.classList.remove('nav-open');
    openButton?.setAttribute('aria-expanded', 'false');

    if (restoreFocus && previousFocus instanceof HTMLElement) {
      previousFocus.focus();
    }
    previousFocus = null;
  }

  openButton?.addEventListener('click', openSidebar);
  closeButton?.addEventListener('click', () => closeSidebar());
  overlay?.addEventListener('click', () => closeSidebar());

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && isOpen() && !document.querySelector('.modal:not([hidden])')) {
      closeSidebar();
    }
  });

  mobileQuery.addEventListener('change', (event) => {
    if (!event.matches) closeSidebar({ restoreFocus: false });
  });
}

/* -------------------------------------------------------------------------- */
/* Modals                                                                     */
/* -------------------------------------------------------------------------- */

let openModalElement = null;
let focusBeforeModal = null;

function getFocusableElements(container) {
  return Array.from(
    container.querySelectorAll(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    ),
  ).filter((element) => element.getClientRects().length > 0);
}

export function openModal(modalOrId) {
  const modal =
    typeof modalOrId === 'string' ? document.getElementById(modalOrId) : modalOrId;
  if (!modal || !modal.classList.contains('modal')) return;

  focusBeforeModal = document.activeElement;
  openModalElement = modal;
  modal.hidden = false;
  document.body.classList.add('modal-open');

  window.requestAnimationFrame(() => {
    const preferred = modal.querySelector('[data-autofocus]');
    const focusable = getFocusableElements(modal);
    (preferred || focusable[0] || modal.querySelector('.modal__dialog'))?.focus();
  });
}

export function closeModal(modalOrId) {
  const modal =
    typeof modalOrId === 'string' ? document.getElementById(modalOrId) : modalOrId;
  if (!modal || modal.hidden) return;

  modal.hidden = true;
  document.body.classList.remove('modal-open');
  openModalElement = null;

  if (focusBeforeModal instanceof HTMLElement) {
    focusBeforeModal.focus();
  }
  focusBeforeModal = null;

  modal.dispatchEvent(new CustomEvent('modal:close'));
}

function initModalDismissal() {
  document.addEventListener('click', (event) => {
    const closer = event.target.closest('[data-modal-close]');
    if (!closer) return;

    const modal = closer.closest('.modal');
    if (modal) closeModal(modal);
  });
}

function handleModalKeyboard(event) {
  if (!openModalElement || openModalElement.hidden) return;

  if (event.key === 'Escape') {
    event.preventDefault();
    closeModal(openModalElement);
    return;
  }

  if (event.key !== 'Tab') return;

  const focusable = getFocusableElements(openModalElement);
  if (focusable.length === 0) {
    event.preventDefault();
    return;
  }

  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  const active = document.activeElement;

  if (event.shiftKey && (active === first || !openModalElement.contains(active))) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && (active === last || !openModalElement.contains(active))) {
    event.preventDefault();
    first.focus();
  }
}

/**
 * Accessible replacement for window.confirm(). Resolves true when confirmed.
 */
export function confirmDialog({
  title = 'Are you sure?',
  message = '',
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  danger = true,
} = {}) {
  return new Promise((resolve) => {
    const modal = document.createElement('div');
    modal.className = 'modal';
    modal.innerHTML = `
      <div class="modal__backdrop" data-modal-close></div>
      <div class="modal__dialog modal__dialog--sm" role="dialog" aria-modal="true"
           aria-labelledby="confirm-dialog-title" aria-describedby="confirm-dialog-message">
        <header class="modal__header modal__header--compact">
          <div class="confirm-heading">
            <span class="confirm-heading__icon ${danger ? 'confirm-heading__icon--danger' : ''}">
              <i data-lucide="${danger ? 'alert-triangle' : 'help-circle'}"></i>
            </span>
            <div>
              <p class="modal__eyebrow">Please confirm</p>
              <h2 id="confirm-dialog-title"></h2>
            </div>
          </div>
        </header>
        <div class="modal__body">
          <p class="confirm-message" id="confirm-dialog-message"></p>
        </div>
        <footer class="modal__footer">
          <button type="button" class="button button--ghost" data-confirm-cancel data-autofocus>
            ${escapeHtml(cancelLabel)}
          </button>
          <button type="button" class="button ${danger ? 'button--danger' : 'button--primary'}" data-confirm-ok>
            ${escapeHtml(confirmLabel)}
          </button>
        </footer>
      </div>
    `;

    modal.querySelector('#confirm-dialog-title').textContent = title;
    modal.querySelector('#confirm-dialog-message').textContent = message;

    let settled = false;

    function finish(result) {
      if (settled) return;
      settled = true;
      closeModal(modal);
      modal.remove();
      resolve(result);
    }

    modal.querySelector('[data-confirm-cancel]').addEventListener('click', () => finish(false));
    modal.querySelector('[data-confirm-ok]').addEventListener('click', () => finish(true));

    modal.addEventListener('modal:close', () => {
      if (settled) return;
      settled = true;
      modal.remove();
      resolve(false);
    });

    document.body.append(modal);
    initLucide();
    openModal(modal);
  });
}

/* -------------------------------------------------------------------------- */
/* Toasts                                                                     */
/* -------------------------------------------------------------------------- */

const toastIcons = {
  success: 'check-circle-2',
  error: 'alert-circle',
  warning: 'alert-triangle',
  info: 'info',
};

export function showToast(message, { type = 'info', duration = 4500 } = {}) {
  const region = document.getElementById('toast-region');
  if (!region) return;

  const toast = document.createElement('div');
  toast.className = `toast toast--${type}`;
  toast.setAttribute('role', type === 'error' ? 'alert' : 'status');
  toast.innerHTML = `
    <span class="toast__icon" aria-hidden="true"><i data-lucide="${toastIcons[type] || toastIcons.info}"></i></span>
    <p class="toast__message"></p>
    <button type="button" class="toast__close" aria-label="Dismiss notification">
      <i data-lucide="x"></i>
    </button>
  `;

  toast.querySelector('.toast__message').textContent = message;
  region.append(toast);

  let timer = window.setTimeout(removeToast, duration);

  function removeToast() {
    window.clearTimeout(timer);
    if (!toast.isConnected) return;
    toast.classList.add('is-leaving');
    window.setTimeout(() => toast.remove(), 160);
  }

  toast.querySelector('.toast__close').addEventListener('click', removeToast);
  toast.addEventListener('mouseenter', () => window.clearTimeout(timer));
  toast.addEventListener('mouseleave', () => {
    timer = window.setTimeout(removeToast, 1600);
  });

  initLucide();
}

/* -------------------------------------------------------------------------- */
/* Small utilities                                                            */
/* -------------------------------------------------------------------------- */

export function setButtonLoading(button, loading, loadingText = 'Saving…') {
  if (!button) return;

  if (loading) {
    if (!button.dataset.idleHtml) button.dataset.idleHtml = button.innerHTML;
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
    button.innerHTML = `<span class="spinner" aria-hidden="true"></span><span>${escapeHtml(loadingText)}</span>`;
    return;
  }

  button.disabled = false;
  button.removeAttribute('aria-busy');
  if (button.dataset.idleHtml) {
    button.innerHTML = button.dataset.idleHtml;
    delete button.dataset.idleHtml;
    initLucide();
  }
}

export function renderTableLoading(tbody, columnCount, label = 'Loading data…') {
  if (!tbody) return;
  tbody.innerHTML = `
    <tr class="loading-row">
      <td colspan="${columnCount}">
        <span class="spinner spinner--dark" aria-hidden="true"></span>
        <span>${escapeHtml(label)}</span>
      </td>
    </tr>
  `;
}

export function debounce(fn, wait = 180) {
  let timer;
  return (...args) => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => fn(...args), wait);
  };
}
