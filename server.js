const express = require('express');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const path = require('path');
const db = require('./data/db');

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));
app.use(session({
  secret: 'luxe-shop-2024-secret',
  resave: false,
  saveUninitialized: true,
  cookie: { maxAge: 7 * 24 * 60 * 60 * 1000 }
}));

const getSid = req => req.session.id;

function cartTotals(items) {
  const subtotal = items.reduce((s, i) => s + i.price * i.quantity, 0);
  const tax = subtotal * 0.08;
  const shipping = subtotal > 500 ? 0 : 15;
  return { subtotal, tax, shipping, total: subtotal + tax + shipping };
}

// ── AUTH ─────────────────────────────────────────────────────
app.post('/api/auth/register', async (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password) return res.status(400).json({ error: 'All fields are required' });
  if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters' });
  try {
    const hash = bcrypt.hashSync(password, 10);
    const user = await db.users.insertAsync({ name, email, password: hash, createdAt: new Date() });
    // Merge guest cart
    const sid = getSid(req);
    await db.cart.updateAsync({ sessionId: sid, userId: null }, { $set: { userId: user._id } }, { multi: true });
    req.session.userId = user._id;
    req.session.userName = name;
    res.json({ success: true, user: { id: user._id, name, email } });
  } catch(e) {
    if (e.errorType === 'uniqueViolated') return res.status(409).json({ error: 'An account with this email already exists' });
    res.status(500).json({ error: 'Registration failed' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ error: 'Email and password required' });
  const user = await db.users.findOneAsync({ email });
  if (!user || !bcrypt.compareSync(password, user.password))
    return res.status(401).json({ error: 'Invalid email or password' });

  // Merge guest cart
  const sid = getSid(req);
  const guestItems = await db.cart.findAsync({ sessionId: sid, userId: null });
  for (const item of guestItems) {
    const existing = await db.cart.findOneAsync({ userId: user._id, productId: item.productId });
    if (existing) {
      await db.cart.updateAsync({ _id: existing._id }, { $inc: { quantity: item.quantity } });
      await db.cart.removeAsync({ _id: item._id });
    } else {
      await db.cart.updateAsync({ _id: item._id }, { $set: { userId: user._id } });
    }
  }

  req.session.userId = user._id;
  req.session.userName = user.name;
  res.json({ success: true, user: { id: user._id, name: user.name, email: user.email } });
});

app.post('/api/auth/logout', (req, res) => req.session.destroy(() => res.json({ success: true })));

app.get('/api/auth/me', async (req, res) => {
  if (!req.session.userId) return res.json({ user: null });
  const user = await db.users.findOneAsync({ _id: req.session.userId });
  if (!user) return res.json({ user: null });
  res.json({ user: { id: user._id, name: user.name, email: user.email } });
});

// ── PRODUCTS ─────────────────────────────────────────────────
app.get('/api/products', async (req, res) => {
  const { category, sort, search } = req.query;
  let query = {};
  if (category && category !== 'All') query.category = category;
  if (search) query.name = new RegExp(search, 'i');
  let products = await db.products.findAsync(query);
  if (sort === 'price-asc')  products.sort((a,b) => a.price - b.price);
  if (sort === 'price-desc') products.sort((a,b) => b.price - a.price);
  if (sort === 'rating')     products.sort((a,b) => b.rating - a.rating);
  res.json(products);
});

app.get('/api/products/:id', async (req, res) => {
  const p = await db.products.findOneAsync({ _id: req.params.id });
  if (!p) return res.status(404).json({ error: 'Product not found' });
  res.json(p);
});

app.get('/api/categories', async (req, res) => {
  const products = await db.products.findAsync({});
  const cats = ['All', ...new Set(products.map(p => p.category).sort())];
  res.json(cats);
});

// ── CART ─────────────────────────────────────────────────────
async function getCartItems(req) {
  const sid = getSid(req);
  const uid = req.session.userId || null;
  const query = uid ? { userId: uid } : { sessionId: sid, userId: null };
  const items = await db.cart.findAsync(query);
  return Promise.all(items.map(async i => {
    const p = await db.products.findOneAsync({ _id: i.productId });
    return p ? { ...i, name: p.name, price: p.price, image: p.image, thumb: p.thumb, category: p.category, stock: p.stock } : null;
  })).then(r => r.filter(Boolean));
}

app.get('/api/cart', async (req, res) => {
  const items = await getCartItems(req);
  const totals = cartTotals(items);
  res.json({ items, count: items.reduce((s,i) => s+i.quantity,0), ...totals });
});

app.post('/api/cart', async (req, res) => {
  const { productId, quantity = 1 } = req.body;
  const product = await db.products.findOneAsync({ _id: productId });
  if (!product) return res.status(404).json({ error: 'Product not found' });
  const sid = getSid(req);
  const uid = req.session.userId || null;
  const key = `${uid || sid}:${productId}`;
  const existing = await db.cart.findOneAsync({ key });
  if (existing) {
    await db.cart.updateAsync({ key }, { $inc: { quantity } });
  } else {
    await db.cart.insertAsync({ key, sessionId: sid, userId: uid, productId, quantity });
  }
  const items = await getCartItems(req);
  res.json({ success: true, count: items.reduce((s,i)=>s+i.quantity,0) });
});

app.put('/api/cart/:productId', async (req, res) => {
  const { quantity } = req.body;
  const sid = getSid(req);
  const uid = req.session.userId || null;
  const key = `${uid || sid}:${req.params.productId}`;
  if (quantity <= 0) await db.cart.removeAsync({ key });
  else await db.cart.updateAsync({ key }, { $set: { quantity } });
  res.json({ success: true });
});

app.delete('/api/cart/:productId', async (req, res) => {
  const sid = getSid(req);
  const uid = req.session.userId || null;
  const key = `${uid || sid}:${req.params.productId}`;
  await db.cart.removeAsync({ key });
  res.json({ success: true });
});

// ── ORDERS ───────────────────────────────────────────────────
app.post('/api/orders', async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Please log in to place an order' });
  const items = await getCartItems(req);
  if (!items.length) return res.status(400).json({ error: 'Your cart is empty' });
  const { name, email, address, city, zip, country } = req.body;
  if (!name || !email || !address) return res.status(400).json({ error: 'Please fill in all required fields' });

  const totals = cartTotals(items);
  const ref = uuidv4().slice(0,8).toUpperCase();
  const orderItems = items.map(i => ({ productId: i.productId, name: i.name, price: i.price, image: i.thumb || i.image, quantity: i.quantity }));

  const order = await db.orders.insertAsync({
    ref, userId: req.session.userId, status: 'confirmed',
    ...totals, name, email, address, city, zip, country,
    items: orderItems, createdAt: new Date()
  });

  // Deduct stock
  for (const i of items) await db.products.updateAsync({ _id: i.productId }, { $inc: { stock: -i.quantity } });

  // Clear cart
  await db.cart.removeAsync({ userId: req.session.userId }, { multi: true });

  res.json({ success: true, order: { ...order, ref, name, email, items: orderItems, ...totals } });
});

app.get('/api/orders', async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not logged in' });
  const orders = await db.orders.findAsync({ userId: req.session.userId }).sort({ createdAt: -1 });
  res.json(orders);
});

// ── SPA fallback ─────────────────────────────────────────────
app.get('*', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`\n✨  LUXE Shop → http://localhost:${PORT}\n`));
