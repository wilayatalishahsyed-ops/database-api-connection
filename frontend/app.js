const content = document.getElementById("app-content");
const toast = document.getElementById("toast");
const page = document.body.dataset.page;
const isLocalHost = ["localhost", "127.0.0.1"].includes(location.hostname);
const apiBaseUrl = isLocalHost && location.port !== "8000"
    ? `${location.protocol}//${location.hostname}:8000`
    : "";
const pageSize = 12;
let productPage = 0;
let orderPage = 0;
let categories = [];
let suppliers = [];
let cities = [];
let toastTimeout;
let productLoadVersion = 0;

const escapeHtml = (value) =>
    String(value ?? "").replace(/[&<>"']/g, (character) => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
    })[character]);

const money = (value) =>
    new Intl.NumberFormat("en-PK", {
        style: "currency",
        currency: "PKR",
        maximumFractionDigits: 2,
    }).format(Number(value) || 0);

function productImageMarkup(product) {
    if (!product.image_path) {
        return '<span class="product-image-placeholder" aria-hidden="true">🥬</span>';
    }
    return `<img class="product-image" data-product-image
        src="${apiBaseUrl}/products/${encodeURIComponent(product.product_id)}/image"
        alt="Image of ${escapeHtml(product.name)}" loading="lazy">`;
}

function bindProductImageFallback(root = content) {
    root.querySelectorAll("[data-product-image]").forEach((image) => {
        image.addEventListener("error", () => {
            const placeholder = document.createElement("span");
            placeholder.className = "product-image-placeholder";
            placeholder.setAttribute("aria-label", `Image unavailable: ${image.alt}`);
            placeholder.textContent = "🥬";
            image.replaceWith(placeholder);
        }, { once: true });
    });
}

async function api(path, options = {}) {
    const response = await fetch(`${apiBaseUrl}${path}`, {
        ...options,
        headers: {
            ...(options.body ? { "Content-Type": "application/json" } : {}),
            ...options.headers,
        },
    });

    if (!response.ok) {
        let detail = response.status >= 500
            ? `Server error (${response.status}). Check the API logs and database connection.`
            : `Request failed (${response.status})`;
        try {
            const body = await response.json();
            if (typeof body.detail === "string") {
                detail = body.detail;
            } else if (Array.isArray(body.detail)) {
                detail = body.detail
                    .map((item) => item.msg || item.message || String(item))
                    .join("; ");
            } else if (body.detail && typeof body.detail === "object") {
                detail = body.detail.message || JSON.stringify(body.detail);
            } else if (typeof body.message === "string") {
                detail = body.message;
            }
        } catch {
            detail = `${detail}. The server returned an unreadable error response.`;
        }
        throw new Error(detail);
    }

    if (response.status === 204) return null;
    return response.json();
}

function notify(message, isError = false) {
    toast.textContent = message;
    toast.classList.toggle("error", isError);
    toast.classList.add("visible");
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => toast.classList.remove("visible"), 3600);
}

function showError(error, retry = () => location.reload()) {
    const unavailable = error instanceof TypeError;
    const title = unavailable
        ? "Cannot reach the Noor Foods API"
        : error.message?.includes("database is unavailable")
            ? "Database connection unavailable"
            : "Could not load this page";
    const message = unavailable
        ? "Start the FastAPI server, then open this page from that server."
        : error.message || "An unexpected error occurred.";
    content.innerHTML = `
        <section class="error-state">
            <strong>${escapeHtml(title)}</strong>
            <p>${escapeHtml(message)}</p>
            <button class="button button-secondary" id="retry-load" type="button">Try again</button>
        </section>`;
    document.getElementById("retry-load").addEventListener("click", retry);
}

function statsMarkup(stats, labels) {
    return `<section class="stats-grid">${labels.map(([key, label]) => `
        <article class="stat-card">
            <span>${escapeHtml(label)}</span>
            <strong>${Number(stats[key] || 0).toLocaleString()}</strong>
        </article>`).join("")}</section>`;
}

async function loadDashboard() {
    const stats = await api("/dashboard/stats");
    content.innerHTML = `
        <section class="welcome-panel">
            <h2>Welcome to Noor Foods</h2>
            <p>Manage your inventory, organize categories, and keep customer orders moving from one place.</p>
        </section>
        ${statsMarkup(stats, [
            ["products", "Total products"],
            ["categories", "Total categories"],
            ["orders", "Total orders"],
        ])}
        <section class="section-heading">
            <div><h2>Quick access</h2><p>Go straight to the area you need.</p></div>
        </section>
        <section class="quick-links">
            <a class="quick-link" href="products.html"><strong>Manage products</strong><p>Review stock, prices, and product details.</p></a>
            <a class="quick-link" href="categories.html"><strong>Manage categories</strong><p>Keep your product catalog organized.</p></a>
            <a class="quick-link" href="suppliers.html"><strong>Manage suppliers</strong><p>Maintain supplier contacts and locations.</p></a>
            <a class="quick-link" href="orders.html"><strong>Manage orders</strong><p>Review orders and update their status.</p></a>
        </section>`;
}

