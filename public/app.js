/* ── State ───────────────────────────────────────────────────── */
const S = {
  user: null,
  cart: { items: [], count: 0, subtotal: 0, tax: 0, shipping: 0, total: 0 },
  activeCategory: 'All',
  sort: '',
  search: '',
};

/* ── Utils ───────────────────────────────────────────────────── */
const el = id => document.getElementById(id);
const fmt = n => '$' + (+n).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const stars = r => '<span class="stars">' + '★'.repeat(Math.floor(r)) + (r % 1 >= .5 ? '½' : '') + '</span>';

function badgeClass(b) {
  return ({ New:'badge-new', Sale:'badge-sale', Bestseller:'badge-bestseller', Limited:'badge-limited' })[b] || 'badge-new';
}

let _toastTimer;
function toast(msg) {
  const t = el('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(_toastTimer); _toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
}

/* ── API ─────────────────────────────────────────────────────── */
async function api(path, opts = {}) {
  const res = await fetch(path, { headers: { 'Content-Type': 'application/json' }, ...opts });
  return res.json();
}

/* ── Routing ─────────────────────────────────────────────────── */
function showPage(id) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  const page = el('page-' + id);
  if (page) { page.classList.add('active'); window.scrollTo({ top: 0, behavior: 'smooth' }); }
}

/* ── Auth UI ─────────────────────────────────────────────────── */
function updateAuthUI() {
  const btn = el('authBtn');
  const ordersLink = el('ordersNavLink');
  if (S.user) {
    btn.title = S.user.name;
    btn.innerHTML = `<svg viewBox="0 0 24 24" fill="currentColor" style="width:19px;height:19px"><circle cx="12" cy="7" r="4"/><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/></svg>`;
    el('userMenuName').textContent = S.user.name;
    el('userMenuEmail').textContent = S.user.email;
    ordersLink.style.display = 'block';
  } else {
    btn.title = 'Sign In';
    btn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" style="width:19px;height:19px"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`;
    ordersLink.style.display = 'none';
  }
}

function openAuthModal(tab = 'login') {
  closeCart();
  el('loginForm').style.display = tab === 'login' ? 'flex' : 'none';
  el('registerForm').style.display = tab === 'register' ? 'flex' : 'none';
  el('authTitle').textContent = tab === 'login' ? 'Sign In' : 'Create Account';
  el('loginError').textContent = '';
  el('registerError').textContent = '';
  el('authOverlay').classList.add('open');
  el('authModal').classList.add('open');
  document.body.style.overflow = 'hidden';
}

function closeAuthModal() {
  el('authOverlay').classList.remove('open');
  el('authModal').classList.remove('open');
  document.body.style.overflow = '';
}

// Switch tabs
el('toRegister').addEventListener('click', () => {
  el('authTitle').textContent = 'Create Account';
  el('loginForm').style.display = 'none';
  el('registerForm').style.display = 'flex';
  el('loginError').textContent = '';
});
el('toLogin').addEventListener('click', () => {
  el('authTitle').textContent = 'Sign In';
  el('registerForm').style.display = 'none';
  el('loginForm').style.display = 'flex';
  el('registerError').textContent = '';
});

// Login submit
el('loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  const fd = new FormData(e.target);
  const btn = e.target.querySelector('button[type=submit]');
  btn.disabled = true; btn.textContent = 'Signing in…';
  const res = await api('/api/auth/login', { method: 'POST', body: JSON.stringify(Object.fromEntries(fd)) });
  btn.disabled = false; btn.textContent = 'Sign In';
  if (res.error) { el('loginError').textContent = res.error; return; }
  S.user = res.user;
  updateAuthUI();
  closeAuthModal();
  await loadCart();
  toast(`Welcome back, ${res.user.name.split(' ')[0]}!`);
});

// Register submit
el('registerForm').addEventListener('submit', async e => {
  e.preventDefault();
  const fd = new FormData(e.target);
  const btn = e.target.querySelector('button[type=submit]');
  btn.disabled = true; btn.textContent = 'Creating account…';
  const res = await api('/api/auth/register', { method: 'POST', body: JSON.stringify(Object.fromEntries(fd)) });
  btn.disabled = false; btn.textContent = 'Create Account';
  if (res.error) { el('registerError').textContent = res.error; return; }
  S.user = res.user;
  updateAuthUI();
  closeAuthModal();
  await loadCart();
  toast(`Welcome, ${res.user.name.split(' ')[0]}! Account created.`);
});

