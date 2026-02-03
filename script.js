/* Tea Shop Billing - plain HTML/CSS/JS (no backend)
   - Click item image to add to bill
   - Cart CRUD: qty +/- and remove; totals update live
   - Menu CRUD (Manage Menu) persisted in localStorage
   - Shop settings (name + UPI/shop code) persisted in localStorage
   - Pay Now modal shows shop code and amount + copy text
   - Print bill + clear after printing (invoice increments)
*/

const LS_KEYS = {
  menu: "tsb_menu_v1",
  cart: "tsb_cart_v1",
  shop: "tsb_shop_v1",
  invoice: "tsb_invoice_v1",
};

const DEFAULT_MENU = [
  { id: "tea", name: "Tea", price: 10, imgLabel: "Tea", imgSrc: "images/tea.svg" },
  { id: "vada", name: "Vada", price: 8, imgLabel: "Vada", imgSrc: "images/vada.svg" },
  { id: "poori", name: "Poori", price: 30, imgLabel: "Poori", imgSrc: "images/poori.svg" },
  { id: "pongal", name: "Pongal", price: 40, imgLabel: "Pongal", imgSrc: "images/pongal.svg" },
];

const DEFAULT_SHOP = {
  name: "My Tea Shop",
  code: "myteashop@upi",
};

/** @type {{menu: Array<{id:string,name:string,price:number,imgLabel:string,imgSrc?:string}>, cart: Record<string, number>, shop: {name:string, code:string}, invoice: number}} */
const state = {
  menu: [],
  cart: {},
  shop: { ...DEFAULT_SHOP },
  invoice: 1,
};

function money(n) {
  const v = Number.isFinite(n) ? n : 0;
  return `₹${Math.round(v)}`;
}

