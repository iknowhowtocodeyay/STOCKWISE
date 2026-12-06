import { IS_MOCK_MODE } from './config.js';
import { CategoryService, ProductService } from './services.js';
import {
  closeModal,
  escapeHtml,
  formatNumber,
  initLucide,
  initShell,
  openModal,
  setButtonLoading,
  showToast,
} from './ui.js';

const elements = {
  addButton: document.getElementById('add-category-button'),
  grid: document.getElementById('categories-grid'),
  modal: document.getElementById('category-modal'),
  form: document.getElementById('category-form'),
  submitButton: document.getElementById('category-submit'),
};

const state = {
  categories: [],
  products: [],
  saving: false,
};

function iconForCategory(name) {
  const value = name.toLowerCase();

  if (/(coffee|tea|drink|beverage|syrup)/.test(value)) return 'coffee';
  if (/(dairy|milk|chilled|alternative)/.test(value)) return 'milk';
  if (/(bakery|bread|pastry|bake)/.test(value)) return 'croissant';
  if (/(packaging|cup|lid|napkin|takeaway|supply|supplies)/.test(value)) return 'package';
  if (/(clean|safety|hygiene|sanitiser|sanitizer)/.test(value)) return 'spray-can';
  return 'tags';
}

/* -------------------------------------------------------------------------- */
/* Data loading and rendering                                                */
/* -------------------------------------------------------------------------- */

async function loadData({ silent = false } = {}) {
  if (!silent) {
    elements.addButton.disabled = true;
    elements.grid.innerHTML = `
      <div class="card category-grid__loading">
        <span class="spinner spinner--dark" aria-hidden="true"></span>
        <span>Loading categories…</span>
      </div>
    `;
  }

  try {
    const [categories, products] = await Promise.all([
      CategoryService.getAll(),
      ProductService.getAll(),
    ]);

    state.categories = categories;
    state.products = products;
    renderCategories();
    elements.addButton.disabled = false;
    return true;
  } catch (error) {
    console.error('[StockWise] Categories load failed.', error);
    showToast(error.message || 'Could not load categories.', { type: 'error' });
    elements.addButton.disabled = false;

    if (!silent) renderLoadError();
    return false;
  }
}

function productCountFor(categoryId) {
  return state.products.filter(
    (product) => String(product.categoryId) === String(categoryId),
  ).length;
}

function renderCategories() {
  if (state.categories.length === 0) {
    elements.grid.innerHTML = `
      <div class="card category-grid__empty">
        <div class="empty-state">
          <span class="empty-state__icon" aria-hidden="true"><i data-lucide="tags"></i></span>
          <h3>No categories yet</h3>
          <p>Create your first category to organise products and keep stock reports clear.</p>
          <button type="button" class="button button--primary button--sm" data-action="add-category">
            <i data-lucide="plus"></i>
            Add category
          </button>
        </div>
      </div>
    `;
    initLucide();
    return;
  }

  elements.grid.innerHTML = state.categories
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((category) => {
      const count = productCountFor(category.id);
      const icon = iconForCategory(category.name);
      const description = category.description || 'No description provided.';

      return `
        <article class="card category-card">
          <div class="category-card__top">
            <span class="category-card__icon" aria-hidden="true"><i data-lucide="${icon}"></i></span>
          </div>
          <h2>${escapeHtml(category.name)}</h2>
          <p class="category-card__description">${escapeHtml(description)}</p>
          <div class="category-card__footer">
            <span class="category-card__count">
              ${formatNumber(count)} ${count === 1 ? 'product' : 'products'}
            </span>
            <a class="category-card__link" href="products.html?category=${encodeURIComponent(category.id)}">
              View products
              <i data-lucide="arrow-right" aria-hidden="true"></i>
            </a>
          </div>
        </article>
      `;
    })
    .join('');

  initLucide();
}

function renderLoadError() {
  elements.grid.innerHTML = `
    <div class="card category-grid__empty">
      <div class="empty-state">
        <span class="empty-state__icon" aria-hidden="true"><i data-lucide="alert-circle"></i></span>
        <h3>Could not load categories</h3>
        <p>Check the API connection and try again.</p>
        <button type="button" class="button button--secondary button--sm" data-action="retry">
          Try again
        </button>
      </div>
    </div>
  `;
  initLucide();
}

/* -------------------------------------------------------------------------- */
/* Category modal and form                                                   */
/* -------------------------------------------------------------------------- */

function openCategoryModal() {
  elements.form.reset();
  clearAllFieldErrors();
  elements.submitButton.textContent = 'Add category';
  openModal(elements.modal);
}

function validateForm() {
  const values = {
    name: elements.form.elements.name.value.trim(),
    description: elements.form.elements.description.value.trim(),
  };

  const errors = {};

  if (values.name.length < 2) {
    errors.name = 'Enter a category name with at least 2 characters.';
  } else {
    const duplicate = state.categories.some(
      (category) => category.name.toLowerCase() === values.name.toLowerCase(),
    );
    if (duplicate) errors.name = 'A category with this name already exists.';
  }

  return { values, errors };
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
  const { values, errors } = validateForm();
  const errorFields = Object.keys(errors);

  if (errorFields.length > 0) {
    errorFields.forEach((field) => setFieldError(field, errors[field]));
    elements.form.elements.namedItem(errorFields[0])?.focus();
    showToast('Please fix the highlighted field before saving.', { type: 'warning' });
    return;
  }

  state.saving = true;
  setButtonLoading(elements.submitButton, true, 'Creating…');

  try {
    await CategoryService.create(values);
    closeModal(elements.modal);
    const refreshed = await loadData({ silent: true });

    if (!refreshed) {
      showToast('The category was saved, but the list could not refresh.', { type: 'warning' });
      return;
    }

    showToast(
      IS_MOCK_MODE
        ? `"${values.name}" created locally. Demo mode — no server request was made.`
        : 'Category created successfully.',
      { type: 'success' },
    );
  } catch (error) {
    console.error('[StockWise] Category save failed.', error);
    showToast(error.message || 'Could not save the category.', { type: 'error' });
  } finally {
    state.saving = false;
    setButtonLoading(elements.submitButton, false);
  }
}

/* -------------------------------------------------------------------------- */
/* Events and initialisation                                                 */
/* -------------------------------------------------------------------------- */

function bindEvents() {
  elements.addButton.addEventListener('click', openCategoryModal);

  elements.grid.addEventListener('click', (event) => {
    const trigger = event.target.closest('[data-action]');
    if (!trigger) return;

    if (trigger.dataset.action === 'add-category') openCategoryModal();
    if (trigger.dataset.action === 'retry') loadData();
  });

  elements.form.addEventListener('submit', handleSubmit);

  elements.form.addEventListener('input', (event) => {
    if (event.target.name) clearFieldError(event.target.name);
  });

  elements.modal.addEventListener('modal:close', () => {
    elements.form.reset();
    clearAllFieldErrors();
  });
}

initShell();
bindEvents();
loadData();
