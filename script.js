const API = 'http://localhost:3000/api';
let inventory = [];    // raw products from MySQL
let stockStatus = [];  // products enriched with order data
let suppliers = [];
let orders = [];
let charts = {};
let filterActive = false;

// ── TOAST ──
function showToast(msg, type = 'warning', ms = 5000) {
  const t = document.getElementById('toast');
  t.className = `toast toast-${type}`;
  t.innerHTML = msg;
  t.style.display = 'block';
  setTimeout(() => t.style.display = 'none', ms);
}

// ── SWITCH BETWEEN LOGIN AND REGISTER PAGES ──
function showRegister() {
  document.getElementById("loginPage").style.display = "none";
  document.getElementById("registerPage").style.display = "block";
  return false;
}

function showLogin() {
  document.getElementById("registerPage").style.display = "none";
  document.getElementById("loginPage").style.display = "block";
  return false;
}

// ── REGISTER ──
async function register() {
  const email = document.getElementById("regEmail").value.trim();
  const p = document.getElementById("regPassword").value.trim();
  const msg = document.getElementById("registerMsg");

  if (!email || !p) {
    msg.style.color = "#dc2626";
    msg.innerText = "Enter an email and password";
    return;
  }

  try {
    const res = await fetch(`${API}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email, password: p })
    });
    const data = await res.json();

    if (res.ok) {
      msg.style.color = "#059669";
      msg.innerText = "✅ Account created! Redirecting to login...";
      document.getElementById("regEmail").value = "";
      document.getElementById("regPassword").value = "";
      setTimeout(() => {
        showLogin();
        document.getElementById("email").value = email;
        document.getElementById("registerMsg").innerText = "";
      }, 1200);
    } else {
      msg.style.color = "#dc2626";
      msg.innerText = data.message || "Registration failed";
    }
  } catch (e) {
    msg.style.color = "#dc2626";
    msg.innerText = "Connection error — is the server running?";
  }
}

// ── LOGIN ──
async function login() {
  const email = document.getElementById("email").value.trim();
  const p = document.getElementById("password").value.trim();

  if (!email || !p) {
    document.getElementById("loginError").innerText = "Enter email and password";
    return;
  }

  try {
    const res = await fetch(`${API}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email, password: p })
    });
    const data = await res.json();

    if (res.ok && data.token) {
      localStorage.setItem('authToken', data.token);
      localStorage.setItem('email', data.email);
      document.getElementById("loginPage").style.display = "none";
      document.getElementById("system").style.display = "block";
      loadAll();
    } else {
      document.getElementById("loginError").innerText = data.message || "Invalid login";
    }
  } catch (e) {
    document.getElementById("loginError").innerText = "Connection error — is the server running?";
  }
}

// ── LOGOUT ──
function logout() {
  localStorage.removeItem('authToken');
  localStorage.removeItem('email');
  document.getElementById("system").style.display = "none";
  document.getElementById("loginPage").style.display = "block";
  document.getElementById("email").value = "";
  document.getElementById("password").value = "";
  document.getElementById("loginError").innerText = "";
}

// ── SHOW LOGGED-IN USER ──
function showUserInfo() {
  const email = localStorage.getItem('email') || 'User';
  const el = document.getElementById("userName");
  if (el) el.innerText = "👤 " + email;
}

// ── KEEP USER LOGGED IN ON REFRESH ──
function checkAuth() {
  if (localStorage.getItem('authToken')) {
    document.getElementById("loginPage").style.display = "none";
    document.getElementById("system").style.display = "block";
    loadAll();
  }
}
window.onload = checkAuth;

// ── LOAD ALL ──
async function loadAll() {
  showUserInfo();
  await loadStockStatus();
  await loadOrders();
  await loadSuppliers();
  updateDashboard();
}

// Load enriched stock status (products + order totals)
async function loadStockStatus() {
  try {
    const res = await fetch(`${API}/stock-status`);
    stockStatus = await res.json();
    inventory = stockStatus; // keep inventory in sync
  } catch(e) {
    stockStatus = [];
    inventory = [];
  }
}

