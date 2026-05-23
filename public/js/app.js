// ── State ────────────────────────────────────────────────────
const state = {
  products: [],
  activeCategory: 'All',
  sort: '',
  search: '',
  cart: { items: [], subtotal: 0, tax: 0, shipping: 0, total: 0, count: 0 }
};

// ── Utils ─────────────────────────────────────────────────────
const $ = id => document.getElementById(id);
const fmt = n => '$' + n.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

function stars(rating) {
  const full = Math.floor(rating);
  const half = rating % 1 >= 0.5;
  let s = '★'.repeat(full);
  if (half) s += '½';
  return `<span class="stars">${s}</span>`;
}

function badgeClass(badge) {
  if (!badge) return '';
  const map = { 'New': 'badge-new', 'Sale': 'badge-sale', 'Bestseller': 'badge-bestseller', 'Limited': 'badge-limited' };
  return map[badge] || 'badge-new';
}

let toastTimer;
function showToast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2800);
}

// ── API ───────────────────────────────────────────────────────
async function api(path, opts = {}) {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json' },
    ...opts
  });
  return res.json();
}

// ── Page routing ──────────────────────────────────────────────
function showPage(id) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  const page = document.getElementById('page-' + id);
  if (page) { page.classList.add('active'); window.scrollTo({ top: 0, behavior: 'smooth' }); }
}

// ── Products ──────────────────────────────────────────────────
async function loadCategories() {
  const cats = await api('/api/categories');
  const wrap = $('categoryFilter');
  wrap.innerHTML = cats.map(c =>
    `<button class="cat-btn ${c === state.activeCategory ? 'active' : ''}" data-cat="${c}">${c}</button>`
  ).join('');
  wrap.querySelectorAll('.cat-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      state.activeCategory = btn.dataset.cat;
      wrap.querySelectorAll('.cat-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      loadProducts();
    });
  });
}