function productCard(product) {
    const category = categories.find((item) => item.category_id === product.category_id);
    const attributes = product.attributes || {};
    const status = product.is_discontinued
        ? '<span class="pill pill-muted">Discontinued</span>'
        : product.stock_quantity > 0
            ? `<span class="pill">${Number(product.stock_quantity).toLocaleString()} in stock</span>`
            : '<span class="pill pill-warning">Out of stock</span>';
    return `
        <article class="product-card">
            <a class="product-art product-image-link" href="product-details.html?id=${encodeURIComponent(product.product_id)}" aria-label="View ${escapeHtml(product.name)} details">
                ${productImageMarkup(product)}
            </a>
            <div class="product-body">
                ${status}
                <h3><a class="product-title-link" href="product-details.html?id=${encodeURIComponent(product.product_id)}">${escapeHtml(product.name)}</a></h3>
                <p>${escapeHtml(attributes.description || category?.name || "No description provided.")}</p>
                <div class="product-meta">
                    <span class="product-price">${money(product.unit_price)}</span>
                    <span class="pill pill-muted">${escapeHtml(category?.name || "Uncategorized")}</span>
                </div>
                <small class="field-hint">SKU ${escapeHtml(product.sku)}</small>
                <div class="product-actions">
                    <button class="button button-secondary button-small" data-edit-product="${product.product_id}">Edit</button>
                    <button class="button button-danger button-small" data-delete-product="${product.product_id}">Delete</button>
                </div>
            </div>
        </article>`;
}

async function productDialog(product = null) {
    const editing = Boolean(product);
    if (!editing && suppliers.length === 0) {
        try {
            suppliers = await api("/suppliers");
        } catch (error) {
            notify(error.message, true);
            return;
        }
    }
    if (!editing && suppliers.length === 0) {
        notify("Add a supplier in the database before creating products.", true);
        return;
    }
    const categoryOptions = categories.map((category) => `
        <option value="${category.category_id}" ${product?.category_id === category.category_id ? "selected" : ""}>
            ${escapeHtml(category.name)}
        </option>`).join("");
    const attrs = product?.attributes || {};
    const dialog = document.createElement("dialog");
    dialog.innerHTML = `
        <div class="dialog-header">
            <h2>${editing ? "Edit product" : "Add product"}</h2>
            <button class="button button-secondary button-small" type="button" data-close-dialog aria-label="Close">✕</button>
        </div>
        <form class="dialog-form" id="product-form">
            <div class="field"><label for="product-name">Product name</label>
                <input id="product-name" name="name" required minlength="2" value="${escapeHtml(product?.name)}"></div>
            <div class="field"><label for="product-category">Category</label>
                <select id="product-category" name="category_id" required>${categoryOptions}</select></div>
            ${editing ? "" : `<div class="field"><label for="product-sku">SKU</label>
                <input id="product-sku" name="sku" required minlength="3"></div>
            <div class="field"><label for="product-supplier">Supplier</label>
                <select id="product-supplier" name="supplier_id" required>
                    ${suppliers.map((supplier) => `<option value="${supplier.supplier_id}">${escapeHtml(supplier.name)}</option>`).join("")}
                </select></div>`}
            <div class="field"><label for="product-price">Unit price (Rs.)</label>
                <input id="product-price" name="unit_price" type="number" min="0.01" step="0.01" required value="${escapeHtml(product?.unit_price)}"></div>
            <div class="field"><label for="product-stock">Stock quantity</label>
                <input id="product-stock" name="stock_quantity" type="number" min="0" step="1" required value="${escapeHtml(product?.stock_quantity ?? 0)}"></div>
            <div class="field"><label for="product-image-path">Image path</label>
                <input id="product-image-path" name="image_path" value="${escapeHtml(product?.image_path)}" placeholder="images/Barger.png">
                <span class="field-hint">Use a filename from frontend/static/images, for example images/Barger.png.</span></div>
            <div class="field"><label for="product-description">Description</label>
                <textarea id="product-description" name="description">${escapeHtml(attrs.description)}</textarea></div>
            ${editing ? `<label class="field"><span><input name="is_discontinued" type="checkbox" ${product.is_discontinued ? "checked" : ""}> Discontinued</span></label>` : ""}
            <div class="dialog-actions">
                <button class="button button-secondary" type="button" data-close-dialog>Cancel</button>
                <button class="button button-primary" type="submit">${editing ? "Save changes" : "Create product"}</button>
            </div>
        </form>`;
    document.body.append(dialog);
    dialog.showModal();
    dialog.querySelectorAll("[data-close-dialog]").forEach((button) =>
        button.addEventListener("click", () => dialog.close()));
    dialog.addEventListener("close", () => dialog.remove());
    dialog.querySelector("#product-form").addEventListener("submit", async (event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const body = {
            name: form.get("name"),
            category_id: Number(form.get("category_id")),
            unit_price: Number(form.get("unit_price")),
            stock_quantity: Number(form.get("stock_quantity")),
            image_path: form.get("image_path")?.trim() || null,
            attributes: { description: form.get("description") || "" },
        };
        if (editing) {
            body.is_discontinued = form.has("is_discontinued");
            body.attributes = {
                ...product.attributes,
                description: form.get("description") || "",
            };
        } else {
            body.sku = form.get("sku");
            body.supplier_id = Number(form.get("supplier_id"));
        }
        const submit = dialog.querySelector('button[type="submit"]');
        submit.disabled = true;
        try {
            await api(editing ? `/products/${product.product_id}` : "/products", {
                method: editing ? "PATCH" : "POST",
                body: JSON.stringify(body),
            });
            dialog.close();
            notify(editing ? "Product updated." : "Product created.");
            productPage = 0;
            const searchInput = document.getElementById("product-search");
            if (searchInput) {
                searchInput.value = editing && searchInput.value.trim() !== product.name
                    ? searchInput.value
                    : body.name;
            }
            if (!editing) {
                const categoryFilter = document.getElementById("category-filter");
                if (categoryFilter) categoryFilter.value = "";
            }
            await (page === "product-detail" ? loadProductDetail() : loadProducts());
        } catch (error) {
            notify(error.message, true);
            submit.disabled = false;
        }
    });
}