function escapeHtml(s) {
  return String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function nowText() {
  const d = new Date();
  return d.toLocaleString(undefined, {
    weekday: "short",
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function saveJson(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function ensureDefaults() {
  const menu = loadJson(LS_KEYS.menu, null);
  state.menu = Array.isArray(menu) && menu.length ? menu : DEFAULT_MENU;

  const cart = loadJson(LS_KEYS.cart, null);
  state.cart = cart && typeof cart === "object" ? cart : {};

  const shop = loadJson(LS_KEYS.shop, null);
  state.shop =
    shop && typeof shop === "object"
      ? { name: String(shop.name || DEFAULT_SHOP.name), code: String(shop.code || DEFAULT_SHOP.code) }
      : { ...DEFAULT_SHOP };

  const invoice = loadJson(LS_KEYS.invoice, null);
  state.invoice = Number.isFinite(invoice) && invoice >= 1 ? Math.floor(invoice) : 1;
}

function persistAll() {
  saveJson(LS_KEYS.menu, state.menu);
  saveJson(LS_KEYS.cart, state.cart);
  saveJson(LS_KEYS.shop, state.shop);
  saveJson(LS_KEYS.invoice, state.invoice);
}

function toDataSvg(label) {
  const safe = String(label || "").trim() || "Item";
  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="900" height="520" viewBox="0 0 900 520">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#7c5cff" stop-opacity="0.85"/>
      <stop offset="1" stop-color="#22c55e" stop-opacity="0.55"/>
    </linearGradient>
    <radialGradient id="r" cx="20%" cy="25%" r="75%">
      <stop offset="0" stop-color="#ffffff" stop-opacity="0.22"/>
      <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect x="0" y="0" width="900" height="520" rx="44" fill="#0f1630"/>
  <rect x="24" y="24" width="852" height="472" rx="40" fill="url(#g)" opacity="0.92"/>
  <circle cx="220" cy="180" r="170" fill="url(#r)"/>
  <circle cx="700" cy="360" r="210" fill="url(#r)"/>
  <text x="60" y="420" font-family="Segoe UI, Arial" font-size="72" font-weight="900" fill="#ffffff">${escapeHtml(
    safe
  )}</text>
  <text x="60" y="466" font-family="Segoe UI, Arial" font-size="28" font-weight="700" fill="#e8ecff" opacity="0.9">Click to add</text>
</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function getMenuById(id) {
  return state.menu.find((m) => m.id === id) || null;
}

function cartLines() {
  /** @type {Array<{id:string, name:string, price:number, qty:number, amount:number}>} */
  const lines = [];
  for (const [id, qtyRaw] of Object.entries(state.cart)) {
    const item = getMenuById(id);
    if (!item) continue;
    const qty = Math.max(0, Math.floor(Number(qtyRaw) || 0));
    if (qty <= 0) continue;
    lines.push({ id, name: item.name, price: item.price, qty, amount: item.price * qty });
  }
  lines.sort((a, b) => a.name.localeCompare(b.name));
  return lines;
}

function subtotal() {
  return cartLines().reduce((sum, l) => sum + l.amount, 0);
}

function discountValue() {
  const el = document.getElementById("discount");
  const n = Math.floor(Number(el.value) || 0);
  return Math.max(0, n);
}

function grandTotal() {
  return Math.max(0, subtotal() - discountValue());
}

function bumpInvoice() {
  state.invoice += 1;
  saveJson(LS_KEYS.invoice, state.invoice);
  renderHeader();
}

function renderClock() {
  document.getElementById("clock").textContent = nowText();
}

function renderHeader() {
  document.getElementById("invoiceBadge").textContent = `Invoice #${state.invoice}`;
}

function renderMenu() {
  const grid = document.getElementById("menuGrid");
  const query = String(document.getElementById("search").value || "").trim().toLowerCase();
  const items = state.menu
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name))
    .filter((m) => (query ? m.name.toLowerCase().includes(query) : true));

  grid.innerHTML = items
    .map((m) => {
      const img = m.imgSrc ? String(m.imgSrc) : toDataSvg(m.imgLabel || m.name);
      return `
      <article class="card" data-id="${escapeHtml(m.id)}">
        <div class="card__img" role="button" tabindex="0" aria-label="Add ${escapeHtml(m.name)}">
          <img alt="${escapeHtml(m.name)}" src="${img}" />
        </div>
        <div class="card__body">
          <div>
            <div class="card__title">${escapeHtml(m.name)}</div>
            <div class="card__sub">Tap image to add</div>
          </div>
          <div class="price">${money(m.price)}</div>
        </div>
      </article>
    `;
    })
    .join("");

  grid.querySelectorAll(".card__img").forEach((el) => {
    const id = el.closest(".card")?.getAttribute("data-id");
    if (!id) return;
    el.addEventListener("click", () => addToCart(id, 1));
    el.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        addToCart(id, 1);
      }
    });
  });
}

function renderCart() {
  const root = document.getElementById("cart");
  const lines = cartLines();
  if (!lines.length) {
    root.innerHTML = `<div class="empty">No items yet. Click a menu image to add.</div>`;
    return;
  }
  root.innerHTML = lines
    .map(
      (l) => `
    <div class="line" data-id="${escapeHtml(l.id)}">
      <div>
        <div class="line__name">${escapeHtml(l.name)}</div>
        <div class="line__meta">${money(l.price)} × ${l.qty} = ${money(l.amount)}</div>
      </div>
      <div class="line__right">
        <div class="qty" aria-label="Quantity controls">
          <button class="qty__btn" data-act="dec" type="button" aria-label="Decrease">−</button>
          <div class="qty__val">${l.qty}</div>
          <button class="qty__btn" data-act="inc" type="button" aria-label="Increase">+</button>
        </div>
        <button class="linkBtn" data-act="remove" type="button">Remove</button>
      </div>
    </div>
  `
    )
    .join("");

  root.querySelectorAll(".line").forEach((row) => {
    const id = row.getAttribute("data-id");
    if (!id) return;
    row.querySelectorAll("button[data-act]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const act = btn.getAttribute("data-act");
        if (act === "inc") addToCart(id, 1);
        if (act === "dec") addToCart(id, -1);
        if (act === "remove") setQty(id, 0);
      });
    });
  });
}

function renderTotals() {
  document.getElementById("subtotal").textContent = money(subtotal());
  document.getElementById("discountView").textContent = `- ${money(discountValue())}`;
  document.getElementById("grandTotal").textContent = money(grandTotal());
}

function renderPrintArea() {
  document.getElementById("printShopName").textContent = state.shop.name || DEFAULT_SHOP.name;
  document.getElementById("printInvoice").textContent = String(state.invoice);
  document.getElementById("printDate").textContent = nowText();
  const customer = String(document.getElementById("customerName").value || "").trim() || "—";
  document.getElementById("printCustomer").textContent = customer;
  document.getElementById("printPayCode").textContent = state.shop.code || DEFAULT_SHOP.code;

  const body = document.getElementById("printItems");
  body.innerHTML = cartLines()
    .map(
      (l) => `
    <tr>
      <td>${escapeHtml(l.name)}</td>
      <td class="right">${l.qty}</td>
      <td class="right">${money(l.price)}</td>
      <td class="right">${money(l.amount)}</td>
    </tr>
  `
    )
    .join("");

  document.getElementById("printSubtotal").textContent = money(subtotal());
  document.getElementById("printDiscount").textContent = `- ${money(discountValue())}`;
  document.getElementById("printTotal").textContent = money(grandTotal());
}

