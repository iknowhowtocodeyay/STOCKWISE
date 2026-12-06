import { IS_MOCK_MODE } from './config.js';
import { CategoryService, ProductService } from './services.js';
import {
  closeModal,
  confirmDialog,
  debounce,
  escapeHtml,
  formatCurrency,
  formatNumber,
  getInitials,
  getStockStatus,
  initLucide,
  initShell,
  openModal,
  renderTableLoading,
  setButtonLoading,
  showToast,
} from './ui.js';

const elements = {
  addButton: document.getElementById('add-product-button'),
  searchInput: document.getElementById('product-search'),
  categoryFilter: document.getElementById('category-filter'),
  count: document.getElementById('product-count'),
  tbody: document.getElementById('products-body'),
  modal: document.getElementById('product-modal'),
  modalTitle: document.getElementById('product-modal-title'),
  form: document.getElementById('product-form'),
  categorySelect: document.getElementById('product-category'),
  submitButton: document.getElementById('product-submit'),
};

const state = {
  products: [],
  categories: [],
  searchTerm: '',
  categoryId: '',
  editingId: null,
  saving: false,
  urlFiltersApplied: false,
};

/* -------------------------------------------------------------------------- */
/* Data loading and rendering                                                */
/* -------------------------------------------------------------------------- */

async function loadData({ silent = false } = {}) {
  if (!silent) {
    elements.addButton.disabled = true;
    elements.count.textContent = 'Loading…';
    renderTableLoading(elements.tbody, 7, 'Loading products…');
  }

  try {
    const [products, categories] = await Promise.all([
      ProductService.getAll(),
      CategoryService.getAll(),
    ]);

    state.products = products;
    state.categories = categories;

    if (!state.urlFiltersApplied) {
      applyUrlFilters();
      state.urlFiltersApplied = true;
    }

    renderCategoryFilter();
    renderProducts();
    elements.addButton.disabled = false;
    return true;
  } catch (error) {
    console.error('[StockWise] Products load failed.', error);
    showToast(error.message || 'Could not load products.', { type: 'error' });
    elements.count.textContent = 'Unavailable';
    elements.addButton.disabled = false;
    renderLoadError();
    return false;
  }
}

function applyUrlFilters() {
  const params = new URLSearchParams(window.location.search);
  const categoryParam = params.get('category');
  const searchParam = params.get('q');

  if (categoryParam && state.categories.some((category) => String(category.id) === categoryParam)) {
    state.categoryId = categoryParam;
  }

  if (searchParam) {
    state.searchTerm = searchParam;
    elements.searchInput.value = searchParam;
  }
}

function renderCategoryFilter() {
  const options = [
    '<option value="">All categories</option>',
    ...state.categories.map(
      (category) =>
        `<option value="${escapeHtml(category.id)}">${escapeHtml(category.name)}</option>`,
    ),
  ];

  elements.categoryFilter.innerHTML = options.join('');
  elements.categoryFilter.value = state.categoryId;
}

function renderCategoryOptions(selectedId = '') {
  const options = [
    '<option value="">Select a category</option>',
    ...state.categories.map(
      (category) =>
        `<option value="${escapeHtml(category.id)}">${escapeHtml(category.name)}</option>`,
    ),
  ];

  if (state.categories.length === 0) {
    options.push('<option value="" disabled>No categories available</option>');
  }

  elements.categorySelect.innerHTML = options.join('');
  elements.categorySelect.value = selectedId ? String(selectedId) : '';
}

function getCategoryName(categoryId) {
  const category = state.categories.find((item) => String(item.id) === String(categoryId));
  return category ? category.name : 'Uncategorised';
}