function productQueryParams() {
    const params = new URLSearchParams({
        limit: String(pageSize),
        offset: String(productPage * pageSize),
    });
    const search = document.getElementById("product-search")?.value.trim();
    const categoryId = document.getElementById("category-filter")?.value;
    if (search) params.set("search", search);
    if (categoryId) params.set("category_id", categoryId);
    return params;
}

async function loadProducts() {
    const loadVersion = ++productLoadVersion;
    const search = document.getElementById("product-search")?.value.trim() || "";
    const categoryId = document.getElementById("category-filter")?.value || "";
    const filters = new URLSearchParams();
    if (search) filters.set("search", search);
    if (categoryId) filters.set("category_id", categoryId);
    const [stats, categoryData, supplierData] = await Promise.all([
        api("/dashboard/stats"),
        categories.length ? Promise.resolve(categories) : api("/categories"),
        suppliers.length ? Promise.resolve(suppliers) : api("/suppliers"),
    ]);
    if (loadVersion !== productLoadVersion) return;
    categories = categoryData;
    suppliers = supplierData;
    const params = productQueryParams();
    const [products, countData] = await Promise.all([
        api(`/products?${params}`),
        api(`/products/count${filters.size ? `?${filters}` : ""}`),
    ]);
    if (loadVersion !== productLoadVersion) return;
    const count = countData.count;
    if (productPage > 0 && productPage * pageSize >= count) {
        productPage = Math.max(0, Math.ceil(count / pageSize) - 1);
        return loadProducts();
    }
    const start = count ? productPage * pageSize + 1 : 0;
    const end = Math.min((productPage + 1) * pageSize, count);
    content.innerHTML = `
        ${statsMarkup(stats, [["products", "Total products"], ["categories", "Categories"]])}
        <div class="toolbar">
            <div><h2>Product inventory</h2><p class="field-hint">${count.toLocaleString()} products found</p></div>
            <form id="product-filter">
                <input id="product-search" name="search" type="search" placeholder="Search products…" value="${escapeHtml(search)}">
                <select id="category-filter" aria-label="Filter by category">
                    <option value="">All categories</option>
                    ${categories.map((category) => `<option value="${category.category_id}" ${String(category.category_id) === categoryId ? "selected" : ""}>${escapeHtml(category.name)}</option>`).join("")}
                </select>
                <button class="button button-secondary" type="submit">Search</button>
            </form>
        </div>
        ${products.length ? `<section class="product-grid">${products.map(productCard).join("")}</section>` : '<div class="empty-state">No products match your search.</div>'}
        <div class="pager">
            <span>Showing ${start}–${end} of ${count.toLocaleString()}</span>
            <div>
                <button class="button button-secondary button-small" id="products-previous" ${productPage === 0 ? "disabled" : ""}>Previous</button>
                <button class="button button-secondary button-small" id="products-next" ${end >= count ? "disabled" : ""}>Next</button>
            </div>
        </div>`;
    document.getElementById("product-filter").addEventListener("submit", (event) => {
        event.preventDefault();
        productPage = 0;
        loadProducts().catch(showError);
    });
    document.getElementById("products-previous").addEventListener("click", () => {
        productPage = Math.max(0, productPage - 1);
        loadProducts().catch(showError);
    });
    document.getElementById("products-next").addEventListener("click", () => {
        productPage += 1;
        loadProducts().catch(showError);
    });
    document.getElementById("create-product").disabled =
        categories.length === 0 || suppliers.length === 0;
    bindProductImageFallback();
}