// Auth button: open menu if logged in, modal if not
el('authBtn').addEventListener('click', e => {
  e.stopPropagation();
  if (S.user) {
    el('userMenu').classList.toggle('open');
  } else {
    openAuthModal('login');
  }
});
document.addEventListener('click', () => el('userMenu').classList.remove('open'));
el('userMenu').addEventListener('click', e => e.stopPropagation());
el('authOverlay').addEventListener('click', closeAuthModal);
el('authClose').addEventListener('click', closeAuthModal);

// Logout
el('logoutBtn').addEventListener('click', async () => {
  await api('/api/auth/logout', { method: 'POST' });
  S.user = null; updateAuthUI();
  el('userMenu').classList.remove('open');
  await loadCart();
  toast('Signed out');
  showPage('home');
});

// My orders
el('myOrdersBtn').addEventListener('click', () => {
  el('userMenu').classList.remove('open');
  loadOrders();
  showPage('orders');
});
el('ordersNavLink').addEventListener('click', e => {
  e.preventDefault();
  loadOrders();
  showPage('orders');
});

/* ── Products ─────────────────────────────────────────────────── */
async function loadCategories() {
  const cats = await api('/api/categories');
  const wrap = el('categoryFilter');
  wrap.innerHTML = cats.map(c =>
    `<button class="cat-btn ${c === S.activeCategory ? 'active' : ''}" data-cat="${c}">${c}</button>`
  ).join('');
  wrap.querySelectorAll('.cat-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      S.activeCategory = btn.dataset.cat;
      wrap.querySelectorAll('.cat-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      loadProducts();
    });
  });
}