async function loadOrders() {
  try {
    const res = await fetch(`${API}/orders`);
    const data = await res.json();
    orders = data.map(o => ({
      id: o.id,
      product: o.product_name,
      qty: o.quantity,
      status: o.status
    }));
  } catch(e) { orders = []; }
}

async function loadSuppliers() {
  try {
    const res = await fetch(`${API}/suppliers`);
    suppliers = await res.json();
  } catch(e) { suppliers = []; }
}

// ── DASHBOARD ──
function updateDashboard() {
  document.getElementById("productCount").innerText = stockStatus.length;
  document.getElementById("orderCount").innerText = orders.length;
  document.getElementById("supplierCount").innerText = suppliers.length;

  // Low stock = products where remaining stock < 20 OR usage >= 80%
  const alertItems = stockStatus.filter(p => p.stockStatus !== 'ok');
  document.getElementById("lowStockCount").innerText = alertItems.length;

  // Style the card
  const card = document.getElementById("lowStockCard");
  card.className = "card";
  if (alertItems.length > 0) {
    card.classList.add("card-danger");
    document.getElementById("lowStockHint").innerText = "⚠️ Click to view";
  } else {
    card.classList.add("card-ok");
    document.getElementById("lowStockHint").innerText = "✅ All good!";
    document.querySelector("#lowStockCard h3").innerText = "✅ Stock";
    document.querySelector("#lowStockCard h3").style.color = "#059669";
    document.querySelector("#lowStockCard p").style.color = "#059669";
  }

  if (!filterActive) renderInventory();
  renderOrders();
  renderSuppliers();
  createCharts();
}

// ── LOW STOCK CLICK ──
function showLowStock() {
  show('inventory');
  filterActive = true;
  document.getElementById("filterBanner").style.display = "block";
  renderFilteredInventory();
}

function renderFilteredInventory() {
  const alertItems = stockStatus.filter(p => p.stockStatus !== 'ok');
  const table = document.getElementById("inventoryTable");
  table.innerHTML = "";

  if (alertItems.length === 0) {
    table.innerHTML = `<tr><td colspan="9" style="text-align:center;padding:20px;color:#059669">
      ✅ All products have sufficient stock relative to orders!</td></tr>`;
    return;
  }

  alertItems.forEach(p => renderProductRow(table, p));
}

function clearFilter() {
  filterActive = false;
  document.getElementById("filterBanner").style.display = "none";
  renderInventory();
  return false;
}

// ── NAVIGATION ──
function show(id) {
  document.querySelectorAll("section").forEach(s => s.classList.remove("active"));
  document.getElementById(id).classList.add("active");
  if (id !== 'inventory') {
    filterActive = false;
    document.getElementById("filterBanner").style.display = "none";
  }
}

function toggleDark() { document.body.classList.toggle("dark"); }

// ── INVENTORY ──
function renderInventory() {
  if (filterActive) return;
  const table = document.getElementById("inventoryTable");
  table.innerHTML = "";
  stockStatus.forEach(p => renderProductRow(table, p));
}