async function loadProductDetail() {
    const productId = Number(new URLSearchParams(location.search).get("id"));
    if (!Number.isSafeInteger(productId) || productId < 1) {
        throw new Error("A valid product ID is required in the page URL.");
    }

    const [product, categoryData, supplierData] = await Promise.all([
        api(`/products/${productId}`),
        api("/categories"),
        api("/suppliers"),
    ]);
    categories = categoryData;
    suppliers = supplierData;
    const category = categories.find((item) => item.category_id === product.category_id);
    const supplier = suppliers.find((item) => item.supplier_id === product.supplier_id);
    const description = product.attributes?.description || "No description provided.";
    const availability = product.is_discontinued
        ? '<span class="pill pill-muted">Discontinued</span>'
        : product.stock_quantity > 0
            ? `<span class="pill">${Number(product.stock_quantity).toLocaleString()} in stock</span>`
            : '<span class="pill pill-warning">Out of stock</span>';

    document.title = `Noor Foods | ${product.name}`;
    content.innerHTML = `
        <section class="product-detail">
            <div class="product-detail-image">
                ${productImageMarkup(product)}
            </div>
            <div class="product-detail-info">
                ${availability}
                <h2>${escapeHtml(product.name)}</h2>
                <p class="product-detail-description">${escapeHtml(description)}</p>
                <p class="product-detail-price">${money(product.unit_price)}</p>
                <dl class="product-facts">
                    <div><dt>SKU</dt><dd>${escapeHtml(product.sku)}</dd></div>
                    <div><dt>Category</dt><dd>${escapeHtml(category?.name || "Uncategorized")}</dd></div>
                    <div><dt>Supplier</dt><dd>${escapeHtml(supplier?.name || "Unknown supplier")}</dd></div>
                    <div><dt>Stock</dt><dd>${Number(product.stock_quantity).toLocaleString()} units</dd></div>
                    <div><dt>Product ID</dt><dd>${product.product_id}</dd></div>
                    <div><dt>Added</dt><dd>${escapeHtml(new Date(`${product.added_on}T00:00:00`).toLocaleDateString())}</dd></div>
                </dl>
                <button class="button button-primary" id="edit-product-detail" type="button">Edit product</button>
            </div>
        </section>`;
    bindProductImageFallback();
    document.getElementById("edit-product-detail").addEventListener("click", () => {
        productDialog(product);
    });
}

async function loadCategories() {
    const [categoryData, stats] = await Promise.all([
        api("/categories"),
        api("/dashboard/stats"),
    ]);
    categories = categoryData;
    const counts = await Promise.all(categories.map(async (category) => {
        const result = await api(`/products/count?category_id=${category.category_id}`);
        return [category.category_id, result.count];
    }));
    const productCounts = new Map(counts);
    content.innerHTML = `
        ${statsMarkup(stats, [["categories", "Total categories"], ["products", "Total products"]])}
        <section class="section-heading">
            <div><h2>All categories</h2><p>Organize products by category.</p></div>
        </section>
        ${categories.length ? `<section class="category-grid">${categories.map((category) => `
            <article class="category-card">
                <div class="category-icon" aria-hidden="true">▦</div>
                <h3>${escapeHtml(category.name)}</h3>
                <p>Products grouped under this category.</p>
                <div class="category-meta"><span>${productCounts.get(category.category_id)} products</span><span class="pill">Active</span></div>
                <div class="product-actions">
                    <button class="button button-secondary button-small" data-edit-category="${category.category_id}">Edit</button>
                    <button class="button button-danger button-small" data-delete-category="${category.category_id}">Delete</button>
                </div>
            </article>`).join("")}</section>` : '<div class="empty-state">No categories yet. Add a category to start organizing your catalog.</div>'}`;
}