async function loadProducts() {
  const grid = el('productGrid');
  grid.innerHTML = Array(8).fill(`<div class="skel" style="height:340px;border-radius:4px"></div>`).join('');
  const params = new URLSearchParams();
  if (S.activeCategory !== 'All') params.set('category', S.activeCategory);
  if (S.sort) params.set('sort', S.sort);
  if (S.search) params.set('search', S.search);
  const products = await api('/api/products?' + params);

  if (!products.length) {
    grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:4rem;color:var(--ink-soft)">
      <p style="font-family:var(--serif);font-size:1.5rem;font-style:italic">Nothing found</p>
      <p style="font-size:.72rem;margin-top:.5rem;letter-spacing:.1em;text-transform:uppercase">Try a different filter</p>
    </div>`;
    return;
  }

  grid.innerHTML = products.map(p => `
    <div class="product-card" data-id="${p.id}">
      <div class="product-card-img">
        ${p.badge ? `<span class="product-badge ${badgeClass(p.badge)}">${p.badge}</span>` : ''}
        <img src="${p.image}" alt="${p.name}" loading="lazy" onerror="this.parentElement.style.background='var(--cream-dark)'"/>
      </div>
      <div class="product-card-body">
        <p class="product-category">${p.category}</p>
        <h3 class="product-name">${p.name}</h3>
        <div class="product-rating">${stars(p.rating)} <span>${p.rating} (${p.reviews})</span></div>
        <div class="product-footer">
          <div class="price-wrap">
            <span class="product-price">${fmt(p.price)}</span>
            ${p.original_price ? `<span class="product-original">${fmt(p.original_price)}</span>` : ''}
          </div>
          <button class="add-btn" data-id="${p.id}">Add</button>
        </div>
      </div>
    </div>`).join('');

  grid.querySelectorAll('.product-card').forEach(card => {
    card.addEventListener('click', e => {
      if (!e.target.classList.contains('add-btn')) loadProductDetail(card.dataset.id);
    });
  });
  grid.querySelectorAll('.add-btn').forEach(btn => {
    btn.addEventListener('click', async e => {
      e.stopPropagation();
      btn.disabled = true; btn.textContent = '✓';
      await addToCart(btn.dataset.id, 1);
      setTimeout(() => { btn.disabled = false; btn.textContent = 'Add'; }, 1000);
    });
  });
}

/* ── Product Detail ───────────────────────────────────────────── */
async function loadProductDetail(id) {
  showPage('product');
  const wrap = el('productDetail');
  wrap.innerHTML = `<div class="back-btn" style="pointer-events:none;color:var(--ink-faint)">Back</div>
    <div class="detail-grid">
      <div class="skel" style="aspect-ratio:1;border-radius:4px"></div>
      <div>
        <div class="skel" style="height:44px;margin-bottom:1rem"></div>
        <div class="skel" style="height:20px;margin-bottom:.5rem"></div>
        <div class="skel" style="height:20px;width:60%"></div>
      </div>
    </div>`;

  const p = await api('/api/products/' + id);
  let qty = 1;

  wrap.innerHTML = `
    <button class="back-btn" id="backBtn">Back to Collection</button>
    <div class="detail-grid">
      <div class="detail-img">
        <img src="${p.image}" alt="${p.name}" onerror="this.parentElement.style.background='var(--cream-dark)'"/>
      </div>
      <div>
        <p class="detail-category">${p.category}</p>
        <h1 class="detail-name">${p.name}</h1>
        <div class="detail-rating">${stars(p.rating)} <span>${p.rating} out of 5 &mdash; ${p.reviews} reviews</span></div>
        <p class="detail-desc">${p.description}</p>
        <ul class="detail-features">
          ${p.features.map(f => `<li>${f}</li>`).join('')}
        </ul>
        <div class="detail-price-row">
          <span class="detail-price">${fmt(p.price)}</span>
          ${p.original_price ? `<span class="detail-original">${fmt(p.original_price)}</span>` : ''}
        </div>
        <p class="detail-stock">✓ In Stock — ${p.stock} remaining</p>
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

  el('backBtn').addEventListener('click', () => showPage('home'));
  el('qtyMinus').addEventListener('click', () => { if (qty > 1) { qty--; el('qtyVal').textContent = qty; } });
  el('qtyPlus').addEventListener('click', () => { if (qty < p.stock) { qty++; el('qtyVal').textContent = qty; } });
  el('detailAddBtn').addEventListener('click', async () => {
    const btn = el('detailAddBtn');
    btn.disabled = true; btn.textContent = 'Adding…';
    await addToCart(id, qty);
    btn.textContent = '✓ Added to Cart';
    setTimeout(() => { btn.disabled = false; btn.textContent = 'Add to Cart'; }, 1800);
  });
}

/* ── Cart ─────────────────────────────────────────────────────── */
async function loadCart() {
  S.cart = await api('/api/cart');
  renderCart();
  const c = el('cartCount');
  c.textContent = S.cart.count;
  c.style.display = S.cart.count > 0 ? 'flex' : 'none';
}

function renderCart() {
  const body = el('cartBody'), footer = el('cartFooter');
  const { items, subtotal, tax, shipping, total } = S.cart;

  if (!items || !items.length) {
    body.innerHTML = `<div class="cart-empty">
      <span class="cart-empty-icon">🛍</span>
      <p>Your cart is empty</p>
      <p style="font-size:.68rem;color:var(--ink-faint);margin-top:.25rem">Browse the collection</p>
    </div>`;
    footer.style.display = 'none';
    return;
  }

  body.innerHTML = items.map(i => `
    <div class="cart-item" data-pid="${i.product_id}">
      <div class="cart-thumb">
        <img src="${i.thumb || i.image}" alt="${i.name}" onerror="this.style.display='none'"/>
      </div>
      <div>
        <p class="cart-item-name">${i.name}</p>
        <p class="cart-item-cat">${i.category}</p>
        <div class="cart-controls">
          <div class="cart-qty">
            <button class="cq-btn" data-pid="${i.product_id}" data-action="dec">−</button>
            <span>${i.quantity}</span>
            <button class="cq-btn" data-pid="${i.product_id}" data-action="inc">+</button>
          </div>
          <span class="cart-price">${fmt(i.price * i.quantity)}</span>
        </div>
        <button class="cart-remove" data-pid="${i.product_id}">Remove</button>
      </div>
    </div>`).join('');

  footer.style.display = 'block';
  footer.innerHTML = `
    ${subtotal > 500 ? '<p class="free-ship">✓ Free shipping on this order</p>' : ''}
    <div class="cart-totals">
      <div class="total-row"><span>Subtotal</span><span>${fmt(subtotal)}</span></div>
      <div class="total-row"><span>Shipping</span><span>${shipping === 0 ? 'Free' : fmt(shipping)}</span></div>
      <div class="total-row"><span>Tax (8%)</span><span>${fmt(tax)}</span></div>
      <div class="total-row final"><span>Total</span><span>${fmt(total)}</span></div>
    </div>
    <button class="btn btn-dark btn-full" id="checkoutBtn">Proceed to Checkout</button>`;

  body.querySelectorAll('.cq-btn').forEach(btn => {
    btn.addEventListener('click', async () => {
      const item = S.cart.items.find(i => i.product_id == btn.dataset.pid);
      if (!item) return;
      const newQty = item.quantity + (btn.dataset.action === 'inc' ? 1 : -1);
      await api(`/api/cart/${btn.dataset.pid}`, { method: 'PUT', body: JSON.stringify({ quantity: newQty }) });
      await loadCart();
    });
  });
  body.querySelectorAll('.cart-remove').forEach(btn => {
    btn.addEventListener('click', async () => {
      await api(`/api/cart/${btn.dataset.pid}`, { method: 'DELETE' });
      toast('Item removed');
      await loadCart();
    });
  });

  const cb = el('checkoutBtn');
  if (cb) cb.addEventListener('click', openCheckout);
}

async function addToCart(productId, quantity = 1) {
  await api('/api/cart', { method: 'POST', body: JSON.stringify({ productId, quantity }) });
  await loadCart();
  toast('Added to cart');
}

/* ── Checkout ─────────────────────────────────────────────────── */
function openCheckout() {
  if (!S.user) {
    closeCart();
    openAuthModal('login');
    toast('Please sign in to checkout');
    return;
  }

  // Pre-fill name & email
  el('checkoutName').value = S.user.name || '';
  el('checkoutEmail').value = S.user.email || '';

  // Build summary
  const { items, subtotal, tax, shipping, total } = S.cart;
  el('checkoutSummary').innerHTML = `
    ${items.map(i => `
      <div class="checkout-summary-item">
        <div class="checkout-thumb">
          <img src="${i.thumb || i.image}" alt="${i.name}" onerror="this.style.display='none'"/>
        </div>
        <span class="checkout-item-name">${i.name} × ${i.quantity}</span>
        <span class="checkout-item-price">${fmt(i.price * i.quantity)}</span>
      </div>`).join('')}
    <div class="total-row" style="margin-top:.5rem"><span>Subtotal</span><span>${fmt(subtotal)}</span></div>
    <div class="total-row"><span>Shipping</span><span>${shipping === 0 ? 'Free' : fmt(shipping)}</span></div>
    <div class="total-row"><span>Tax</span><span>${fmt(tax)}</span></div>
    <div class="total-row final"><span>Total</span><span>${fmt(total)}</span></div>`;

  el('checkoutError').textContent = '';
  closeCart();
  el('checkoutOverlay').classList.add('open');
  el('checkoutModal').classList.add('open');
  document.body.style.overflow = 'hidden';
}

function closeCheckout() {
  el('checkoutOverlay').classList.remove('open');
  el('checkoutModal').classList.remove('open');
  document.body.style.overflow = '';
}

el('checkoutClose').addEventListener('click', closeCheckout);
el('checkoutOverlay').addEventListener('click', closeCheckout);

el('checkoutForm').addEventListener('submit', async e => {
  e.preventDefault();
  const btn = el('placeOrderBtn');
  btn.disabled = true; btn.textContent = 'Processing…';
  el('checkoutError').textContent = '';

  const body = Object.fromEntries(new FormData(e.target));
  const res = await api('/api/orders', { method: 'POST', body: JSON.stringify(body) });

  btn.disabled = false; btn.textContent = 'Place Order';
  if (res.error) { el('checkoutError').textContent = res.error; return; }

  closeCheckout();
  await loadCart();
  showConfirmation(res.order);
});

/* ── Confirmation ─────────────────────────────────────────────── */
function showConfirmation(order) {
  showPage('confirmation');
  el('confirmationContent').innerHTML = `
    <div class="confirmation">
      <div class="conf-check">✓</div>
      <h1>Order Confirmed</h1>
      <p class="conf-sub">Thank you, ${order.name.split(' ')[0]}. We'll be in touch.</p>
      <div class="conf-ref">Order #${order.ref}</div>
      <div class="conf-items">
        ${order.items.map(i => `
          <div class="conf-item">
            <div class="conf-item-thumb">
              <img src="${i.thumb || i.image}" alt="${i.name}" onerror="this.style.display='none'"/>
            </div>
            <span class="conf-item-name">${i.name} × ${i.quantity}</span>
            <span>${fmt(i.price * i.quantity)}</span>
          </div>`).join('')}
        <div class="conf-total"><span>Total Charged</span><span>${fmt(order.total)}</span></div>
      </div>
      <p style="font-size:.72rem;color:var(--ink-soft);margin-bottom:2rem">
        Confirmation sent to <strong>${order.email}</strong>
      </p>
      <button class="btn btn-dark" id="continueBtn">Continue Shopping</button>
    </div>`;
  el('continueBtn').addEventListener('click', () => showPage('home'));
}

/* ── Orders Page ──────────────────────────────────────────────── */
async function loadOrders() {
  const list = el('ordersList');
  list.innerHTML = `<div class="skel" style="height:120px;margin-bottom:1rem;border-radius:4px"></div>`.repeat(3);
  const orders = await api('/api/orders');

  if (!orders.length) {
    list.innerHTML = `<div class="orders-empty">
      <p>No orders yet</p>
      <span style="font-size:.72rem;letter-spacing:.1em;text-transform:uppercase">Your order history will appear here</span>
    </div>`;
    return;
  }

  list.innerHTML = orders.map(o => `
    <div class="order-card">
      <div class="order-card-header">
        <div>
          <p class="order-ref">Order #${o.order_ref}</p>
          <p class="order-date">${new Date(o.created_at).toLocaleDateString('en-GB', { day:'numeric', month:'long', year:'numeric' })}</p>
        </div>
        <span class="order-status">${o.status}</span>
      </div>
      <div class="order-items-preview">
        ${o.items.map(i => `
          <div class="order-item-thumb" title="${i.name}">
            <img src="${i.image}" alt="${i.name}" style="width:100%;height:100%;object-fit:cover" onerror="this.style.display='none'"/>
          </div>`).join('')}
      </div>
      <p class="order-total">${fmt(o.total)}</p>
    </div>`).join('');
}

/* ── Cart Drawer ──────────────────────────────────────────────── */
function openCart() {
  el('cartOverlay').classList.add('open');
  el('cartDrawer').classList.add('open');
  document.body.style.overflow = 'hidden';
  loadCart();
}
function closeCart() {
  el('cartOverlay').classList.remove('open');
  el('cartDrawer').classList.remove('open');
  document.body.style.overflow = '';
}
el('cartToggle').addEventListener('click', openCart);
el('cartClose').addEventListener('click', closeCart);
el('cartOverlay').addEventListener('click', closeCart);

/* ── Search ───────────────────────────────────────────────────── */
el('searchToggle').addEventListener('click', () => { el('searchBar').classList.add('open'); el('searchInput').focus(); });
el('searchClose').addEventListener('click', () => {
  el('searchBar').classList.remove('open');
  S.search = ''; loadProducts();
});
let _searchTimer;
el('searchInput').addEventListener('input', e => {
  clearTimeout(_searchTimer);
  S.search = e.target.value.trim();
  _searchTimer = setTimeout(() => {
    if (!el('page-home').classList.contains('active')) showPage('home');
    loadProducts();
  }, 320);
});

/* ── Sort ─────────────────────────────────────────────────────── */
el('sortSelect').addEventListener('change', e => { S.sort = e.target.value; loadProducts(); });

/* ── Nav ──────────────────────────────────────────────────────── */
el('logoLink').addEventListener('click', e => { e.preventDefault(); showPage('home'); });
el('heroShopBtn').addEventListener('click', () => el('shopSection').scrollIntoView({ behavior: 'smooth' }));
document.querySelector('.nav-link[data-page=home]').addEventListener('click', e => { e.preventDefault(); showPage('home'); });

/* ── Header scroll ────────────────────────────────────────────── */
window.addEventListener('scroll', () => el('header').classList.toggle('scrolled', scrollY > 20));

/* ── Card format ──────────────────────────────────────────────── */
document.addEventListener('input', e => {
  if (e.target.name === 'cardNumber') {
    let v = e.target.value.replace(/\D/g,'').slice(0,16);
    e.target.value = v.replace(/(.{4})/g,'$1 ').trim();
  }
});

/* ── Init ─────────────────────────────────────────────────────── */
(async () => {
  const { user } = await api('/api/auth/me');
  S.user = user;
  updateAuthUI();
  await loadCategories();
  await loadCart();
  await loadProducts();
})();