function renderMenuAdmin() {
  const list = document.getElementById("menuAdminList");
  const items = state.menu.slice().sort((a, b) => a.name.localeCompare(b.name));
  list.innerHTML = items
    .map(
      (m) => `
    <div class="adminItem" data-id="${escapeHtml(m.id)}">
      <div>
        <div class="adminItem__name">${escapeHtml(m.name)}</div>
        <div class="adminItem__meta">${money(m.price)} • id: <span class="mono">${escapeHtml(
        m.id
      )}</span></div>
      </div>
      <div class="payBtns">
        <button class="btn btn--ghost" data-act="edit" type="button">Edit</button>
      </div>
    </div>
  `
    )
    .join("");

  list.querySelectorAll("button[data-act='edit']").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.closest(".adminItem")?.getAttribute("data-id");
      if (!id) return;
      const item = getMenuById(id);
      if (!item) return;
      fillMenuForm(item);
    });
  });
}

function addToCart(id, delta) {
  const item = getMenuById(id);
  if (!item) return;
  const current = Math.floor(Number(state.cart[id]) || 0);
  const next = Math.max(0, current + delta);
  if (next === 0) delete state.cart[id];
  else state.cart[id] = next;
  saveJson(LS_KEYS.cart, state.cart);
  renderCart();
  renderTotals();
}

function setQty(id, qty) {
  const item = getMenuById(id);
  if (!item) return;
  const next = Math.max(0, Math.floor(Number(qty) || 0));
  if (next === 0) delete state.cart[id];
  else state.cart[id] = next;
  saveJson(LS_KEYS.cart, state.cart);
  renderCart();
  renderTotals();
}

function clearCart() {
  state.cart = {};
  saveJson(LS_KEYS.cart, state.cart);
  renderCart();
  renderTotals();
}

function paymentText() {
  return `Pay ${money(grandTotal())} to ${state.shop.name}\nUPI/Code: ${state.shop.code}\nInvoice: ${
    state.invoice
  }\nDate: ${nowText()}`;
}

function openPayModal() {
  if (grandTotal() <= 0) {
    alert("Add at least one item before payment.");
    return;
  }
  document.getElementById("shopNameView").textContent = state.shop.name || DEFAULT_SHOP.name;
  document.getElementById("shopCodeView").textContent = state.shop.code || DEFAULT_SHOP.code;
  document.getElementById("payAmountView").textContent = money(grandTotal());
  document.getElementById("qrBox").querySelector(".qr__fake").innerHTML = `${escapeHtml(
    state.shop.code || "SHOP-CODE"
  )}\n${escapeHtml(money(grandTotal()))}`.replaceAll("\n", "<br/>");

  /** @type {HTMLDialogElement} */
  const d = document.getElementById("payModal");
  d.showModal();
}

function closeDialog(id) {
  /** @type {HTMLDialogElement} */
  const d = document.getElementById(id);
  if (d?.open) d.close();
}

function fillMenuForm(item) {
  document.getElementById("menuId").value = item.id;
  document.getElementById("menuName").value = item.name;
  document.getElementById("menuPrice").value = String(item.price);
  document.getElementById("menuImgLabel").value = item.imgLabel || item.name;
  document.getElementById("btnDeleteMenu").disabled = false;
}

function resetMenuForm() {
  document.getElementById("menuId").value = "";
  document.getElementById("menuName").value = "";
  document.getElementById("menuPrice").value = "";
  document.getElementById("menuImgLabel").value = "";
  document.getElementById("btnDeleteMenu").disabled = true;
}

function normalizeIdFromName(name) {
  return String(name || "")
    .trim()
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, "_")
    .replaceAll(/^_+|_+$/g, "")
    .slice(0, 40);
}

function cryptoRandomId() {
  try {
    const bytes = new Uint8Array(8);
    crypto.getRandomValues(bytes);
    return Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  } catch {
    return `id_${Date.now().toString(36)}`;
  }
}