function categoryDialog(category = null) {
    const editing = Boolean(category);
    const dialog = document.createElement("dialog");
    dialog.innerHTML = `
        <div class="dialog-header">
            <h2>${editing ? "Edit category" : "Add category"}</h2>
            <button class="button button-secondary button-small" type="button" data-close-dialog aria-label="Close">✕</button>
        </div>
        <form class="dialog-form" id="category-form">
            <div class="field"><label for="category-name">Category name</label>
                <input id="category-name" name="name" required minlength="2" maxlength="100" value="${escapeHtml(category?.name)}"></div>
            <div class="dialog-actions">
                <button class="button button-secondary" type="button" data-close-dialog>Cancel</button>
                <button class="button button-primary" type="submit">${editing ? "Save changes" : "Create category"}</button>
            </div>
        </form>`;
    document.body.append(dialog);
    dialog.showModal();
    dialog.querySelectorAll("[data-close-dialog]").forEach((button) =>
        button.addEventListener("click", () => dialog.close()));
    dialog.addEventListener("close", () => dialog.remove());
    dialog.querySelector("#category-form").addEventListener("submit", async (event) => {
        event.preventDefault();
        const name = new FormData(event.currentTarget).get("name");
        const submit = dialog.querySelector('button[type="submit"]');
        submit.disabled = true;
        try {
            await api(editing ? `/categories/${category.category_id}` : "/categories", {
                method: editing ? "PATCH" : "POST",
                body: JSON.stringify({ name }),
            });
            dialog.close();
            notify(editing ? "Category updated." : "Category created.");
            categories = [];
            await loadCategories();
        } catch (error) {
            notify(error.message, true);
            submit.disabled = false;
        }
    });
}

async function loadSuppliers() {
    const [supplierData, cityData, stats] = await Promise.all([
        api("/suppliers"),
        api("/cities"),
        api("/dashboard/stats"),
    ]);
    suppliers = supplierData;
    cities = cityData;
    const cityNames = new Map(cities.map((city) => [city.city_id, city.name]));
    content.innerHTML = `
        ${statsMarkup({ ...stats, suppliers: suppliers.length }, [
            ["products", "Total products"],
            ["categories", "Total categories"],
            ["orders", "Total orders"],
            ["suppliers", "Total suppliers"],
        ])}
        <section class="section-heading">
            <div><h2>Supplier directory</h2><p>Manage supplier contacts and locations.</p></div>
        </section>
        ${suppliers.length ? `<section class="content-card"><div class="table-wrap">
            <table>
                <thead><tr><th>Supplier</th><th>City</th><th>Phone</th><th>Actions</th></tr></thead>
                <tbody>${suppliers.map((supplier) => `
                    <tr>
                        <td><strong>${escapeHtml(supplier.name)}</strong></td>
                        <td>${escapeHtml(cityNames.get(supplier.city_id) || "Unknown city")}</td>
                        <td>${escapeHtml(supplier.phone)}</td>
                        <td><div class="product-actions">
                            <button class="button button-secondary button-small" data-edit-supplier="${supplier.supplier_id}">Edit</button>
                            <button class="button button-danger button-small" data-delete-supplier="${supplier.supplier_id}">Delete</button>
                        </div></td>
                    </tr>`).join("")}</tbody>
            </table>
        </div></section>` : '<div class="empty-state">No suppliers yet. Add a supplier to enable product creation.</div>'}`;
}

async function supplierDialog(supplier = null) {
    if (!cities.length) {
        try {
            cities = await api("/cities");
        } catch (error) {
            notify(error.message, true);
            return;
        }
    }
    if (!cities.length) {
        notify("No cities are available. Add a city before creating a supplier.", true);
        return;
    }

    const editing = Boolean(supplier);
    const dialog = document.createElement("dialog");
    dialog.innerHTML = `
        <div class="dialog-header">
            <h2>${editing ? "Edit supplier" : "Add supplier"}</h2>
            <button class="button button-secondary button-small" type="button" data-close-dialog aria-label="Close">✕</button>
        </div>
        <form class="dialog-form" id="supplier-form">
            <div class="field"><label for="supplier-name">Supplier name</label>
                <input id="supplier-name" name="name" required minlength="2" maxlength="150" value="${escapeHtml(supplier?.name)}"></div>
            <div class="field"><label for="supplier-city">City</label>
                <select id="supplier-city" name="city_id" required>
                    <option value="" disabled ${editing ? "" : "selected"}>Choose a city</option>
                    ${cities.map((city) => `<option value="${city.city_id}" ${supplier?.city_id === city.city_id ? "selected" : ""}>${escapeHtml(city.name)}${city.province ? `, ${escapeHtml(city.province)}` : ""}</option>`).join("")}
                </select></div>
            <div class="field"><label for="supplier-phone">Phone</label>
                <input id="supplier-phone" name="phone" type="tel" autocomplete="tel" required minlength="3" maxlength="40" value="${escapeHtml(supplier?.phone)}"></div>
            <div class="dialog-actions">
                <button class="button button-secondary" type="button" data-close-dialog>Cancel</button>
                <button class="button button-primary" type="submit">${editing ? "Save changes" : "Create supplier"}</button>
            </div>
        </form>`;
    document.body.append(dialog);
    dialog.showModal();
    dialog.querySelectorAll("[data-close-dialog]").forEach((button) =>
        button.addEventListener("click", () => dialog.close()));
    dialog.addEventListener("close", () => dialog.remove());
    dialog.querySelector("#supplier-form").addEventListener("submit", async (event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const body = {
            name: form.get("name").trim(),
            city_id: Number(form.get("city_id")),
            phone: form.get("phone").trim(),
        };
        const submit = dialog.querySelector('button[type="submit"]');
        submit.disabled = true;
        try {
            await api(editing ? `/suppliers/${supplier.supplier_id}` : "/suppliers", {
                method: editing ? "PATCH" : "POST",
                body: JSON.stringify(body),
            });
            dialog.close();
            notify(editing ? "Supplier updated." : "Supplier created.");
            suppliers = [];
            await loadSuppliers();
        } catch (error) {
            notify(error.message, true);
            submit.disabled = false;
        }
    });
}