function renderProductRow(table, p) {
  const pct = Math.min(p.percentUsed || 0, 100);
  const barColor = p.stockStatus === 'out' ? '#dc2626'
    : p.stockStatus === 'critical' ? '#f97316'
    : p.stockStatus === 'low' ? '#f59e0b'
    : '#10b981';

  const rowClass = p.stockStatus === 'out' ? 'row-out'
    : p.stockStatus === 'critical' ? 'row-critical'
    : p.stockStatus === 'low' ? 'row-low'
    : '';

  const statusLabel = p.stockStatus === 'out'
    ? '<span style="color:#dc2626;font-weight:bold">🚫 Out of Stock</span>'
    : p.stockStatus === 'critical'
      ? '<span style="color:#ea580c;font-weight:bold">🔴 Critical</span>'
      : p.stockStatus === 'low'
        ? '<span style="color:#d97706;font-weight:bold">⚠️ Low Stock</span>'
        : '<span style="color:#059669">✅ In Stock</span>';

  table.innerHTML += `
    <tr ${rowClass ? `class="${rowClass}"` : ''}>
      <td>${p.id}</td>
      <td><b>${p.name}</b></td>
      <td>${p.quantity}</td>
      <td>${p.totalOrdered || 0}</td>
      <td style="font-weight:bold;color:${barColor}">${p.remaining}</td>
      <td style="min-width:100px">
        <div class="progress-wrap">
          <div class="progress-bar" style="width:${pct}%;background:${barColor}"></div>
        </div>
        <small style="color:${barColor}">${pct}% used</small>
      </td>
      <td>${p.supplier || '—'}</td>
      <td>${statusLabel}</td>
      <td><button onclick="deleteProduct(${p.id})">Delete</button></td>
    </tr>`;
}

async function addProduct() {
  const name = document.getElementById("productName").value.trim();
  const qty = parseInt(document.getElementById("productQty").value);
  const supplier = document.getElementById("productSupplier").value.trim();
  if (!name || !qty) return alert("Please fill in product name and quantity!");
  await fetch(`${API}/products`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, qty, supplier })
  });
  document.getElementById("productName").value = "";
  document.getElementById("productQty").value = "";
  document.getElementById("productSupplier").value = "";
  filterActive = false;
  document.getElementById("filterBanner").style.display = "none";
  await loadStockStatus();
  updateDashboard();
}

async function deleteProduct(id) {
  await fetch(`${API}/products/${id}`, { method: 'DELETE' });
  await loadStockStatus();
  filterActive ? renderFilteredInventory() : updateDashboard();
}

async function scanBarcode() {
  const code = document.getElementById("barcodeInput").value;
  if (!code) return alert("Enter a barcode first!");
  await fetch(`${API}/products`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Barcode-' + code, qty: 50, supplier: 'Barcode Supplier' })
  });
  await loadStockStatus();
  updateDashboard();
}

function searchInventory() {
  if (filterActive) {
    filterActive = false;
    document.getElementById("filterBanner").style.display = "none";
    renderInventory();
  }
  const term = document.getElementById("searchProduct").value.toLowerCase();
  document.querySelectorAll("#inventoryTable tr").forEach(r => {
    r.style.display = r.innerText.toLowerCase().includes(term) ? "" : "none";
  });
}

// ── ORDERS ──
function orderTimeline(status) {
  if (status === "Pending") return "Order Created";
  if (status === "Processing") return "Processing → Packaging";
  if (status === "Delivered") return "Processing → Shipped → Delivered";
}

function renderOrders() {
  const table = document.getElementById("ordersTable");
  table.innerHTML = "";
  orders.forEach(o => {
    table.innerHTML += `
      <tr>
        <td>${o.id}</td>
        <td>${o.product}</td>
        <td>${o.qty}</td>
        <td>${o.status}</td>
        <td>${orderTimeline(o.status)}</td>
      </tr>`;
  });
}

