const $ = id => document.getElementById(id);
const money = n => new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(Number(n)||0);
const esc = s => String(s ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const todayKey = () => new Date().toISOString().slice(0,10);
let products=[], sales=[], cart=[], toastTimer, currentUser=null;
const DEMO_ADMIN={username:"admin",password:"Admin@123"};

async function init(){
  try{
    const saved=localStorage.getItem('stockpilot-data');
    if(saved){const d=JSON.parse(saved);products=d.products||[];sales=d.sales||[];}
    else {const r=await fetch('data.json');if(!r.ok)throw Error('No seed file');const d=await r.json();products=d.products||[];sales=[];save();}
  }catch(e){products=products.length?products:[];sales=sales||[];}
  $('today').textContent=new Date().toLocaleDateString('en-IN',{weekday:'short',day:'numeric',month:'short',year:'numeric'});
  bind();bindLogin();renderAll();restoreSession();
}
function save(){localStorage.setItem('stockpilot-data',JSON.stringify({products,sales}));}
function notify(msg){const t=$('toast');t.textContent=msg;t.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('show'),2400);}
function bindLogin(){
  document.querySelectorAll('.login-tab').forEach(b=>b.addEventListener('click',()=>{
    document.querySelectorAll('.login-tab').forEach(x=>x.classList.toggle('active',x===b));
    const role=b.dataset.role;$('loginRole').value=role;$('passwordWrap').style.display=role==='admin'?'block':'none';
    $('loginPassword').required=role==='admin';$('loginHint').innerHTML=role==='admin'?'Demo admin: <b>admin</b> / <b>Admin@123</b>':'Employee login needs a username only.';$('loginError').textContent='';
  }));
  $('loginForm').addEventListener('submit',e=>{
    e.preventDefault();const role=$('loginRole').value,username=$('loginUsername').value.trim();
    if(!username){$('loginError').textContent='Enter a username.';return;}
    if(role==='admin'&&(username!==DEMO_ADMIN.username||$('loginPassword').value!==DEMO_ADMIN.password)){$('loginError').textContent='Incorrect admin username or password.';return;}
    currentUser={role,username};sessionStorage.setItem('stockpilot-session',JSON.stringify(currentUser));applyRole();$('loginScreen').classList.add('hidden');$('loginPassword').value='';$('loginError').textContent='';showPage('dashboard');
  });
  $('logoutBtn').onclick=()=>{sessionStorage.removeItem('stockpilot-session');currentUser=null;cart=[];$('loginForm').reset();$('loginRole').value='admin';$('passwordWrap').style.display='block';$('loginPassword').required=true;document.querySelectorAll('.login-tab').forEach(b=>b.classList.toggle('active',b.dataset.role==='admin'));$('loginScreen').classList.remove('hidden');};
}
function restoreSession(){try{const s=JSON.parse(sessionStorage.getItem('stockpilot-session'));if(s&&s.username&&(s.role==='admin'||s.role==='employee')){currentUser=s;applyRole();$('loginScreen').classList.add('hidden');}else $('loginScreen').classList.remove('hidden');}catch{$('loginScreen').classList.remove('hidden');}}
function applyRole(){
  const admin=currentUser?.role==='admin';document.querySelectorAll('.admin-only').forEach(el=>el.classList.toggle('role-hidden',!admin));
  $('signedUser').textContent=`${currentUser.username} · ${admin?'Admin':'Employee'}`;$('sidebarUser').textContent=`Signed in as ${currentUser.username}`;$('userAvatar').textContent=currentUser.username.charAt(0).toUpperCase();renderInventory();
  if(!admin&&['sales','reports'].includes(document.querySelector('.page.active')?.id))showPage('dashboard');
}
function bind(){
  document.querySelectorAll('.nav-link').forEach(b=>b.addEventListener('click',()=>showPage(b.dataset.page)));
  document.querySelectorAll('[data-go]').forEach(b=>b.addEventListener('click',()=>showPage(b.dataset.go)));
  $('menuBtn').onclick=()=>$('sidebar').classList.toggle('open');
  $('addProductBtn').onclick=()=>openProduct();
  $('closeDialog').onclick=$('cancelDialog').onclick=()=>$('productDialog').close();
  $('productForm').addEventListener('submit',saveProduct);
  $('productSearch').oninput=renderInventory;$('categoryFilter').onchange=renderInventory;$('stockFilter').onchange=renderInventory;
  $('billSearch').oninput=renderPicker;$('discountInput').oninput=renderCart;$('clearCart').onclick=()=>{cart=[];renderCart();};
  $('completeSale').onclick=completeSale;$('salesSearch').oninput=renderSales;$('exportSales').onclick=exportCSV;
  $('productRows').addEventListener('click',productAction);$('billProducts').addEventListener('click',pickerAction);
  $('cartItems').addEventListener('click',cartAction);$('salesRows').addEventListener('click',saleAction);
}
function showPage(id){
  if(currentUser?.role!=='admin'&&['sales','reports'].includes(id)){notify('This section is available to the admin only.');return;}
  document.querySelectorAll('.page').forEach(p=>p.classList.toggle('active',p.id===id));
  document.querySelectorAll('.nav-link').forEach(b=>b.classList.toggle('active',b.dataset.page===id));
  $('pageTitle').textContent=({dashboard:'Dashboard',inventory:'Inventory',billing:'New sale / Billing',sales:'Sales history',reports:'Reports'})[id]||'Dashboard';
  $('sidebar').classList.remove('open');renderAll();
}
function stockStatus(p){return p.qty<=0?'Out of stock':p.qty<=p.threshold?'Low stock':'In stock';}
function statusClass(p){return p.qty<=0?'stock-out':p.qty<=p.threshold?'stock-low':'stock-ok';}
function renderAll(){renderDashboard();renderInventory();renderPicker();renderCart();renderSales();renderReports();}
function renderDashboard(){
  const units=products.reduce((s,p)=>s+p.qty,0),revenue=sales.reduce((s,x)=>s+x.total,0),tod=sales.filter(x=>x.date.slice(0,10)===todayKey()).reduce((s,x)=>s+x.total,0);
  $('statProducts').textContent=products.length;$('statUnits').textContent=units;$('statToday').textContent=money(tod);$('statRevenue').textContent=money(revenue);
  $('recentSales').innerHTML=sales.slice().reverse().slice(0,5).map(s=>`<tr><td class="product-name">${esc(s.invoice)}</td><td>${new Date(s.date).toLocaleDateString('en-IN')}</td><td>${s.items.reduce((n,i)=>n+i.qty,0)}</td><td><b>${money(s.total)}</b></td></tr>`).join('')||'<tr><td colspan="4" class="muted">No sales recorded yet.</td></tr>';
  const low=products.filter(p=>p.qty<=p.threshold);$('alertCount').textContent=`${low.length} alerts`;
  $('dashboardAlerts').innerHTML=low.slice(0,6).map(p=>`<div class="alert-item"><div><strong>${esc(p.name)}</strong><small>${esc(p.category)}</small></div><span class="stock-pill ${statusClass(p)}">${p.qty} left</span></div>`).join('')||'<p class="muted">All products have sufficient stock.</p>';
  renderChart();
}
function renderChart(){
  const days=Array.from({length:7},(_,i)=>{const d=new Date();d.setDate(d.getDate()-(6-i));return d;});
  const vals=days.map(d=>sales.filter(s=>s.date.slice(0,10)===d.toISOString().slice(0,10)).reduce((a,s)=>a+s.total,0)),max=Math.max(...vals,1);
  $('salesChart').innerHTML=days.map((d,i)=>`<div class="chart-col" title="${money(vals[i])}"><div class="bar" style="height:${Math.max(3,vals[i]/max*115)}px"></div><small>${d.toLocaleDateString('en-IN',{weekday:'short'})}</small></div>`).join('');
}
function renderInventory(){
  const q=$('productSearch').value.toLowerCase(),cat=$('categoryFilter').value,filter=$('stockFilter').value;
  const cats=[...new Set(products.map(p=>p.category))].sort(),sel=$('categoryFilter').value;
  $('categoryFilter').innerHTML='<option value="">All categories</option>'+cats.map(c=>`<option ${c===sel?'selected':''} value="${esc(c)}">${esc(c)}</option>`).join('');
  const list=products.filter(p=>(p.name+' '+p.category).toLowerCase().includes(q)&&(!cat||p.category===cat)&&(!filter||(filter==='low'?p.qty>0&&p.qty<=p.threshold:p.qty===0)));
  $('productRows').innerHTML=list.map(p=>`<tr><td><span class="product-name">${esc(p.name)}</span><span class="subtext">SKU-${p.id}</span></td><td>${esc(p.category)}</td><td>${money(p.price)}</td><td><b>${p.qty}</b></td><td><span class="stock-pill ${statusClass(p)}">${stockStatus(p)}</span></td><td>${currentUser?.role==='admin'?`<button class="action-btn" data-action="edit" data-id="${p.id}">Edit</button><button class="action-btn danger" data-action="delete" data-id="${p.id}">Delete</button>`:'<span class="muted">View only</span>'}</td></tr>`).join('')||'<tr><td colspan="6" class="muted">No matching products found.</td></tr>';
  $('productCount').textContent=`Showing ${list.length} of ${products.length} products`;
}
function openProduct(p=null){
  if(currentUser?.role!=='admin'){notify('Only admin can manage products.');return;}
  $('productForm').reset();$('productId').value=p?.id||'';$('dialogTitle').textContent=p?'Edit product':'Add product';
  $('productName').value=p?.name||'';$('productCategory').value=p?.category||'';$('productPrice').value=p?.price??'';$('productQty').value=p?.qty??0;$('productThreshold').value=p?.threshold??5;
  $('productDialog').showModal();
}
function saveProduct(e){
  if(currentUser?.role!=='admin'){e.preventDefault();notify('Only admin can manage products.');return;}
  e.preventDefault();const id=Number($('productId').value),name=$('productName').value.trim(),category=$('productCategory').value.trim(),price=Number($('productPrice').value),qty=Number($('productQty').value),threshold=Number($('productThreshold').value);
  if(!name||!category||!Number.isFinite(price)||price<=0||!Number.isInteger(qty)||qty<0||!Number.isInteger(threshold)||threshold<0){notify('Please enter valid product details.');return;}
  if(id){const p=products.find(x=>x.id===id);if(p)Object.assign(p,{name,category,price,qty,threshold});}
  else products.push({id:Date.now(),name,category,price,qty,threshold});
  save();$('productDialog').close();renderAll();notify(id?'Product updated.':'Product added.');
}
function productAction(e){
  if(currentUser?.role!=='admin')return;
  const b=e.target.closest('button[data-action]');if(!b)return;const id=Number(b.dataset.id),p=products.find(x=>x.id===id);if(!p)return;
  if(b.dataset.action==='edit')openProduct(p);
  if(b.dataset.action==='delete'&&confirm(`Delete "${p.name}" from inventory?`)){products=products.filter(x=>x.id!==id);cart=cart.filter(x=>x.id!==id);save();renderAll();notify('Product deleted.');}
}
function renderPicker(){
  const q=$('billSearch').value.toLowerCase();const list=products.filter(p=>(p.name+' '+p.category).toLowerCase().includes(q));
  $('billProducts').innerHTML=list.map(p=>`<div class="pick-card"><div><strong>${esc(p.name)}</strong><small>${money(p.price)} · ${p.qty} available</small></div><button data-add="${p.id}" ${p.qty<1?'disabled':''}>Add +</button></div>`).join('')||'<p class="muted">No products found.</p>';
}
function pickerAction(e){const b=e.target.closest('[data-add]');if(!b)return;const p=products.find(x=>x.id===Number(b.dataset.add));if(!p)return;const c=cart.find(x=>x.id===p.id);if((c?.qty||0)>=p.qty){notify('No more stock available.');return;}if(c)c.qty++;else cart.push({id:p.id,qty:1});renderCart();}
function cartAction(e){const b=e.target.closest('[data-cart]');if(!b)return;const [id,act]=b.dataset.cart.split(':');const c=cart.find(x=>x.id===Number(id)),p=products.find(x=>x.id===Number(id));if(!c)return;if(act==='plus'){if(c.qty>=p.qty){notify('Stock limit reached.');return;}c.qty++;}if(act==='minus')c.qty--;if(act==='remove'||c.qty<=0)cart=cart.filter(x=>x.id!==c.id);renderCart();}
function cartTotals(){const subtotal=cart.reduce((s,c)=>{const p=products.find(x=>x.id===c.id);return s+(p?p.price*c.qty:0)},0),discount=Math.min(Math.max(0,Number($('discountInput').value)||0),subtotal);return{subtotal,discount,total:subtotal-discount};}
function renderCart(){
  $('cartItems').innerHTML=cart.map(c=>{const p=products.find(x=>x.id===c.id);if(!p)return'';return `<div class="cart-row"><div><strong>${esc(p.name)}</strong><small>${money(p.price)} each · ${money(p.price*c.qty)}</small></div><div class="qty-controls"><button data-cart="${p.id}:minus">−</button><b>${c.qty}</b><button data-cart="${p.id}:plus">+</button><button data-cart="${p.id}:remove">×</button></div></div>`}).join('')||'<p class="muted">Your bill is empty. Add products to begin.</p>';
  const t=cartTotals();$('cartCount').textContent=`${cart.reduce((s,c)=>s+c.qty,0)} items`;$('subtotal').textContent=money(t.subtotal);$('discountDisplay').textContent=money(t.discount);$('grandTotal').textContent=money(t.total);
}
function completeSale(){
  if(!cart.length){notify('Add at least one product first.');return;}
  for(const c of cart){const p=products.find(x=>x.id===c.id);if(!p||c.qty>p.qty){notify('Stock changed. Please review the bill.');return;}}
  const t=cartTotals();if(t.total<=0){notify('Bill total must be greater than zero.');return;}
  const items=cart.map(c=>{const p=products.find(x=>x.id===c.id);return{id:p.id,name:p.name,price:p.price,qty:c.qty,lineTotal:p.price*c.qty};});
  items.forEach(i=>{products.find(p=>p.id===i.id).qty-=i.qty;});
  const invoice='INV-'+Date.now().toString().slice(-8),sale={invoice,date:new Date().toISOString(),items,subtotal:t.subtotal,discount:t.discount,total:t.total};
  sales.push(sale);cart=[];$('discountInput').value=0;save();renderAll();notify(`Sale completed · ${invoice}`);printInvoice(sale);
}
function printInvoice(s){
  const w=window.open('','_blank','width=600,height=700');if(!w){notify('Allow pop-ups to print the invoice.');return;}
  w.document.write(`<!doctype html><html><head><title>${s.invoice}</title><style>body{font:14px Arial;padding:30px;color:#222}h1{margin-bottom:4px}small{color:#666}table{width:100%;border-collapse:collapse;margin-top:25px}td,th{padding:10px;border-bottom:1px solid #ddd;text-align:left}.right{text-align:right}.total{font-size:20px;font-weight:bold;text-align:right;margin-top:20px}</style></head><body><h1>StockPilot</h1><small>Digital Inventory & Sales Management</small><h2>Invoice ${s.invoice}</h2><p>${new Date(s.date).toLocaleString('en-IN')}</p><table><thead><tr><th>Product</th><th>Qty</th><th>Price</th><th class="right">Amount</th></tr></thead><tbody>${s.items.map(i=>`<tr><td>${esc(i.name)}</td><td>${i.qty}</td><td>${money(i.price)}</td><td class="right">${money(i.lineTotal)}</td></tr>`).join('')}</tbody></table><p class="right">Subtotal: ${money(s.subtotal)}</p><p class="right">Discount: ${money(s.discount)}</p><p class="total">Total: ${money(s.total)}</p><p>Thank you for shopping!</p><script>window.onload=()=>window.print()<\/script></body></html>`);w.document.close();
}
function renderSales(){
  const q=$('salesSearch').value.toLowerCase(),list=sales.slice().reverse().filter(s=>s.invoice.toLowerCase().includes(q));
  $('salesRows').innerHTML=list.map(s=>`<tr><td class="product-name">${esc(s.invoice)}</td><td>${new Date(s.date).toLocaleString('en-IN')}</td><td>${s.items.reduce((n,i)=>n+i.qty,0)}</td><td>${money(s.subtotal)}</td><td>${money(s.discount)}</td><td><b>${money(s.total)}</b></td><td><button class="action-btn" data-invoice="${esc(s.invoice)}">Print</button></td></tr>`).join('')||'<tr><td colspan="7" class="muted">No sales found.</td></tr>';
}
function saleAction(e){if(currentUser?.role!=='admin')return;const b=e.target.closest('[data-invoice]');if(!b)return;const s=sales.find(x=>x.invoice===b.dataset.invoice);if(s)printInvoice(s);}
function exportCSV(){
  if(currentUser?.role!=='admin'){notify('Only admin can export sales.');return;}
  const rows=[['Invoice','Date','Product','Quantity','Unit Price','Line Total','Subtotal','Discount','Total']];
  sales.forEach(s=>s.items.forEach(i=>rows.push([s.invoice,s.date,i.name,i.qty,i.price,i.lineTotal,s.subtotal,s.discount,s.total])));
  const csv=rows.map(r=>r.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(',')).join('\n'),url=URL.createObjectURL(new Blob([csv],{type:'text/csv'})),a=document.createElement('a');a.href=url;a.download='stockpilot-sales.csv';a.click();URL.revokeObjectURL(url);notify('Sales CSV exported.');
}
function renderReports(){
  const revenue=sales.reduce((a,s)=>a+s.total,0),low=products.filter(p=>p.qty>0&&p.qty<=p.threshold).length,out=products.filter(p=>p.qty===0).length;
  $('avgBill').textContent=money(sales.length?revenue/sales.length:0);$('lowCount').textContent=low;$('outCount').textContent=out;$('transactionCount').textContent=sales.length;
  const ranked={};sales.forEach(s=>s.items.forEach(i=>ranked[i.name]=(ranked[i.name]||0)+i.qty));
  const top=Object.entries(ranked).sort((a,b)=>b[1]-a[1]).slice(0,7);
  $('topProducts').innerHTML=top.map(([name,qty],i)=>`<div class="rank-row"><span>${i+1}. ${esc(name)}</span><span>${qty} sold</span></div>`).join('')||'<p class="muted">Sales data will appear here after your first bill.</p>';
  $('stockValue').textContent=money(products.reduce((s,p)=>s+p.qty*p.price,0));
}
init();