async function orderDialog() {
    let products;
    try {
        products = await api("/products?limit=100");
    } catch (error) {
        notify(error.message, true);
        return;
    }
    if (!products.length) {
        notify("Add a product before creating an order.", true);
        return;
    }

    const productOptions = products.map((product) => `
        <option value="${product.product_id}">${escapeHtml(product.name)} · ${escapeHtml(product.sku)} · ${money(product.unit_price)}</option>
    `).join("");
    const dialog = document.createElement("dialog");
    dialog.innerHTML = `
        <div class="dialog-header">
            <h2>Create order</h2>
            <button class="button button-secondary button-small" type="button" data-close-dialog aria-label="Close">✕</button>
        </div>
        <form class="dialog-form" id="order-form">
            <div class="field">
                <label for="order-customer-search">Customer</label>
                <input id="order-customer-search" type="search" autocomplete="off" required minlength="2" placeholder="Search by name or email">
                <input id="order-customer-id" type="hidden">
                <div id="order-customer-results" class="suggestion-list" role="listbox" aria-label="Customer search results"></div>
                <span class="field-hint">Search at least two characters and select a customer.</span>
            </div>
            <div class="field">
                <label>Order items</label>
                <div id="order-items" class="order-item-list"></div>
                <button class="button button-secondary button-small" id="add-order-item" type="button">+ Add item</button>
                <span class="field-hint">Prices are copied from the current product price. Creating an order does not change stock levels.</span>
            </div>
            <div class="field"><label for="order-delivery-fee">Delivery fee (Rs.)</label>
                <input id="order-delivery-fee" name="delivery_fee" type="number" min="0" max="99999999.99" step="0.01" value="0" required></div>
            <div class="dialog-actions">
                <button class="button button-secondary" type="button" data-close-dialog>Cancel</button>
                <button class="button button-primary" type="submit">Create order</button>
            </div>
        </form>`;
    document.body.append(dialog);
    dialog.showModal();
    dialog.querySelectorAll("[data-close-dialog]").forEach((button) =>
        button.addEventListener("click", () => dialog.close()));
    dialog.addEventListener("close", () => dialog.remove());

    const items = dialog.querySelector("#order-items");
    const addItem = () => {
        const row = document.createElement("div");
        row.className = "order-item-row";
        row.innerHTML = `
            <select data-order-product required aria-label="Product">
                <option value="" selected disabled>Choose a product</option>
                ${productOptions}
            </select>
            <input data-order-quantity type="number" min="1" step="1" value="1" required aria-label="Quantity">
            <button class="button button-danger button-small" type="button" data-remove-order-item>Remove</button>`;
        row.querySelector("[data-remove-order-item]").addEventListener("click", () => {
            row.remove();
            updateRemoveButtons();
        });
        items.append(row);
        updateRemoveButtons();
    };
    const updateRemoveButtons = () => {
        const rows = [...items.querySelectorAll(".order-item-row")];
        rows.forEach((row) => {
            row.querySelector("[data-remove-order-item]").disabled = rows.length === 1;
        });
    };
    addItem();
    dialog.querySelector("#add-order-item").addEventListener("click", addItem);

    const customerSearch = dialog.querySelector("#order-customer-search");
    const customerId = dialog.querySelector("#order-customer-id");
    const customerResults = dialog.querySelector("#order-customer-results");
    let searchGeneration = 0;
    let searchTimeout;
    customerSearch.addEventListener("input", () => {
        customerId.value = "";
        const generation = ++searchGeneration;
        const search = customerSearch.value.trim();
        clearTimeout(searchTimeout);
        customerResults.replaceChildren();
        if (search.length < 2) return;
        customerResults.textContent = "Searching…";
        searchTimeout = setTimeout(async () => {
            try {
                const matches = await api(`/customers?search=${encodeURIComponent(search)}`);
                if (generation !== searchGeneration) return;
                customerResults.replaceChildren();
                if (!matches.length) {
                    customerResults.textContent = "No matching customers found.";
                    return;
                }
                matches.forEach((customer) => {
                    const option = document.createElement("button");
                    option.type = "button";
                    option.className = "suggestion-option";
                    option.setAttribute("role", "option");
                    option.textContent = `${customer.full_name} (#${customer.customer_id})`;
                    option.addEventListener("click", () => {
                        customerSearch.value = customer.full_name;
                        customerId.value = customer.customer_id;
                        customerResults.textContent = `Selected ${customer.full_name}.`;
                    });
                    customerResults.append(option);
                });
            } catch (error) {
                if (generation === searchGeneration) {
                    customerResults.textContent = error.message;
                }
            }
        }, 250);
    });

    dialog.querySelector("#order-form").addEventListener("submit", async (event) => {
        event.preventDefault();
        if (!customerId.value) {
            notify("Select a customer from the search results.", true);
            customerSearch.focus();
            return;
        }
        const rows = [...items.querySelectorAll(".order-item-row")];
        const selectedProductIds = rows.map((row) =>
            Number(row.querySelector("[data-order-product]").value));
        if (new Set(selectedProductIds).size !== selectedProductIds.length) {
            notify("Choose each product only once; increase its quantity instead.", true);
            return;
        }
        const body = {
            customer_id: Number(customerId.value),
            delivery_fee: Number(dialog.querySelector("#order-delivery-fee").value),
            items: rows.map((row) => ({
                product_id: Number(row.querySelector("[data-order-product]").value),
                quantity: Number(row.querySelector("[data-order-quantity]").value),
            })),
        };
        const submit = dialog.querySelector('button[type="submit"]');
        submit.disabled = true;
        try {
            await api("/orders", {
                method: "POST",
                body: JSON.stringify(body),
            });
            dialog.close();
            notify("Order created.");
            orderPage = 0;
            await loadOrders();
        } catch (error) {
            notify(error.message, true);
            submit.disabled = false;
        }
    });
}

