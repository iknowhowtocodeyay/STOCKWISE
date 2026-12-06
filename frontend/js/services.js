import { IS_MOCK_MODE } from './config.js';
import { api } from './api.js';
import { seedCategories, seedMovements, seedProducts } from './mock-data.js';

/**
 * Data services used by every page.
 *
 * In demo mode (DEVELOPMENT_MODE = true) each service reads and writes a local
 * localStorage collection. When the flag is turned off, the same public methods
 * call the PHP REST API instead — pages never need to change.
 */

const STORAGE_KEYS = Object.freeze({
  categories: 'stockwise:categories:v1',
  products: 'stockwise:products:v1',
  movements: 'stockwise:movements:v1',
});

const collectionCache = new Map();
const SIMULATED_LATENCY_MS = 180;

const clone = (value) => JSON.parse(JSON.stringify(value));

function delay(ms = SIMULATED_LATENCY_MS) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function readCollection(key, seedData) {
  if (collectionCache.has(key)) return clone(collectionCache.get(key));

  let raw = null;
  try {
    raw = window.localStorage.getItem(key);
  } catch {
    // localStorage can be blocked; the in-memory cache still keeps the demo usable.
  }

  let value;
  if (raw === null) {
    value = clone(seedData);
  } else {
    try {
      const parsed = JSON.parse(raw);
      value = Array.isArray(parsed) ? parsed : clone(seedData);
    } catch {
      value = clone(seedData);
    }
  }

  collectionCache.set(key, value);
  writeCollection(key, value);
  return clone(value);
}

function writeCollection(key, value) {
  collectionCache.set(key, value);
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // The session still works from memory if storage is unavailable or full.
  }
}

function nextId(items) {
  return items.reduce((max, item) => Math.max(max, Number(item.id) || 0), 0) + 1;
}

function unwrapData(payload) {
  if (
    payload &&
    typeof payload === 'object' &&
    !Array.isArray(payload) &&
    Object.prototype.hasOwnProperty.call(payload, 'data')
  ) {
    return payload.data;
  }
  return payload;
}

function expectArray(value, resourceName) {
  if (!Array.isArray(value)) {
    throw new Error(`Unexpected response while loading ${resourceName}.`);
  }
  return value;
}

function buildQuery(params = {}) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      query.set(key, String(value));
    }
  });
  const suffix = query.toString();
  return suffix ? `?${suffix}` : '';
}

function validateProductInput(data) {
  const product = {
    name: String(data.name ?? '').trim(),
    sku: String(data.sku ?? '').trim().toUpperCase(),
    categoryId: Number(data.categoryId),
    price: Number(data.price),
    quantity: Number(data.quantity),
    minStock: Number(data.minStock),
    description: String(data.description ?? '').trim(),
  };

  if (!product.name) throw new Error('Product name is required.');
  if (!product.sku) throw new Error('SKU is required.');
  if (!Number.isFinite(product.categoryId)) throw new Error('A category is required.');
  if (!Number.isFinite(product.price) || product.price < 0) {
    throw new Error('Price must be zero or greater.');
  }
  if (!Number.isInteger(product.quantity) || product.quantity < 0) {
    throw new Error('Quantity must be a whole number of zero or greater.');
  }
  if (!Number.isInteger(product.minStock) || product.minStock < 0) {
    throw new Error('Minimum stock must be a whole number of zero or greater.');
  }

  return product;
}

function assertUniqueSku(products, sku, ignoredId = null) {
  const duplicate = products.some(
    (product) =>
      String(product.id) !== String(ignoredId) &&
      String(product.sku).toLowerCase() === sku.toLowerCase(),
  );
  if (duplicate) throw new Error('A product with this SKU already exists.');
}

function assertUniqueCategoryName(categories, name) {
  const duplicate = categories.some(
    (category) => String(category.name).toLowerCase() === name.toLowerCase(),
  );
  if (duplicate) throw new Error('A category with this name already exists.');
}

function getStatsFromDemoData() {
  const products = readCollection(STORAGE_KEYS.products, seedProducts);
  const categories = readCollection(STORAGE_KEYS.categories, seedCategories);

  const totalStockValue = products.reduce(
    (total, product) => total + Number(product.price || 0) * Number(product.quantity || 0),
    0,
  );

  const lowStockCount = products.filter(
    (product) => Number(product.quantity) > 0 && Number(product.quantity) <= Number(product.minStock),
  ).length;

  const outOfStockCount = products.filter((product) => Number(product.quantity) <= 0).length;

  return {
    totalProducts: products.length,
    totalCategories: categories.length,
    totalStockValue: Math.round(totalStockValue * 100) / 100,
    lowStockCount,
    outOfStockCount,
  };
}

/* -------------------------------------------------------------------------- */
/* Products                                                                   */
/* -------------------------------------------------------------------------- */

