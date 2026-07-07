require('dotenv').config();

const express = require('express');
const mysql = require('mysql2');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

const JWT_SECRET = process.env.JWT_SECRET;

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(__dirname));

const db = mysql.createConnection({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME
});

db.connect(err => {
  if (err) console.log('❌ DB Error:', err.message);
  else console.log('✅ MySQL Connected!');
});

// ── PRODUCTS ──
app.get('/api/products', (req, res) => {
  db.query('SELECT * FROM products', (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

app.post('/api/products', (req, res) => {
  const { name, qty, supplier } = req.body;
  db.query('INSERT INTO products (name, quantity, supplier) VALUES (?, ?, ?)',
    [name, qty, supplier], (err, result) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ id: result.insertId });
    });
});

app.delete('/api/products/:id', (req, res) => {
  db.query('DELETE FROM products WHERE id = ?', [req.params.id], (err) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ message: 'Deleted' });
  });
});

// ── ORDERS ──
app.get('/api/orders', (req, res) => {
  db.query('SELECT * FROM orders', (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

app.post('/api/orders', (req, res) => {
  const { product, qty, status } = req.body;

  // Step 1 — Insert the order
  db.query('INSERT INTO orders (product_name, quantity, status) VALUES (?, ?, ?)',
    [product, qty, status], (err, result) => {
      if (err) return res.status(500).json({ error: err.message });

      const orderId = result.insertId;

      // Step 2 — Get total ordered quantity for this product
      db.query(
        'SELECT SUM(quantity) as totalOrdered FROM orders WHERE product_name = ?',
        [product], (err2, orderRows) => {
          if (err2) return res.json({ id: orderId });

          const totalOrdered = orderRows[0].totalOrdered || 0;

          // Step 3 — Get the product stock
          db.query(
            'SELECT * FROM products WHERE name = ?',
            [product], (err3, productRows) => {
              if (err3) return res.json({ id: orderId });

              if (productRows.length === 0) {
                // Product not in inventory at all
                return res.json({
                  id: orderId,
                  warning: `"${product}" not found in inventory.`,
                  stockStatus: 'unknown'
                });
              }

              const stock = productRows[0].quantity;
              const remaining = stock - totalOrdered;
              const percentUsed = Math.round((totalOrdered / stock) * 100);

              let stockStatus = 'ok';
              if (remaining <= 0) stockStatus = 'out';
              else if (remaining < 20) stockStatus = 'critical';
              else if (percentUsed >= 80) stockStatus = 'low';

              res.json({
                id: orderId,
                productName: product,
                stock: stock,
                totalOrdered: totalOrdered,
                remaining: remaining,
                percentUsed: percentUsed,
                stockStatus: stockStatus
              });
            }
          );
        }
      );
    }
  );
});

// ── STOCK STATUS API ──
// Returns live stock status for all products vs their total orders
app.get('/api/stock-status', (req, res) => {
  db.query('SELECT * FROM products', (err, products) => {
    if (err) return res.status(500).json({ error: err.message });

    db.query(
      'SELECT product_name, SUM(quantity) as totalOrdered FROM orders GROUP BY product_name',
      (err2, orderSums) => {
        if (err2) return res.status(500).json({ error: err2.message });

        // Build order map
        const orderMap = {};
        orderSums.forEach(o => { orderMap[o.product_name] = o.totalOrdered; });

        // Calculate status for each product
        const result = products.map(p => {
          const totalOrdered = orderMap[p.name] || 0;
          const remaining = p.quantity - totalOrdered;
          const percentUsed = p.quantity > 0 ? Math.round((totalOrdered / p.quantity) * 100) : 0;

          let stockStatus = 'ok';
          if (remaining <= 0) stockStatus = 'out';
          else if (remaining < 20) stockStatus = 'critical';
          else if (percentUsed >= 80) stockStatus = 'low';

          return {
            ...p,
            totalOrdered,
            remaining,
            percentUsed,
            stockStatus
          };
        });

        res.json(result);
      }
    );
  });
});

// ── SUPPLIERS ──
app.get('/api/suppliers', (req, res) => {
  db.query('SELECT * FROM suppliers', (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

app.post('/api/suppliers', (req, res) => {
  const { name, email, phone, product_supplied } = req.body;
  db.query('INSERT INTO suppliers (name, email, phone, product_supplied) VALUES (?, ?, ?, ?)',
    [name, email, phone, product_supplied], (err, result) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ id: result.insertId });
    });
});

app.get('/api/test', (req, res) => {
  db.query('SELECT 1+1 AS result', (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ message: 'Database connected!', rows });
  });
});

// ── AUTH: REGISTER ──
app.post('/api/auth/register', (req, res) => {
  const { email, password } = req.body;
  if (!email || !password)
    return res.status(400).json({ message: 'Email and password required' });

  bcrypt.hash(password, 10, (err, hash) => {
    if (err) return res.status(500).json({ error: err.message });

    db.query(
      'INSERT INTO users (email, password) VALUES (?, ?)',
      [email, hash],
      (err2, result) => {
        if (err2) {
          if (err2.code === 'ER_DUP_ENTRY')
            return res.status(409).json({ message: 'Email already registered' });
          return res.status(500).json({ error: err2.message });
        }
        res.json({ id: result.insertId, email });
      }
    );
  });
});

// ── AUTH: LOGIN ──
app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body;
  if (!email || !password)
    return res.status(400).json({ message: 'Email and password required' });

  db.query('SELECT * FROM users WHERE email = ?', [email], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    if (rows.length === 0)
      return res.status(401).json({ message: 'Invalid email or password' });

    const user = rows[0];

    bcrypt.compare(password, user.password, (err2, match) => {
      if (err2) return res.status(500).json({ error: err2.message });
      if (!match)
        return res.status(401).json({ message: 'Invalid email or password' });

      const token = jwt.sign(
        { id: user.id, email: user.email },
        JWT_SECRET,
        { expiresIn: '8h' }
      );

      res.json({ success: true, token, email: user.email });
    });
  });
});

// ── AUTH MIDDLEWARE (optional — protect a route by adding `verifyToken`) ──
function verifyToken(req, res, next) {
  const header = req.headers['authorization'];
  if (!header) return res.status(403).json({ message: 'No token provided' });

  const token = header.split(' ')[1]; // expects "Bearer <token>"
  jwt.verify(token, JWT_SECRET, (err, decoded) => {
    if (err) return res.status(401).json({ message: 'Invalid or expired token' });
    req.user = decoded;
    next();
  });
}

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`🚀 Server running at http://localhost:${PORT}`));