async function loadOrders() {
    const stats = await api("/dashboard/stats");
    const limit = 20;
    const orders = await api(`/orders?limit=${limit}&offset=${orderPage * limit}`);
    const statusOptions = ["pending", "confirmed", "out_for_delivery", "delivered", "cancelled"];
    const total = stats.orders;
    const first = total ? orderPage * limit + 1 : 0;
    const last = Math.min((orderPage + 1) * limit, total);
    content.innerHTML = `
        ${statsMarkup(stats, [
            ["orders", "Total orders"],
            ["pending_orders", "Pending orders"],
            ["delivered_orders", "Delivered orders"],
        ])}
        <section class="section-heading">
            <div><h2>Customer orders</h2><p>Create orders, update their status, or remove an order and its linked records.</p></div>
        </section>
        ${orders.length ? `<section class="content-card"><div class="table-wrap">
            <table>
                <thead><tr><th>Order</th><th>Customer</th><th>Date</th><th>Amount</th><th>Status</th><th>Actions</th></tr></thead>
                <tbody>${orders.map((order) => {
                    const current = String(order.status).toLowerCase();
                    const options = statusOptions.includes(current)
                        ? statusOptions
                        : [current, ...statusOptions];
                    return `<tr>
                        <td><strong>#${order.order_id}</strong></td>
                        <td>${escapeHtml(order.customer_name)}</td>
                        <td>${escapeHtml(new Date(order.ordered_at).toLocaleDateString())}</td>
                        <td><strong>${money(order.total)}</strong></td>
                        <td><select data-order-status="${order.order_id}" data-current-status="${escapeHtml(current)}" aria-label="Status for order ${order.order_id}">
                            ${options.map((status) => `<option value="${escapeHtml(status)}" ${current === status ? "selected" : ""}>${escapeHtml(status)}</option>`).join("")}
                        </select></td>
                        <td><button class="button button-danger button-small" data-delete-order="${order.order_id}" type="button">Delete</button></td>
                    </tr>`;
                }).join("")}</tbody>
            </table>
        </div></section>` : '<div class="empty-state">There are no customer orders yet.</div>'}
        <div class="pager">
            <span>Showing ${first}–${last} of ${total.toLocaleString()}</span>
            <div>
                <button class="button button-secondary button-small" id="orders-previous" ${orderPage === 0 ? "disabled" : ""}>Previous</button>
                <button class="button button-secondary button-small" id="orders-next" ${last >= total ? "disabled" : ""}>Next</button>
            </div>
        </div>`;
    document.getElementById("orders-previous").addEventListener("click", () => {
        orderPage = Math.max(0, orderPage - 1);
        loadOrders().catch(showError);
    });
    document.getElementById("orders-next").addEventListener("click", () => {
        orderPage += 1;
        loadOrders().catch(showError);
    });
    content.querySelectorAll("[data-order-status]").forEach((select) => {
        select.addEventListener("change", async () => {
            const previousStatus = select.dataset.currentStatus;
            select.disabled = true;
            try {
                await api(`/orders/${select.dataset.orderStatus}`, {
                    method: "PATCH",
                    body: JSON.stringify({ status: select.value }),
                });
                notify("Order status updated.");
                await loadOrders();
            } catch (error) {
                notify(error.message, true);
                select.value = previousStatus;
                select.disabled = false;
            }
        });
    });
}