export const ProductService = {
  async getAll() {
    if (IS_MOCK_MODE) {
      await delay();
      return readCollection(STORAGE_KEYS.products, seedProducts);
    }

    return expectArray(unwrapData(await api.get('/products')), 'products');
  },

  async getById(id) {
    if (IS_MOCK_MODE) {
      await delay();
      const product = readCollection(STORAGE_KEYS.products, seedProducts).find(
        (item) => String(item.id) === String(id),
      );
      if (!product) throw new Error('Product not found.');
      return product;
    }

    return unwrapData(await api.get(`/products/${encodeURIComponent(id)}`));
  },

  async create(data) {
    if (!IS_MOCK_MODE) {
      return unwrapData(await api.post('/products', validateProductInput(data)));
    }

    await delay();
    const products = readCollection(STORAGE_KEYS.products, seedProducts);
    const input = validateProductInput(data);
    assertUniqueSku(products, input.sku);

    const timestamp = new Date().toISOString();
    const product = {
      id: nextId(products),
      ...input,
      createdAt: timestamp,
      updatedAt: timestamp,
    };

    products.push(product);
    writeCollection(STORAGE_KEYS.products, products);
    return clone(product);
  },

  async update(id, data) {
    if (!IS_MOCK_MODE) {
      return unwrapData(
        await api.put(`/products/${encodeURIComponent(id)}`, validateProductInput(data)),
      );
    }

    await delay();
    const products = readCollection(STORAGE_KEYS.products, seedProducts);
    const index = products.findIndex((product) => String(product.id) === String(id));
    if (index === -1) throw new Error('Product not found.');

    const input = validateProductInput(data);
    assertUniqueSku(products, input.sku, id);

    const updated = {
      ...products[index],
      ...input,
      updatedAt: new Date().toISOString(),
    };

    products[index] = updated;
    writeCollection(STORAGE_KEYS.products, products);
    return clone(updated);
  },

  async delete(id) {
    if (!IS_MOCK_MODE) {
      return unwrapData(await api.delete(`/products/${encodeURIComponent(id)}`));
    }

    await delay();
    const products = readCollection(STORAGE_KEYS.products, seedProducts);
    const index = products.findIndex((product) => String(product.id) === String(id));
    if (index === -1) throw new Error('Product not found.');

    const [removed] = products.splice(index, 1);
    writeCollection(STORAGE_KEYS.products, products);
    return clone(removed);
  },
};

/* -------------------------------------------------------------------------- */
/* Categories                                                                 */
/* -------------------------------------------------------------------------- */

export const CategoryService = {
  async getAll() {
    if (IS_MOCK_MODE) {
      await delay();
      return readCollection(STORAGE_KEYS.categories, seedCategories);
    }

    return expectArray(unwrapData(await api.get('/categories')), 'categories');
  },

  async create(data) {
    const input = {
      name: String(data.name ?? '').trim(),
      description: String(data.description ?? '').trim(),
    };

    if (!input.name) throw new Error('Category name is required.');

    if (!IS_MOCK_MODE) {
      return unwrapData(await api.post('/categories', input));
    }

    await delay();
    const categories = readCollection(STORAGE_KEYS.categories, seedCategories);
    assertUniqueCategoryName(categories, input.name);

    const category = {
      id: nextId(categories),
      ...input,
      createdAt: new Date().toISOString(),
    };

    categories.push(category);
    writeCollection(STORAGE_KEYS.categories, categories);
    return clone(category);
  },
};

/* -------------------------------------------------------------------------- */
/* Stock movements                                                            */
/* -------------------------------------------------------------------------- */

export const StockService = {
  async getAll(params = {}) {
    if (IS_MOCK_MODE) {
      await delay();
      const movements = readCollection(STORAGE_KEYS.movements, seedMovements);
      const sorted = movements.sort((a, b) => new Date(b.date) - new Date(a.date));
      const limit = Number(params.limit);
      return Number.isInteger(limit) && limit > 0 ? sorted.slice(0, limit) : sorted;
    }

    return expectArray(
      unwrapData(await api.get(`/stock-movements${buildQuery(params)}`)),
      'stock movements',
    );
  },

  async create(data) {
    if (!IS_MOCK_MODE) {
      return unwrapData(await api.post('/stock-movements', data));
    }

    await delay();
    const movements = readCollection(STORAGE_KEYS.movements, seedMovements);
    const products = readCollection(STORAGE_KEYS.products, seedProducts);
    const productId = Number(data.productId);
    const product = products.find((item) => String(item.id) === String(productId));
    const quantity = Math.abs(Number(data.quantity));
    const type = data.type === 'out' ? 'out' : 'in';

    if (!product) throw new Error('Product not found.');
    if (!Number.isInteger(quantity) || quantity < 1) {
      throw new Error('Movement quantity must be a whole number greater than zero.');
    }

    const movement = {
      id: nextId(movements),
      productId: product.id,
      productName: product.name,
      type,
      quantity,
      date: data.date || new Date().toISOString(),
      user: String(data.user ?? '').trim() || 'Demo user',
    };

    movements.push(movement);
    writeCollection(STORAGE_KEYS.movements, movements);
    return clone(movement);
  },
};

/* -------------------------------------------------------------------------- */
/* Dashboard                                                                  */
/* -------------------------------------------------------------------------- */

export const DashboardService = {
  async getStats() {
    if (IS_MOCK_MODE) {
      await delay();
      return getStatsFromDemoData();
    }

    const stats = unwrapData(await api.get('/dashboard/stats')) || {};
    return {
      totalProducts: Number(stats.totalProducts ?? stats.total_products ?? 0),
      totalCategories: Number(stats.totalCategories ?? stats.total_categories ?? 0),
      totalStockValue: Number(stats.totalStockValue ?? stats.total_stock_value ?? 0),
      lowStockCount: Number(stats.lowStockCount ?? stats.low_stock_count ?? 0),
      outOfStockCount: Number(stats.outOfStockCount ?? stats.out_of_stock_count ?? 0),
    };
  },
};
