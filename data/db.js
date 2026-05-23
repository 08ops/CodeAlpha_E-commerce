const Datastore = require('@seald-io/nedb');
const bcrypt = require('bcryptjs');
const path = require('path');

const dir = path.join(__dirname, 'store');
require('fs').mkdirSync(dir, { recursive: true });

const db = {
  users:    new Datastore({ filename: path.join(dir, 'users.db'),    autoload: true }),
  products: new Datastore({ filename: path.join(dir, 'products.db'), autoload: true }),
  orders:   new Datastore({ filename: path.join(dir, 'orders.db'),   autoload: true }),
  cart:     new Datastore({ filename: path.join(dir, 'cart.db'),      autoload: true }),
};

db.users.ensureIndex({ fieldName: 'email', unique: true });
db.cart.ensureIndex({ fieldName: 'key', unique: true }); // "sessionId:productId"

// Seed products if empty
async function seed() {
  const count = await db.products.countAsync({});
  if (count > 0) return;

  const products = [
    { name:'Noir Chronograph',    category:'Watches',      price:1299, originalPrice:1599, description:'A masterwork of precision engineering. The Noir Chronograph features a 42mm case in brushed titanium, sapphire crystal glass, and a Swiss-made movement with 72-hour power reserve. Water resistant to 100m.', features:['Swiss Automatic Movement','Sapphire Crystal Glass','Titanium Case','72hr Power Reserve','100m Water Resistance'], image:'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=600&q=80', thumb:'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=80&q=60', badge:'Bestseller', stock:12, rating:4.9, reviews:128 },
    { name:'Lumière Parfum',      category:'Fragrance',    price:289,  originalPrice:null, description:'An olfactory journey through sun-drenched citrus groves and ancient cedar forests. Top notes of bergamot and pink pepper give way to a heart of iris and jasmine, settling into a base of sandalwood and amber.', features:['50ml Eau de Parfum','Hand-blown Glass Bottle','Notes: Bergamot, Iris, Sandalwood','Long-lasting Formula','Artisan Crafted'], image:'https://images.unsplash.com/photo-1592945403244-b3fbafd7f539?w=600&q=80', thumb:'https://images.unsplash.com/photo-1592945403244-b3fbafd7f539?w=80&q=60', badge:'New', stock:30, rating:4.8, reviews:94 },
    { name:'Obsidian Wallet',     category:'Leather Goods',price:185,  originalPrice:220,  description:'Hand-stitched from full-grain vegetable-tanned leather, the Obsidian Wallet develops a rich patina over time. Holds 8 cards, features a slim profile, and includes an RFID-blocking layer.', features:['Full-grain Leather','Holds 8 Cards','RFID Blocking','Slim Profile 6mm','Hand-stitched'], image:'https://images.unsplash.com/photo-1627123424574-724758594e93?w=600&q=80', thumb:'https://images.unsplash.com/photo-1627123424574-724758594e93?w=80&q=60', badge:'Sale', stock:45, rating:4.7, reviews:312 },
    { name:'Aurora Pendant',      category:'Jewelry',      price:450,  originalPrice:null, description:'Inspired by the Northern Lights, each Aurora Pendant is unique. Set in 18k white gold with a hand-selected labradorite stone, capturing an otherworldly play of color in every piece.', features:['18k White Gold','Hand-selected Labradorite','45cm Gold Chain','Certificate of Authenticity','Gift Box Included'], image:'https://images.unsplash.com/photo-1599643478518-a784e5dc4c8f?w=600&q=80', thumb:'https://images.unsplash.com/photo-1599643478518-a784e5dc4c8f?w=80&q=60', badge:'Limited', stock:8, rating:5.0, reviews:67 },
    { name:'Meridian Sunglasses', category:'Eyewear',      price:340,  originalPrice:null, description:'Architect-inspired frames crafted from hand-polished acetate. The Meridian features custom polarized lenses with 100% UV400 protection and a spring-hinge mechanism for perfect fit.', features:['Hand-polished Acetate','Polarized Lenses','UV400 Protection','Spring Hinge','Comes with Case & Cloth'], image:'https://images.unsplash.com/photo-1511499767150-a48a237f0083?w=600&q=80', thumb:'https://images.unsplash.com/photo-1511499767150-a48a237f0083?w=80&q=60', badge:null, stock:20, rating:4.6, reviews:201 },
    { name:'Velours Cashmere Scarf',category:'Accessories',price:195,  originalPrice:240,  description:'Woven from Grade-A Mongolian cashmere, this oversized scarf is feather-light yet remarkably warm. The subtle herringbone weave adds quiet luxury to any ensemble.', features:['100% Grade-A Cashmere','200cm × 70cm','Herringbone Weave','Dry Clean Only','Presented in Gift Box'], image:'https://images.unsplash.com/photo-1601924994987-69e26d50dc26?w=600&q=80', thumb:'https://images.unsplash.com/photo-1601924994987-69e26d50dc26?w=80&q=60', badge:'Sale', stock:18, rating:4.8, reviews:156 },
    { name:'Onyx Leather Belt',   category:'Leather Goods',price:120,  originalPrice:null, description:'Cut from a single piece of full-grain Italian leather and finished with a solid brass buckle. Ages beautifully to develop a unique character over years of wear.', features:['Full-grain Italian Leather','Solid Brass Buckle','Width: 35mm','Sizes: 30"–42"','Handcrafted in Florence'], image:'https://images.unsplash.com/photo-1624222247344-550fb60fe8ff?w=600&q=80', thumb:'https://images.unsplash.com/photo-1624222247344-550fb60fe8ff?w=80&q=60', badge:null, stock:35, rating:4.5, reviews:88 },
    { name:'Ceramic Diffuser',    category:'Home',         price:165,  originalPrice:null, description:'Hand-thrown from stoneware clay and finished in a matte ash glaze. Pairs with our signature reed diffuser oils to fill any room with lasting, subtle fragrance.', features:['Hand-thrown Stoneware','Matte Ash Glaze','250ml Capacity','Includes 8 Reeds','Dishwasher Safe Base'], image:'https://images.unsplash.com/photo-1603006905003-be475563bc59?w=600&q=80', thumb:'https://images.unsplash.com/photo-1603006905003-be475563bc59?w=80&q=60', badge:'New', stock:22, rating:4.7, reviews:43 },
  ];

  await db.products.insertAsync(products);
  console.log('✓ Seeded', products.length, 'products');
}

seed();
module.exports = db;