async function createOrder() {
  const product = document.getElementById("orderProduct").value.trim();
  const qty = parseInt(document.getElementById("orderQty").value);
  const status = document.getElementById("orderStatus").value;
  if (!product || !qty) return alert("Please fill all fields!");

  const res = await fetch(`${API}/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ product, qty, status })
  });
  const data = await res.json();

  // Reload everything
  await loadStockStatus();
  await loadOrders();
  updateDashboard();

  // Show smart alert based on stock status
  if (data.warning) {
    showToast(`⚠️ Order created but <b>"${product}"</b> was not found in inventory.`, 'warning');
  } else if (data.stockStatus === 'out') {
    showToast(
      `🚫 <b>OUT OF STOCK!</b> Total orders for <b>"${data.productName}"</b> (${data.totalOrdered}) now exceed stock (${data.stock}). Remaining: <b>${data.remaining}</b>. Restock immediately!`,
      'danger', 7000
    );
  } else if (data.stockStatus === 'critical') {
    showToast(
      `🔴 <b>CRITICAL!</b> Only <b>${data.remaining}</b> units of <b>"${data.productName}"</b> remaining after ${data.totalOrdered} total orders against ${data.stock} stock.`,
      'danger', 6000
    );
  } else if (data.stockStatus === 'low') {
    showToast(
      `⚠️ <b>LOW STOCK!</b> <b>"${data.productName}"</b> is <b>${data.percentUsed}% used</b> — ${data.totalOrdered} ordered out of ${data.stock} in stock. Only <b>${data.remaining}</b> remaining.`,
      'warning', 5000
    );
  } else {
    showToast(
      `✅ Order created! <b>"${data.productName}"</b> — ${data.totalOrdered} total ordered, ${data.remaining} remaining.`,
      'success', 3000
    );
  }

  document.getElementById("orderProduct").value = "";
  document.getElementById("orderQty").value = "";
}

// ── SUPPLIERS ──
function renderSuppliers() {
  const table = document.getElementById("supplierTable");
  table.innerHTML = "";
  suppliers.forEach(s => {
    table.innerHTML += `
      <tr>
        <td>${s.id}</td>
        <td>${s.name}</td>
        <td>${s.email || '—'}</td>
        <td>${s.phone || '—'}</td>
        <td>${s.product_supplied || '—'}</td>
      </tr>`;
  });
}

async function addSupplier() {
  const name = document.getElementById("supplierName").value.trim();
  const email = document.getElementById("supplierEmail").value.trim();
  const phone = document.getElementById("supplierPhone").value.trim();
  const product_supplied = document.getElementById("supplierProduct").value.trim();
  if (!name) return alert("Please enter supplier name!");
  await fetch(`${API}/suppliers`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, email, phone, product_supplied })
  });
  document.getElementById("supplierName").value = "";
  document.getElementById("supplierEmail").value = "";
  document.getElementById("supplierPhone").value = "";
  document.getElementById("supplierProduct").value = "";
  await loadSuppliers();
  updateDashboard();
}

// ── CHARTS ──
function createCharts() {
  ['dashboardChart', 'inventoryChart', 'forecastChart'].forEach(id => {
    if (charts[id]) charts[id].destroy();
  });

  charts['dashboardChart'] = new Chart(document.getElementById("dashboardChart"), {
    type: "bar",
    data: {
      labels: ["Products", "Orders", "Suppliers"],
      datasets: [{ label: "System Overview", data: [stockStatus.length, orders.length, suppliers.length] }]
    }
  });

  if (stockStatus.length > 0) {
    charts['inventoryChart'] = new Chart(document.getElementById("inventoryChart"), {
      type: "pie",
      data: {
        labels: stockStatus.map(p => p.name),
        datasets: [{ data: stockStatus.map(p => p.quantity) }]
      }
    });
  }

  charts['forecastChart'] = new Chart(document.getElementById("forecastChart"), {
    type: "line",
    data: {
      labels: ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"],
      datasets: [{ label: "Predicted Demand", data: [120,150,180,200,220,250,270,300,320,350,380,420] }]
    }
  });
}

// ── EXPORT ──
function exportExcel() {
  let csv = "Product,Stock,Total Ordered,Remaining,Status\n";
  stockStatus.forEach(p => {
    csv += `${p.name},${p.quantity},${p.totalOrdered},${p.remaining},${p.stockStatus}\n`;
  });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([csv]));
  link.download = "inventory.csv";
  link.click();
}

function exportPDF() {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();
  doc.text("Inventory Report", 20, 20);
  let y = 30;
  stockStatus.forEach(p => {
    doc.text(`${p.name} — Stock:${p.quantity} Ordered:${p.totalOrdered} Remaining:${p.remaining}`, 20, y);
    y += 10;
  });
  doc.save("inventory.pdf");
}