async function loadProducts() {
  const grid = $('productGrid');
  // Skeleton loading
  grid.innerHTML = Array(6).fill(`<div class="skeleton skeleton-card"></div>`).join('');

  const params = new URLSearchParams();
  if (state.activeCategory !== 'All') params.set('category', state.activeCategory);
  if (state.sort) params.set('sort', state.sort);
  if (state.search) params.set('search', state.search);

  const products = await api('/api/products?' + params);
  state.products = products;

  if (!products.length) {
    grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:4rem;color:var(--ink-faint)">
      <p style="font-family:var(--font-serif);font-size:1.5rem;font-style:italic">No objects found</p>
      <p style="font-size:0.75rem;margin-top:0.5rem;letter-spacing:0.1em;text-transform:uppercase">Try a different search</p>
    </div>`;
    return;
  }

  grid.innerHTML = products.map(p => `
    <div class="product-card" data-id="${p.id}">
      <div class="product-card-img">
        ${p.badge ? `<span class="product-badge ${badgeClass(p.badge)}">${p.badge}</span>` : ''}
        <img src="${p.images[0]}" alt="${p.name}" loading="lazy" onerror="this.parentElement.style.background='var(--cream-dark)'" />
      </div>
      <div class="product-card-body">
        <p class="product-category">${p.category}</p>
        <h3 class="product-name">${p.name}</h3>
        <div class="product-rating">
          ${stars(p.rating)} <span>${p.rating} (${p.reviews})</span>
        </div>
        <div class="product-price-row">
          <div>
            <span class="product-price">${fmt(p.price)}</span>
            ${p.originalPrice ? `<span class="product-original">${fmt(p.originalPrice)}</span>` : ''}
          </div>
          <button class="add-btn" data-id="${p.id}">Add</button>
        </div>
      </div>
    </div>
  `).join('');

  // Card click → detail
  grid.querySelectorAll('.product-card').forEach(card => {
    card.addEventListener('click', e => {
      if (!e.target.classList.contains('add-btn')) loadProductDetail(card.dataset.id);
    });
  });

  // Add to cart buttons
  grid.querySelectorAll('.add-btn').forEach(btn => {
    btn.addEventListener('click', async e => {
      e.stopPropagation();
      btn.disabled = true;
      btn.textContent = '✓';
      await addToCart(btn.dataset.id, 1);
      setTimeout(() => { btn.disabled = false; btn.textContent = 'Add'; }, 1000);
    });
  });
}

// ── Product Detail ───────────────────────────────────────────
async function loadProductDetail(id) {
  showPage('product');
  const wrap = $('productDetail');
  wrap.innerHTML = `<div class="skeleton" style="height:60px;margin-bottom:2rem"></div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:4rem">
      <div class="skeleton" style="aspect-ratio:1"></div>
      <div><div class="skeleton" style="height:40px;margin-bottom:1rem"></div>
      <div class="skeleton" style="height:20px;margin-bottom:0.5rem"></div>
      <div class="skeleton" style="height:20px;margin-bottom:0.5rem;width:60%"></div></div>
    </div>`;

  const p = await api('/api/products/' + id);

  let qty = 1;

  wrap.innerHTML = `
    <button class="back-btn" id="backBtn">Back to Collection</button>
    <div class="detail-grid">
      <div class="detail-img-wrap">
        <img src="${p.images[0]}" alt="${p.name}" onerror="this.parentElement.style.background='var(--cream-dark)'" />
      </div>
      <div class="detail-info">
        <p class="detail-category">${p.category}</p>
        <h1 class="detail-name">${p.name}</h1>
        <div class="detail-rating">
          ${stars(p.rating)} <span>${p.rating} out of 5 — ${p.reviews} reviews</span>
        </div>
        <p class="detail-description">${p.description}</p>
        <ul class="detail-features">
          ${p.features.map(f => `<li>${f}</li>`).join('')}
        </ul>
        <div class="detail-price-row">
          <span class="detail-price">${fmt(p.price)}</span>
          ${p.originalPrice ? `<span class="detail-original">${fmt(p.originalPrice)}</span>` : ''}
        </div>
        <p class="detail-stock">✓ In Stock — ${p.stock} available</p>
        <div class="qty-row">
          <div class="qty-control">
            <button class="qty-btn" id="qtyMinus">−</button>
            <span class="qty-val" id="qtyVal">1</span>
            <button class="qty-btn" id="qtyPlus">+</button>
          </div>
          <button class="btn btn-dark" id="detailAddBtn" style="flex:1">Add to Cart</button>
        </div>
      </div>
    </div>`;

  $('backBtn').addEventListener('click', () => { showPage('home'); });

  $('qtyMinus').addEventListener('click', () => {
    if (qty > 1) { qty--; $('qtyVal').textContent = qty; }
  });
  $('qtyPlus').addEventListener('click', () => {
    if (qty < p.stock) { qty++; $('qtyVal').textContent = qty; }
  });
  $('detailAddBtn').addEventListener('click', async () => {
    const btn = $('detailAddBtn');
    btn.disabled = true; btn.textContent = 'Adding…';
    await addToCart(id, qty);
    btn.textContent = '✓ Added';
    setTimeout(() => { btn.disabled = false; btn.textContent = 'Add to Cart'; }, 1500);
  });
}

// ── Cart ─────────────────────────────────────────────────────
async function loadCart() {
  state.cart = await api('/api/cart');
  renderCart();
  updateCartCount(state.cart.count);
}

function updateCartCount(n) {
  const el = $('cartCount');
  el.textContent = n;
  el.style.display = n > 0 ? 'flex' : 'none';
}

function renderCart() {
  const body = $('cartBody');
  const footer = $('cartFooter');
  const { items, subtotal, tax, shipping, total } = state.cart;

  if (!items.length) {
    body.innerHTML = `<div class="cart-empty">
      <span class="cart-empty-icon">🛍</span>
      <p>Your cart is empty</p>
      <p style="font-size:0.7rem;color:var(--ink-faint)">Add something beautiful</p>
    </div>`;
    footer.style.display = 'none';
    return;
  }

  body.innerHTML = items.map(({ product: p, productId, quantity }) => `
    <div class="cart-item" data-id="${productId}">
      <div class="cart-item-img">
        <img src="${p.thumb || p.images[0]}" alt="${p.name}" style="width:100%;height:100%;object-fit:cover;border-radius:2px;" onerror="this.style.display='none'" />
      </div>
      <div class="cart-item-info">
        <p class="cart-item-name">${p.name}</p>
        <p class="cart-item-cat">${p.category}</p>
        <div class="cart-item-controls">
          <div class="cart-item-qty">
            <button class="cart-qty-btn" data-id="${productId}" data-action="dec">−</button>
            <span>${quantity}</span>
            <button class="cart-qty-btn" data-id="${productId}" data-action="inc">+</button>
          </div>
          <span class="cart-item-price">${fmt(p.price * quantity)}</span>
        </div>
        <button class="cart-item-remove" data-id="${productId}">Remove</button>
      </div>
    </div>
  `).join('');

  footer.style.display = 'block';
  footer.innerHTML = `
    ${subtotal > 500 ? `<p class="free-shipping-note">✓ Complimentary shipping on this order</p>` : ''}
    <div class="cart-totals">
      <div class="cart-total-row"><span>Subtotal</span><span>${fmt(subtotal)}</span></div>
      <div class="cart-total-row"><span>Shipping</span><span>${shipping === 0 ? 'Free' : fmt(shipping)}</span></div>
      <div class="cart-total-row"><span>Tax (8%)</span><span>${fmt(tax)}</span></div>
      <div class="cart-total-row final"><span>Total</span><span>${fmt(total)}</span></div>
    </div>
    <button class="btn btn-dark btn-full" id="checkoutBtn">Proceed to Checkout</button>`;

  // Qty adjustments
  body.querySelectorAll('.cart-qty-btn').forEach(btn => {
    btn.addEventListener('click', async () => {
      const item = state.cart.items.find(i => i.productId === btn.dataset.id);
      if (!item) return;
      const newQty = item.quantity + (btn.dataset.action === 'inc' ? 1 : -1);
      await api(`/api/cart/${btn.dataset.id}`, { method: 'PUT', body: JSON.stringify({ quantity: newQty }) });
      await loadCart();
    });
  });

  // Remove
  body.querySelectorAll('.cart-item-remove').forEach(btn => {
    btn.addEventListener('click', async () => {
      await api(`/api/cart/${btn.dataset.id}`, { method: 'DELETE' });
      showToast('Item removed');
      await loadCart();
    });
  });

  // Checkout
  const chkBtn = $('checkoutBtn');
  if (chkBtn) chkBtn.addEventListener('click', openCheckout);
}

async function addToCart(productId, quantity) {
  await api('/api/cart', { method: 'POST', body: JSON.stringify({ productId, quantity }) });
  await loadCart();
  showToast('Added to your cart');
}

// ── Checkout ──────────────────────────────────────────────────
function openCheckout() {
  // Fill summary
  const { subtotal, tax, shipping, total } = state.cart;
  $('orderSummaryMini').innerHTML = `
    <div class="cart-total-row"><span>Subtotal</span><span>${fmt(subtotal)}</span></div>
    <div class="cart-total-row"><span>Shipping</span><span>${shipping === 0 ? 'Free' : fmt(shipping)}</span></div>
    <div class="cart-total-row"><span>Tax</span><span>${fmt(tax)}</span></div>
    <div class="cart-total-row final"><span>Total</span><span>${fmt(total)}</span></div>`;

  closeCart();
  $('checkoutOverlay').classList.add('open');
  $('checkoutModal').classList.add('open');
  document.body.style.overflow = 'hidden';
}

function closeCheckout() {
  $('checkoutOverlay').classList.remove('open');
  $('checkoutModal').classList.remove('open');
  document.body.style.overflow = '';
}

// ── Checkout form ─────────────────────────────────────────────
$('checkoutForm').addEventListener('submit', async e => {
  e.preventDefault();
  const btn = $('placeOrderBtn');
  btn.disabled = true; btn.textContent = 'Processing…';

  const fd = new FormData(e.target);
  const body = {};
  fd.forEach((v, k) => body[k] = v);

  try {
    const result = await api('/api/orders', { method: 'POST', body: JSON.stringify(body) });
    if (result.success) {
      closeCheckout();
      showConfirmation(result.order);
      await loadCart();
    } else {
      showToast(result.error || 'Something went wrong');
    }
  } catch (err) {
    showToast('Unable to process order');
  }
  btn.disabled = false; btn.textContent = 'Place Order';
});

function showConfirmation(order) {
  showPage('confirmation');
  $('confirmationContent').innerHTML = `
    <div class="confirmation-icon">✓</div>
    <h1>Order Confirmed</h1>
    <p class="confirmation-sub">Thank you, ${order.customer.name.split(' ')[0]}. Your order is on its way.</p>
    <div class="order-id">Order #${order.id}</div>
    <div class="confirmation-items">
      ${order.items.map(i => `
        <div class="conf-item">
          <span style="display:flex;align-items:center;gap:0.75rem">
              <img src="${i.product.thumb || i.product.images[0]}" alt="${i.product.name}"
                style="width:36px;height:36px;object-fit:cover;border-radius:2px;flex-shrink:0"
                onerror="this.style.display='none'" />
              ${i.product.name} × ${i.quantity}
            </span>
          <span>${fmt(i.lineTotal)}</span>
        </div>`).join('')}
      <div class="conf-total">
        <span>Total Charged</span>
        <span>${fmt(order.total)}</span>
      </div>
    </div>
    <p style="font-size:0.75rem;color:var(--ink-faint);margin-bottom:2rem">
      A confirmation will be sent to <strong>${order.customer.email}</strong>
    </p>
    <button class="btn btn-dark" id="continueShoppingBtn">Continue Shopping</button>`;

  $('continueShoppingBtn').addEventListener('click', () => showPage('home'));
}

// ── Cart Drawer ───────────────────────────────────────────────
function openCart() {
  $('cartOverlay').classList.add('open');
  $('cartDrawer').classList.add('open');
  document.body.style.overflow = 'hidden';
  loadCart();
}

function closeCart() {
  $('cartOverlay').classList.remove('open');
  $('cartDrawer').classList.remove('open');
  document.body.style.overflow = '';
}

$('cartToggle').addEventListener('click', openCart);
$('cartClose').addEventListener('click', closeCart);
$('cartOverlay').addEventListener('click', closeCart);

// ── Checkout modal close ──────────────────────────────────────
$('checkoutClose').addEventListener('click', closeCheckout);
$('checkoutOverlay').addEventListener('click', closeCheckout);

// ── Search ────────────────────────────────────────────────────
$('searchToggle').addEventListener('click', () => {
  $('searchBar').classList.add('open');
  $('searchInput').focus();
});
$('searchClose').addEventListener('click', () => {
  $('searchBar').classList.remove('open');
  state.search = '';
  loadProducts();
});

let searchDebounce;
$('searchInput').addEventListener('input', e => {
  clearTimeout(searchDebounce);
  state.search = e.target.value.trim();
  searchDebounce = setTimeout(() => {
    if ($('page-home').classList.contains('active')) loadProducts();
    else { showPage('home'); loadProducts(); }
  }, 350);
});

// ── Sort ──────────────────────────────────────────────────────
$('sortSelect').addEventListener('change', e => {
  state.sort = e.target.value;
  loadProducts();
});

// ── Header scroll ─────────────────────────────────────────────
window.addEventListener('scroll', () => {
  $('header').classList.toggle('scrolled', window.scrollY > 20);
});

// ── Logo & nav links ──────────────────────────────────────────
$('logoLink').addEventListener('click', e => { e.preventDefault(); showPage('home'); });
$('heroShopBtn').addEventListener('click', () => {
  $('shopSection').scrollIntoView({ behavior: 'smooth' });
});
document.querySelectorAll('.nav-link').forEach(l => {
  l.addEventListener('click', e => {
    e.preventDefault();
    if (l.dataset.page === 'home') showPage('home');
  });
});

// ── Card format input ─────────────────────────────────────────
document.addEventListener('input', e => {
  if (e.target.name === 'cardNumber') {
    let v = e.target.value.replace(/\D/g, '').slice(0, 16);
    e.target.value = v.replace(/(.{4})/g, '$1 ').trim();
  }
});

// ── Init ──────────────────────────────────────────────────────
(async function init() {
  await Promise.all([loadCategories(), loadCart()]);
  await loadProducts();
})();