function upsertMenuFromForm() {
  const existingId = String(document.getElementById("menuId").value || "").trim();
  const name = String(document.getElementById("menuName").value || "").trim();
  const price = Math.max(0, Math.floor(Number(document.getElementById("menuPrice").value) || 0));
  const imgLabel = String(document.getElementById("menuImgLabel").value || "").trim() || name;
  if (!name) return;

  const id = existingId || normalizeIdFromName(name) || cryptoRandomId();
  const idx = state.menu.findIndex((m) => m.id === id);
  const next = { id, name, price, imgLabel };
  if (idx >= 0) state.menu[idx] = next;
  else state.menu.push(next);

  saveJson(LS_KEYS.menu, state.menu);
  renderMenu();
  renderMenuAdmin();
  fillMenuForm(next);
}

function deleteMenuFromForm() {
  const id = String(document.getElementById("menuId").value || "").trim();
  if (!id) return;
  if (!confirm("Delete this menu item?")) return;
  state.menu = state.menu.filter((m) => m.id !== id);
  delete state.cart[id];
  persistAll();
  resetMenuForm();
  renderMenu();
  renderMenuAdmin();
  renderCart();
  renderTotals();
}

function openMenuModal() {
  resetMenuForm();
  renderMenuAdmin();
  /** @type {HTMLDialogElement} */
  const d = document.getElementById("menuModal");
  d.showModal();
}

function openSettingsModal() {
  document.getElementById("shopName").value = state.shop.name || "";
  document.getElementById("shopCode").value = state.shop.code || "";
  /** @type {HTMLDialogElement} */
  const d = document.getElementById("settingsModal");
  d.showModal();
}

function saveSettingsFromForm() {
  const name = String(document.getElementById("shopName").value || "").trim() || DEFAULT_SHOP.name;
  const code = String(document.getElementById("shopCode").value || "").trim() || DEFAULT_SHOP.code;
  state.shop = { name, code };
  saveJson(LS_KEYS.shop, state.shop);
}

function wireEvents() {
  document.getElementById("search").addEventListener("input", renderMenu);
  document.getElementById("discount").addEventListener("input", renderTotals);

  document.getElementById("btnPayNow").addEventListener("click", openPayModal);
  document.getElementById("btnPrint").addEventListener("click", () => {
    if (grandTotal() <= 0) {
      alert("Add items to print a bill.");
      return;
    }
    renderPrintArea();
    window.print();
  });

  document.getElementById("btnClear").addEventListener("click", () => {
    if (!Object.keys(state.cart).length) return;
    if (!confirm("Clear the current bill?")) return;
    clearCart();
  });

  document.getElementById("btnManageMenu").addEventListener("click", openMenuModal);
  document.getElementById("btnSettings").addEventListener("click", openSettingsModal);

  document.getElementById("btnClosePay").addEventListener("click", () => closeDialog("payModal"));
  document.getElementById("btnCloseMenu").addEventListener("click", () => closeDialog("menuModal"));
  document
    .getElementById("btnCloseSettings")
    .addEventListener("click", () => closeDialog("settingsModal"));

  document.getElementById("btnCopyPay").addEventListener("click", async () => {
    const text = paymentText();
    try {
      await navigator.clipboard.writeText(text);
      alert("Payment text copied.");
    } catch {
      prompt("Copy this payment text:", text);
    }
  });

  document.getElementById("btnMarkPaid").addEventListener("click", () => {
    if (grandTotal() <= 0) return;
    closeDialog("payModal");
    alert("Payment marked as paid. Now click Print Bill to print the receipt.");
  });

  document.getElementById("menuForm").addEventListener("submit", (e) => {
    e.preventDefault();
    upsertMenuFromForm();
  });
  document.getElementById("btnResetMenu").addEventListener("click", resetMenuForm);
  document.getElementById("btnDeleteMenu").addEventListener("click", deleteMenuFromForm);

  document.getElementById("settingsForm").addEventListener("submit", (e) => {
    e.preventDefault();
    saveSettingsFromForm();
    closeDialog("settingsModal");
    alert("Shop settings saved.");
  });

  // Clear after printing (recommended for billing)
  window.addEventListener("afterprint", () => {
    if (grandTotal() <= 0) return;
    const ok = confirm("Clear bill after printing (and create next invoice)?");
    if (!ok) return;
    clearCart();
    document.getElementById("discount").value = "0";
    document.getElementById("customerName").value = "";
    bumpInvoice();
    renderTotals();
  });

  // Close dialogs on outside click
  ["payModal", "menuModal", "settingsModal"].forEach((id) => {
    const d = document.getElementById(id);
    d.addEventListener("click", (e) => {
      if (e.target === d) d.close();
    });
  });
}

function boot() {
  ensureDefaults();
  renderClock();
  setInterval(renderClock, 1000 * 20);

  renderHeader();
  renderMenu();
  renderCart();
  renderTotals();
  wireEvents();
}

boot();