function renderProducts() {
  const term = state.searchTerm.trim().toLowerCase();

  const filtered = state.products
    .filter((product) => {
      const matchesSearch =
        !term ||
        product.name.toLowerCase().includes(term) ||
        product.sku.toLowerCase().includes(term);
      const matchesCategory =
        !state.categoryId || String(product.categoryId) === String(state.categoryId);
      return matchesSearch && matchesCategory;
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  updateCount(filtered.length);

  if (filtered.length === 0) {
    renderEmptyState();
    initLucide();
    return;
  }

  elements.tbody.innerHTML = filtered
    .map((product) => {
      const status = getStockStatus(product.quantity, product.minStock);
      const isOut = status.key === 'out';

      return `
        <tr>
          <td>
            <div class="product-cell">
              <span class="avatar-initial" aria-hidden="true">${escapeHtml(getInitials(product.name))}</span>
              <span class="product-cell__name">${escapeHtml(product.name)}</span>
            </div>
          </td>
          <td><span class="sku">${escapeHtml(product.sku)}</span></td>
          <td>${escapeHtml(getCategoryName(product.categoryId))}</td>
          <td class="numeric">${formatCurrency(product.price)}</td>
          <td class="numeric">
            <span class="quantity ${isOut ? 'quantity--out' : ''}">${formatNumber(product.quantity)}</span>
          </td>
          <td><span class="badge ${status.className}">${status.label}</span></td>
          <td class="table-actions">
            <div class="table-actions__inner">
              <button type="button" class="icon-button icon-button--sm" data-action="edit"
                      data-id="${escapeHtml(product.id)}"
                      aria-label="Edit ${escapeHtml(product.name)}" title="Edit product">
                <i data-lucide="pencil"></i>
              </button>
              <button type="button" class="icon-button icon-button--sm icon-button--danger" data-action="delete"
                      data-id="${escapeHtml(product.id)}"
                      aria-label="Delete ${escapeHtml(product.name)}" title="Delete product">
                <i data-lucide="trash-2"></i>
              </button>
            </div>
          </td>
        </tr>
      `;
    })
    .join('');

  initLucide();
}

function updateCount(visibleCount) {
  if (state.products.length === 0) {
    elements.count.textContent = '0 products';
    return;
  }

  if (visibleCount === state.products.length) {
    elements.count.textContent = `${formatNumber(state.products.length)} ${
      state.products.length === 1 ? 'product' : 'products'
    }`;
    return;
  }

  elements.count.textContent = `${formatNumber(visibleCount)} of ${formatNumber(
    state.products.length,
  )} products`;
}

function renderEmptyState() {
  const hasFilters = Boolean(state.searchTerm.trim() || state.categoryId);
  const title = hasFilters ? 'No products match your filters' : 'No products yet';
  const message = hasFilters
    ? 'Try a different search term or category, or clear the filters.'
    : 'Add your first product to start tracking stock levels and value.';
  const action = hasFilters
    ? '<button type="button" class="button button--secondary button--sm" data-action="clear-filters">Clear filters</button>'
    : '<button type="button" class="button button--primary button--sm" data-action="add-product"><i data-lucide="plus"></i>Add product</button>';

  elements.tbody.innerHTML = `
    <tr>
      <td colspan="7">
        <div class="empty-state">
          <span class="empty-state__icon" aria-hidden="true">
            <i data-lucide="${hasFilters ? 'search-x' : 'package-open'}"></i>
          </span>
          <h3>${title}</h3>
          <p>${message}</p>
          ${action}
        </div>
      </td>
    </tr>
  `;
}

function renderLoadError() {
  elements.tbody.innerHTML = `
    <tr>
      <td colspan="7">
        <div class="empty-state">
          <span class="empty-state__icon" aria-hidden="true"><i data-lucide="alert-circle"></i></span>
          <h3>Could not load products</h3>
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

/* -------------------------------------------------------------------------- */
/* Product modal and form                                                    */
/* -------------------------------------------------------------------------- */

function openProductModal(product = null) {
  if (state.categories.length === 0) {
    showToast('Create a category before adding products.', { type: 'warning' });
    return;
  }

  state.editingId = product ? product.id : null;
  elements.form.reset();
  clearAllFieldErrors();

  renderCategoryOptions(product ? product.categoryId : '');

  elements.modalTitle.textContent = product ? 'Edit product' : 'Add product';
  elements.submitButton.textContent = product ? 'Save changes' : 'Add product';

  if (product) {
    elements.form.elements.name.value = product.name;
    elements.form.elements.sku.value = product.sku;
    elements.form.elements.categoryId.value = String(product.categoryId);
    elements.form.elements.price.value = product.price;
    elements.form.elements.quantity.value = product.quantity;
    elements.form.elements.minStock.value = product.minStock;
    elements.form.elements.description.value = product.description || '';
  } else {
    elements.form.elements.quantity.value = 0;
    elements.form.elements.minStock.value = 0;
  }

  openModal(elements.modal);
}

function validateForm() {
  const form = elements.form;
  const values = {
    name: form.elements.name.value.trim(),
    sku: form.elements.sku.value.trim().toUpperCase(),
    categoryId: form.elements.categoryId.value,
    price: form.elements.price.value.trim(),
    quantity: form.elements.quantity.value.trim(),
    minStock: form.elements.minStock.value.trim(),
    description: form.elements.description.value.trim(),
  };

  const errors = {};

  if (values.name.length < 2) {
    errors.name = 'Enter a product name with at least 2 characters.';
  }

  if (!values.sku) {
    errors.sku = 'Enter a SKU.';
  } else if (!/^[A-Za-z0-9][A-Za-z0-9_-]{1,29}$/.test(values.sku)) {
    errors.sku = 'Use 2–30 letters, numbers, hyphens or underscores.';
  } else {
    const duplicate = state.products.some(
      (product) =>
        String(product.id) !== String(state.editingId) &&
        String(product.sku).toLowerCase() === values.sku.toLowerCase(),
    );
    if (duplicate) errors.sku = 'A product with this SKU already exists.';
  }

  if (!values.categoryId) {
    errors.categoryId = 'Select a category.';
  }

  const price = Number(values.price);
  if (!values.price || !Number.isFinite(price) || price <= 0) {
    errors.price = 'Enter a price greater than 0.';
  }

  const quantity = Number(values.quantity);
  if (values.quantity === '' || !Number.isInteger(quantity) || quantity < 0) {
    errors.quantity = 'Enter a whole number of 0 or greater.';
  }

  const minStock = Number(values.minStock);
  if (values.minStock === '' || !Number.isInteger(minStock) || minStock < 0) {
    errors.minStock = 'Enter a whole number of 0 or greater.';
  }

  return {
    errors,
    payload: {
      name: values.name,
      sku: values.sku,
      categoryId: Number(values.categoryId),
      price,
      quantity,
      minStock,
      description: values.description,
    },
  };
}

function setFieldError(fieldName, message) {
  const input = elements.form.elements.namedItem(fieldName);
  const error = elements.form.querySelector(`[data-error-for="${fieldName}"]`);

  if (input) input.setAttribute('aria-invalid', 'true');
  if (error) {
    error.textContent = message;
    error.classList.add('is-visible');
  }
}

function clearFieldError(fieldName) {
  const input = elements.form.elements.namedItem(fieldName);
  const error = elements.form.querySelector(`[data-error-for="${fieldName}"]`);

  if (input) input.removeAttribute('aria-invalid');
  if (error) {
    error.textContent = '';
    error.classList.remove('is-visible');
  }
}

function clearAllFieldErrors() {
  elements.form.querySelectorAll('[aria-invalid]').forEach((field) => {
    field.removeAttribute('aria-invalid');
  });
  elements.form.querySelectorAll('[data-error-for]').forEach((error) => {
    error.textContent = '';
    error.classList.remove('is-visible');
  });
}

async function handleSubmit(event) {
  event.preventDefault();
  if (state.saving) return;

  clearAllFieldErrors();
  const { errors, payload } = validateForm();
  const errorFields = Object.keys(errors);

  if (errorFields.length > 0) {
    errorFields.forEach((field) => setFieldError(field, errors[field]));
    elements.form.elements.namedItem(errorFields[0])?.focus();
    showToast('Please fix the highlighted fields before saving.', { type: 'warning' });
    return;
  }

  const isEditing = Boolean(state.editingId);
  const productId = state.editingId;
  state.saving = true;
  setButtonLoading(elements.submitButton, true, isEditing ? 'Saving…' : 'Creating…');

  try {
    if (isEditing) {
      await ProductService.update(productId, payload);
    } else {
      await ProductService.create(payload);
    }

    closeModal(elements.modal);
    const refreshed = await loadData({ silent: true });

    if (!refreshed) {
      showToast('The product was saved, but the list could not refresh.', { type: 'warning' });
      return;
    }

    if (IS_MOCK_MODE) {
      showToast(
        `"${payload.name}" ${isEditing ? 'updated' : 'saved'} locally. Demo mode — no server request was made.`,
        { type: 'success' },
      );
    } else {
      showToast(`Product ${isEditing ? 'updated' : 'created'} successfully.`, { type: 'success' });
    }
  } catch (error) {
    console.error('[StockWise] Product save failed.', error);
    showToast(error.message || 'Could not save the product.', { type: 'error' });
  } finally {
    state.saving = false;
    setButtonLoading(elements.submitButton, false);
  }
}

async function handleDelete(product) {
  const confirmed = await confirmDialog({
    title: `Delete “${product.name}”?`,
    message: IS_MOCK_MODE
      ? 'This removes the product from the demo data stored in this browser. Stock history entries are kept. This cannot be undone.'
      : 'This permanently removes the product. Stock history entries are kept. This cannot be undone.',
    confirmLabel: 'Delete product',
    danger: true,
  });

  if (!confirmed) return;

  try {
    await ProductService.delete(product.id);
    state.products = state.products.filter(
      (item) => String(item.id) !== String(product.id),
    );
    renderProducts();

    if (IS_MOCK_MODE) {
      showToast(`"${product.name}" deleted locally. Demo mode — no server request was made.`, {
        type: 'success',
      });
    } else {
      showToast('Product deleted successfully.', { type: 'success' });
    }
  } catch (error) {
    console.error('[StockWise] Product delete failed.', error);
    showToast(error.message || 'Could not delete the product.', { type: 'error' });
  }
}

function findProduct(id) {
  return state.products.find((product) => String(product.id) === String(id));
}

/* -------------------------------------------------------------------------- */
/* Events and initialisation                                                 */
/* -------------------------------------------------------------------------- */

function bindEvents() {
  elements.addButton.addEventListener('click', () => openProductModal());

  elements.searchInput.addEventListener(
    'input',
    debounce(() => {
      state.searchTerm = elements.searchInput.value;
      renderProducts();
    }, 130),
  );

  elements.categoryFilter.addEventListener('change', () => {
    state.categoryId = elements.categoryFilter.value;
    renderProducts();
  });

  elements.tbody.addEventListener('click', (event) => {
    const trigger = event.target.closest('[data-action]');
    if (!trigger) return;

    const { action, id } = trigger.dataset;

    if (action === 'edit') {
      const product = findProduct(id);
      if (product) openProductModal(product);
    }

    if (action === 'delete') {
      const product = findProduct(id);
      if (product) handleDelete(product);
    }

    if (action === 'clear-filters') {
      state.searchTerm = '';
      state.categoryId = '';
      elements.searchInput.value = '';
      elements.categoryFilter.value = '';
      renderProducts();
    }

    if (action === 'add-product') {
      openProductModal();
    }

    if (action === 'retry') {
      loadData();
    }
  });

  elements.form.addEventListener('submit', handleSubmit);

  elements.form.addEventListener('input', (event) => {
    if (event.target.name) clearFieldError(event.target.name);
  });

  elements.form.addEventListener('change', (event) => {
    if (event.target.name) clearFieldError(event.target.name);
  });

  elements.form.elements.sku.addEventListener('blur', () => {
    elements.form.elements.sku.value = elements.form.elements.sku.value.trim().toUpperCase();
  });

  elements.modal.addEventListener('modal:close', () => {
    state.editingId = null;
    elements.form.reset();
    clearAllFieldErrors();
  });
}

initShell();
bindEvents();
loadData();
