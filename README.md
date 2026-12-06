# StockWise

A lightweight inventory management frontend for small businesses. This first phase delivers a polished, responsive dashboard with four working pages and a clean data layer that is ready to be connected to a PHP REST API and Firebase later.

The backend is intentionally not implemented yet. The frontend runs on realistic demo data stored in the browser and clearly labels itself as **Demo mode**.

## Features

- **Dashboard** — product count, total stock value, low-stock and out-of-stock summaries, a stock-value-by-category chart, recent movements and a low-stock product list.
- **Products** — searchable, category-filterable product table with add, edit and delete flows, form validation and stock status badges.
- **Categories** — category cards with descriptions and live product counts, plus an add-category modal with validation.
- **Stock history** — a chronological stock movement log with stock in / stock out badges, quantities, dates and responsible users.
- **Responsive shell** — fixed desktop sidebar, off-canvas mobile sidebar, responsive cards, tables and modals.
- **Accessible interactions** — semantic markup, labelled controls, keyboard-accessible modals with focus trapping, Escape to close, skip link and live-region notifications.

## Technology stack

- HTML5
- CSS3 (custom design system, no framework)
- Vanilla JavaScript (ES6 modules)
- [Lucide icons](https://lucide.dev/) via CDN
- Google Fonts (Inter)
- `localStorage` for demo data only

No React, Vue, Angular, Bootstrap, Tailwind, jQuery or other frontend framework is used.

## Folder structure

```text
STOCKWISE/
├── frontend/
│   ├── index.html
│   ├── products.html
│   ├── categories.html
│   ├── stock-history.html
│   │
│   ├── css/
│   │   ├── style.css            # design tokens, shell and shared components
│   │   ├── dashboard.css        # dashboard chart, stats and low-stock list
│   │   └── responsive.css       # tablet and mobile layouts
│   │
│   ├── js/
│   │   ├── config.js            # central API / mode configuration
│   │   ├── api.js               # Fetch wrapper, errors, auth-token hook
│   │   ├── mock-data.js         # realistic seed data (demo only)
│   │   ├── services.js          # Product / Category / Stock / Dashboard services
│   │   ├── ui.js                # shell, modals, toasts, formatting helpers
│   │   ├── dashboard.js
│   │   ├── products.js
│   │   ├── categories.js
│   │   └── stock-history.js
│   │
│   └── assets/
│       └── favicon.svg
│
├── backend/                     # reserved for the future PHP API
└── README.md
```

`js/ui.js`, `js/services.js` and `js/mock-data.js` are supporting files required by the architecture: shared UI helpers, data services, and seed data are deliberately separated from page logic.

## Run the frontend locally

ES modules require an HTTP server. Opening the HTML files with `file://` will not work.

From the project root:

```bash
cd frontend
python -m http.server 5500
```

Then open:

```text
http://localhost:5500
```

You can also use VS Code Live Server or any static file server. No build step, package install or bundler is required.

To test the production-style API configuration, the future PHP API is expected at:

```text
http://localhost:8000/api/v1
```

## Demo mode (default)

`frontend/js/config.js` contains the single mode switch:

```js
export const CONFIG = Object.freeze({
  API_BASE_URL: 'http://localhost:8000',
  API_VERSION: 'v1',
  DEVELOPMENT_MODE: true,
  REQUEST_TIMEOUT_MS: 15000,
});
```

When `DEVELOPMENT_MODE` is `true`:

- Every service reads and writes demo data in `localStorage`.
- The interface shows a **Demo mode** badge.
- Saves and deletes show an explicit message such as:
  > "Espresso Blend 1kg" saved locally. Demo mode — no server request was made.
- No request is sent to the PHP API. The UI never claims that a server operation succeeded.

Demo data is seeded on first load from `js/mock-data.js`. The collections are stored under:

```text
stockwise:products:v1
stockwise:categories:v1
stockwise:movements:v1
```

To reset the demo back to its original seed data, open DevTools → Application → Local Storage and remove those three keys, then reload the page. (Clearing all site data also works.)

## Connecting the PHP API later

1. Implement the PHP REST API at `http://localhost:8000/api/v1`.
2. Set `DEVELOPMENT_MODE` to `false` in `frontend/js/config.js`.
3. Ensure the API allows CORS from the frontend origin, for example `http://localhost:5500`.
4. Reload the frontend.

No page or UI code needs to change. Each page calls the same service methods, and `services.js` chooses between the demo repository and `api.js`:

```js
ProductService.getAll();
ProductService.create(data);
ProductService.update(id, data);
ProductService.delete(id);
```

The service layer supports both raw JSON responses and a `{ "data": ... }` envelope. This is the recommended response envelope:

```json
{
  "data": {
    "id": 1,
    "name": "Espresso Blend 1kg"
  }
}
```

For errors, return a JSON object containing `message`, `error` or `detail`, for example:

```json
{
  "message": "A product with this SKU already exists."
}
```

`api.js` maps HTTP failures to user-friendly messages (401, 403, 404, 409, 422, 429, 5xx), handles timeouts with `AbortController`, and wraps network failures in an `ApiError` with status `0`.

### Firebase authentication hook

Authentication is deliberately not implemented in this phase. The API layer already exposes a token provider hook, so Firebase can be added later without touching every page:

```js
import { setAuthTokenProvider } from './api.js';

// Example for a future Firebase setup:
setAuthTokenProvider(() => firebase.auth().currentUser?.getIdToken() ?? null);
```

The provider currently returns `null`. When it returns a token, `api.js` adds `Authorization: Bearer <token>` to every request. No Firebase SDK or service-account credentials are included in the frontend.

## Expected API endpoints

### Products

```text
GET    /api/v1/products
POST   /api/v1/products
GET    /api/v1/products/{id}
PUT    /api/v1/products/{id}
DELETE /api/v1/products/{id}
```

Product payload:

```json
{
  "name": "Espresso Blend 1kg",
  "sku": "CF-1001",
  "categoryId": 1,
  "price": 28.5,
  "quantity": 18,
  "minStock": 10,
  "description": "Medium-dark espresso roast, whole bean."
}
```

List responses should return an array of products (or an array inside `data`). A created/updated product should return the complete product, including `id`.

### Categories

```text
GET    /api/v1/categories
POST   /api/v1/categories
```

Category payload:

```json
{
  "name": "Coffee & Tea",
  "description": "Coffee beans, syrups and brewing essentials."
}
```

### Stock movements

```text
GET    /api/v1/stock-movements
POST   /api/v1/stock-movements
```

Movement payload:

```json
{
  "productId": 1,
  "type": "in",
  "quantity": 24,
  "date": "2026-12-05T16:40:00.000Z",
  "user": "Daniel Okafor"
}
```

### Dashboard

```text
GET /api/v1/dashboard/stats
```

Expected stats response (snake_case keys are also accepted):

```json
{
  "totalProducts": 13,
  "totalCategories": 5,
  "totalStockValue": 1168.7,
  "lowStockCount": 4,
  "outOfStockCount": 2
}
```

## Data model used by the frontend

Products:

```text
id, name, sku, categoryId, price, quantity, minStock, description, createdAt, updatedAt
```

Categories:

```text
id, name, description, createdAt
```

Stock movements:

```text
id, productId, productName, type ("in" | "out"), quantity, date, user
```

## Notes for the next phase

- The PHP API and Firestore integration are **not** implemented.
- Firebase authentication is **not** implemented.
- Stock movements are seeded demo records; creating or editing a product does not automatically generate a movement in this phase.
- Prices are displayed in USD with `Intl.NumberFormat`.
- The demo workspace is named “Northline Coffee”. It is placeholder content only.
- Add a real backend validation layer before relying on the frontend validation rules.