function bindPageActions() {
    document.getElementById("create-product")?.addEventListener("click", () => productDialog());
    document.getElementById("create-category")?.addEventListener("click", () => categoryDialog());
    document.getElementById("create-order")?.addEventListener("click", () => orderDialog());
    document.getElementById("create-supplier")?.addEventListener("click", () => supplierDialog());
    content.addEventListener("click", async (event) => {
        const editProduct = event.target.closest("[data-edit-product]");
        if (editProduct) {
            const id = Number(editProduct.dataset.editProduct);
            try {
                productDialog(await api(`/products/${id}`));
            } catch (error) {
                notify(error.message, true);
            }
            return;
        }
        const deleteProduct = event.target.closest("[data-delete-product]");
        if (deleteProduct) {
            if (!confirm(
                "Permanently delete this product? Past order lines will retain its name, quantity, and price."
            )) return;
            try {
                await api(`/products/${deleteProduct.dataset.deleteProduct}`, { method: "DELETE" });
                notify("Product deleted. Past orders are preserved.");
                await loadProducts();
            } catch (error) {
                notify(error.message, true);
            }
            return;
        }
        const deleteOrder = event.target.closest("[data-delete-order]");
        if (deleteOrder) {
            const orderId = Number(deleteOrder.dataset.deleteOrder);
            if (!confirm(
                `Delete order #${orderId}? This permanently deletes its line items and any associated payment records.`
            )) return;
            try {
                await api(`/orders/${orderId}`, { method: "DELETE" });
                notify("Order deleted.");
                await loadOrders();
            } catch (error) {
                notify(error.message, true);
            }
            return;
        }
        const editSupplier = event.target.closest("[data-edit-supplier]");
        if (editSupplier) {
            const supplier = suppliers.find((item) =>
                item.supplier_id === Number(editSupplier.dataset.editSupplier));
            if (supplier) supplierDialog(supplier);
            return;
        }
        const deleteSupplier = event.target.closest("[data-delete-supplier]");
        if (deleteSupplier) {
            const supplier = suppliers.find((item) =>
                item.supplier_id === Number(deleteSupplier.dataset.deleteSupplier));
            if (!supplier || !confirm(`Delete supplier "${supplier.name}"?`)) return;
            try {
                await api(`/suppliers/${supplier.supplier_id}`, { method: "DELETE" });
                notify("Supplier deleted.");
                suppliers = [];
                await loadSuppliers();
            } catch (error) {
                notify(error.message, true);
            }
            return;
        }
        const editCategory = event.target.closest("[data-edit-category]");
        if (editCategory) {
            const category = categories.find((item) =>
                item.category_id === Number(editCategory.dataset.editCategory));
            if (category) categoryDialog(category);
            return;
        }
        const deleteCategory = event.target.closest("[data-delete-category]");
        if (deleteCategory) {
            const category = categories.find((item) =>
                item.category_id === Number(deleteCategory.dataset.deleteCategory));
            if (!category || !confirm(`Delete category "${category.name}"?`)) return;
            try {
                await api(`/categories/${category.category_id}`, { method: "DELETE" });
                notify("Category deleted.");
                categories = [];
                await loadCategories();
            } catch (error) {
                notify(error.message, true);
            }
        }
    });
}

const loaders = {
    dashboard: loadDashboard,
    products: loadProducts,
    "product-detail": loadProductDetail,
    categories: loadCategories,
    suppliers: loadSuppliers,
    orders: loadOrders,
};

bindPageActions();
(loaders[page] || loadDashboard)().catch((error) => showError(error));
