import React, { useMemo, useState, useEffect } from "react";

// ------------------------------------------------------------
// Floatit – Unified Merchant Commerce (Self‑contained Demo)
// ------------------------------------------------------------
// This single file intentionally avoids third‑party UI deps (shadcn/ui,
// framer-motion, lucide-react, qrcode.react, sonner) to prevent build errors
// in environments where those packages or path aliases ("@/components/ui/*")
// are unavailable. All styling is done with simple utility classes and a bit
// of inline CSS so it runs anywhere the canvas can render React.
//
// What you get:
// - Landing page with eye‑catching gradients
// - Sign Up flow that creates a merchant profile
// - Per‑merchant unique store link + pseudo‑QR generator (no external libs)
// - Industry templates (Restaurant, Vehicles, Beauty, Retail) with starter items
// - Merchant Dashboard: inventory management, quick actions
// - Storefront: cart, payment rail selection, fee calculator (0.3% in‑app,
//   1.75%–3% typical for cards/PayPal, up to 5%)
// - Send‑money demo widget
// - Built‑in Test Panel to validate core logic
//
// Notes:
// - Currency defaults to MZN, but formatMoney() uses Intl so it can adapt.
// - All data is in local component state (no backend).
// - Pseudo‑QR is deterministic for a given store URL using a tiny PRNG.
// ------------------------------------------------------------

// ---------------------- Utility helpers ---------------------
const uid = () => Math.random().toString(36).slice(2, 10);
const slugify = (s) => s.toLowerCase().trim().replace(/[^a-z0-9\s-]/g, "").replace(/\s+/g, "-").replace(/-+/g, "-");

const formatMoney = (amt, unit = "MZN") => {
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency: unit }).format(amt);
  } catch (_) {
    return `${unit} ${Number(amt).toFixed(2)}`;
  }
};

// Simple xorshift32 PRNG seeded from string hash – used for pseudo QR
function hash32(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function xs32(seed) {
  let x = seed >>> 0;
  return () => {
    x ^= x << 13; x >>>= 0;
    x ^= x >>> 17; x >>>= 0;
    x ^= x << 5;  x >>>= 0;
    return x >>> 0;
  };
}
function makeMatrix(seedString, size = 25) {
  const r = xs32(hash32(seedString));
  const m = [];
  for (let y = 0; y < size; y++) {
    const row = [];
    for (let x = 0; x < size; x++) {
      // ~45% density looks QR‑ish
      row.push((r() & 0xff) < 115);
    }
    m.push(row);
  }
  // Add three finder squares in corners for recognizability
  const addFinder = (ox, oy) => {
    for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) m[oy + y][ox + x] = (x === 0 || x === 6 || y === 0 || y === 6) || (x > 1 && x < 5 && y > 1 && y < 5);
  };
  addFinder(1, 1); // top-left
  addFinder(size - 8, 1); // top-right
  addFinder(1, size - 8); // bottom-left
  return m;
}

// ---------------------- Demo Catalogs -----------------------
const INDUSTRIES = [
  { id: "restaurant", label: "Restaurant / Fast Food", emoji: "🍔" },
  { id: "vehicles", label: "Vehicles / Autos", emoji: "🚗" },
  { id: "beauty", label: "Beauty & Cosmetics", emoji: "✨" },
  { id: "retail", label: "Retail / General", emoji: "🏪" },
];

const demoCatalogByIndustry = {
  restaurant: [
    { id: uid(), name: "Classic Burger", price: 220, unit: "MZN", sku: "FOOD-001" },
    { id: uid(), name: "Fries", price: 100, unit: "MZN", sku: "FOOD-002" },
    { id: uid(), name: "Cola", price: 80, unit: "MZN", sku: "FOOD-003" },
  ],
  vehicles: [
    { id: uid(), name: "Oil Change", price: 1200, unit: "MZN", sku: "AUTO-101" },
    { id: uid(), name: "Tire Rotation", price: 900, unit: "MZN", sku: "AUTO-102" },
    { id: uid(), name: "Car Wash", price: 400, unit: "MZN", sku: "AUTO-103" },
  ],
  beauty: [
    { id: uid(), name: "Hydrating Serum", price: 1450, unit: "MZN", sku: "BEAU-501" },
    { id: uid(), name: "Matte Lipstick", price: 820, unit: "MZN", sku: "BEAU-502" },
    { id: uid(), name: "Glow Moisturizer", price: 990, unit: "MZN", sku: "BEAU-503" },
  ],
  retail: [
    { id: uid(), name: "T‑Shirt", price: 650, unit: "MZN", sku: "RET-201" },
    { id: uid(), name: "Jeans", price: 1800, unit: "MZN", sku: "RET-202" },
    { id: uid(), name: "Sneakers", price: 3200, unit: "MZN", sku: "RET-203" },
  ],
};

// ---------------------- Styles (inline) ---------------------
const GradientBg = () => (
  <div style={{
    position: "fixed", inset: 0, zIndex: -1,
    background: "radial-gradient(1200px 600px at 10% -10%, rgba(79,70,229,.15), transparent), radial-gradient(1200px 600px at 90% 10%, rgba(236,72,153,.12), transparent), linear-gradient(180deg, #fff, #fafafa)"
  }} />
);

const Section = ({ children, style }) => (
  <section style={{ maxWidth: 1120, margin: "0 auto", padding: "2rem 1rem", ...style }}>{children}</section>
);

const Card = ({ title, children, footer, style }) => (
  <div style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 20, boxShadow: "0 8px 30px rgba(0,0,0,.05)", ...style }}>
    {title && <div style={{ padding: "1rem 1.25rem", borderBottom: "1px solid #eef2f7", fontWeight: 700, color: "#4338ca" }}>{title}</div>}
    <div style={{ padding: "1.25rem" }}>{children}</div>
    {footer && <div style={{ padding: "0.75rem 1.25rem", borderTop: "1px solid #eef2f7" }}>{footer}</div>}
  </div>
);

const Button = ({ children, onClick, variant = "primary", style, disabled }) => {
  const base = {
    border: 0, borderRadius: 14, padding: "0.6rem 1rem", cursor: disabled ? "not-allowed" : "pointer",
    fontWeight: 700, transition: "transform .06s ease, box-shadow .2s ease"
  };
  const variants = {
    primary: { background: "linear-gradient(90deg,#6366f1,#a855f7)", color: "#fff", boxShadow: "0 6px 16px rgba(99,102,241,.35)" },
    outline: { background: "#fff", color: "#4338ca", border: "1px solid #c7d2fe" },
    ghost: { background: "transparent", color: "#4338ca" },
  };
  return (
    <button onClick={disabled ? undefined : onClick} disabled={disabled} style={{ ...base, ...variants[variant], ...style }} onMouseDown={e=>e.currentTarget.style.transform='scale(.98)'} onMouseUp={e=>e.currentTarget.style.transform='scale(1)'}>
      {children}
    </button>
  );
};

const Input = (props) => <input {...props} style={{ width: "100%", padding: "0.6rem .8rem", borderRadius: 12, border: "1px solid #e5e7eb" }} />;
const Select = ({ children, ...props }) => <select {...props} style={{ width: "100%", padding: "0.6rem .8rem", borderRadius: 12, border: "1px solid #e5e7eb", background: "#fff" }}>{children}</select>;
const Label = ({ children }) => <label style={{ fontSize: 12, fontWeight: 700, color: "#6b7280", textTransform: "uppercase", letterSpacing: ".04em" }}>{children}</label>;

// ---------------------- Pseudo QR ---------------------------
function PseudoQR({ value, size = 220, fg = "#111827", bg = "#ffffff" }) {
  const m = useMemo(() => makeMatrix(value, 25), [value]);
  const cell = Math.floor(size / m.length);
  const w = cell * m.length;
  return (
    <div style={{ width: w, height: w, background: bg, padding: 8, borderRadius: 12, border: "1px solid #e5e7eb" }}>
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${m.length}, ${cell}px)`, gridTemplateRows: `repeat(${m.length}, ${cell}px)` }}>
        {m.flat().map((on, i) => (
          <div key={i} style={{ width: cell, height: cell, background: on ? fg : bg }} />
        ))}
      </div>
    </div>
  );
}

// ---------------------- Copy Components --------------------
function HeaderBranding() {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
      <div style={{ height: 44, width: 44, borderRadius: 16, background: "linear-gradient(135deg,#6366f1,#a855f7)", color: "#fff", display: "grid", placeItems: "center", fontWeight: 800, boxShadow: "0 8px 16px rgba(99,102,241,.35)" }}>F</div>
      <div>
        <div style={{ fontWeight: 900, fontSize: 22, background: "linear-gradient(90deg,#4f46e5,#a855f7)", WebkitBackgroundClip: "text", color: "transparent" }}>Floatit</div>
        <div style={{ fontSize: 12, color: "#6366f1", fontWeight: 700, textTransform: "uppercase", letterSpacing: ".08em" }}>your money unchained</div>
      </div>
    </div>
  );
}

function NavBar({ view, onNavigate, hasMerchant }) {
  return (
    <div style={{ position: "sticky", top: 0, zIndex: 20, backdropFilter: "saturate(180%) blur(6px)", background: "rgba(255,255,255,.8)", borderBottom: "1px solid #eef2f7" }}>
      <Section style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0.8rem 1rem" }}>
        <HeaderBranding />
        <div style={{ display: "flex", gap: 8 }}>
          <Button variant={view === "landing" ? "primary" : "outline"} onClick={() => onNavigate("landing")}>Home</Button>
          <Button variant={view === "signup" ? "primary" : "outline"} onClick={() => onNavigate("signup")}>Sign up</Button>
          <Button variant={view === "dashboard" ? "primary" : "outline"} onClick={() => onNavigate("dashboard")} disabled={!hasMerchant}>Dashboard</Button>
          <Button variant={view === "store" ? "primary" : "outline"} onClick={() => onNavigate("store")} disabled={!hasMerchant}>Storefront</Button>
        </div>
      </Section>
    </div>
  );
}

function Pill({ children }) {
  return <span style={{ display: "inline-block", padding: ".3rem .6rem", borderRadius: 999, background: "#eef2ff", color: "#4f46e5", fontWeight: 700, fontSize: 12 }}>{children}</span>;
}

// ---------------------- Landing ----------------------------
function Landing({ onGetStarted, openSendMoney, setOpenSendMoney }) {
  return (
    <>
      <GradientBg />
      <Section style={{ display: "grid", gridTemplateColumns: "1.1fr .9fr", gap: 24, alignItems: "center" }}>
        <div>
          <h1 style={{ fontSize: 48, lineHeight: 1.05, margin: 0, fontWeight: 900, background: "linear-gradient(90deg,#4f46e5,#a855f7)", WebkitBackgroundClip: "text", color: "transparent" }}>Floatit – Your Money Unchained</h1>
          <p style={{ color: "#4b5563", fontSize: 18, marginTop: 18 }}>
            <strong>For Users</strong>: Instant cross‑border payments, mobile + web integration for seamless spending, and digital banking features — no traditional bank required.
          </p>
          <p style={{ color: "#4b5563", fontSize: 18, marginTop: 8 }}>
            <strong>For Merchants</strong>: B2B payments, a full mobile + web e‑commerce platform, and tools to manage inventory, promotions, and grow your business.
          </p>
          <div style={{ display: "flex", gap: 12, marginTop: 22, flexWrap: "wrap" }}>
            <Button onClick={onGetStarted}>➕ Create your store</Button>
            <Button variant="outline" onClick={() => setOpenSendMoney(true)}>💸 Send money demo</Button>
          </div>

          <Card title="Transaction Fees" style={{ marginTop: 22 }}>
            <ul style={{ margin: 0, paddingLeft: 18, color: "#4b5563", fontSize: 14 }}>
              <li>In‑app transfers: <strong>0.3%</strong> per transaction</li>
              <li>Cross‑platform (Visa/Mastercard/PayPal): up to <strong>5%</strong>, average <strong>1.75%–3%</strong> (industry standard)</li>
            </ul>
          </Card>

          <div style={{ marginTop: 14, color: "#6b7280", fontSize: 14 }}>Accepted rails: <Pill>Visa</Pill> <Pill>Mastercard</Pill> <Pill>PayPal</Pill> <Pill>Floatit Instant</Pill></div>
        </div>
        <Card title="Industry templates">
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2,1fr)", gap: 12 }}>
            {INDUSTRIES.map((it) => (
              <div key={it.id} style={{ border: "1px solid #e5e7eb", borderRadius: 16, padding: 14 }}>
                <div style={{ fontSize: 22 }}>{it.emoji}</div>
                <div style={{ fontWeight: 700 }}>{it.label}</div>
                <div style={{ fontSize: 12, color: "#6b7280" }}>pre‑loaded items</div>
              </div>
            ))}
          </div>
        </Card>
      </Section>

      {openSendMoney && <SendMoneyModal onClose={() => setOpenSendMoney(false)} />}
    </>
  );
}

// ---------------------- Send Money Demo --------------------
function SendMoneyModal({ onClose }) {
  const [from, setFrom] = useState("@alice");
  const [to, setTo] = useState("@bob");
  const [amount, setAmount] = useState(500);
  const fee = useMemo(() => Number((amount * 0.003).toFixed(2)), [amount]);
  const total = useMemo(() => Number((amount + fee).toFixed(2)), [amount, fee]);
  const [done, setDone] = useState(false);

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.35)", display: "grid", placeItems: "center", zIndex: 50 }}>
      <Card title="Instant transfer (demo)" style={{ width: 420 }}>
        <div style={{ display: "grid", gap: 10 }}>
          <Label>From handle</Label>
          <Input value={from} onChange={e=>setFrom(e.target.value)} placeholder="@you"/>
          <Label>To handle</Label>
          <Input value={to} onChange={e=>setTo(e.target.value)} placeholder="@recipient"/>
          <Label>Amount (MZN)</Label>
          <Input type="number" value={amount} onChange={e=>setAmount(Number(e.target.value||0))}/>
          <div style={{ fontSize: 14, color: "#4b5563" }}>Fee (0.3% in‑app): <strong>{formatMoney(fee)}</strong> • Total: <strong>{formatMoney(total)}</strong></div>
          {!done ? (
            <Button onClick={()=>setDone(true)}>Send instantly</Button>
          ) : (
            <div style={{ padding: 12, background: "#ecfdf5", border: "1px solid #a7f3d0", borderRadius: 12, color: "#065f46", fontWeight: 700 }}>✅ Transfer delivered</div>
          )}
          <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 6 }}>
            <Button variant="ghost" onClick={onClose}>Close</Button>
          </div>
        </div>
      </Card>
    </div>
  );
}

// ---------------------- Signup -----------------------------
function Signup({ onCreated }) {
  const [name, setName] = useState("");
  const [industry, setIndustry] = useState(INDUSTRIES[0].id);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!name.trim()) return alert("Please enter a store name");
    const id = uid();
    const slug = slugify(name);
    const url = `https://floatit.app/store/${slug}-${id}`;
    const catalog = (demoCatalogByIndustry[industry] || []).map(i => ({ ...i, id: uid() }));
    onCreated({ id, name, industry, url, catalog, currency: "MZN" });
  };

  return (
    <Section style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24, alignItems: "start" }}>
      <div>
        <h2 style={{ fontSize: 36, margin: 0, fontWeight: 900, background: "linear-gradient(90deg,#4f46e5,#a855f7)", WebkitBackgroundClip: "text", color: "transparent" }}>Create your merchant account</h2>
        <p style={{ color: "#4b5563" }}>Answer two quick questions and your e‑commerce store + payment link is ready.</p>
        <form onSubmit={handleSubmit} style={{ display: "grid", gap: 12, marginTop: 12 }}>
          <Label>Store name</Label>
          <Input value={name} onChange={e=>setName(e.target.value)} placeholder="e.g. Zambezi Bites"/>
          <Label>Industry</Label>
          <Select value={industry} onChange={e=>setIndustry(e.target.value)}>
            {INDUSTRIES.map(i => <option key={i.id} value={i.id}>{i.label}</option>)}
          </Select>
          <div style={{ display: "flex", gap: 10, marginTop: 6 }}>
            <Button type="submit">🚀 Launch my store</Button>
            <Button type="button" variant="outline" onClick={()=>{setName("");setIndustry(INDUSTRIES[0].id);}}>Reset</Button>
          </div>
        </form>
      </div>
      <Card title="What you get">
        <ul style={{ margin: 0, paddingLeft: 18, color: "#4b5563" }}>
          <li>Instant Floatit in‑app payments (0.3% fee)</li>
          <li>Card & PayPal checkout (avg 1.75%–3%, up to 5%)</li>
          <li>Unique store URL + QR to share anywhere</li>
          <li>Industry‑specific product templates</li>
          <li>Web + mobile friendly storefront</li>
        </ul>
      </Card>
    </Section>
  );
}

// ---------------------- Dashboard --------------------------
function Dashboard({ merchant, setMerchant, onGoStore }) {
  const [name, setName] = useState(merchant.name);
  const [sku, setSku] = useState("");
  const [item, setItem] = useState("");
  const [price, setPrice] = useState(0);

  const url = merchant.url;

  const addItem = () => {
    if (!item || !price) return;
    setMerchant(m => ({ ...m, catalog: [{ id: uid(), name: item, price: Number(price), unit: m.currency, sku: sku || `SKU-${uid()}` }, ...m.catalog] }));
    setItem(""); setPrice(0); setSku("");
  };
  const removeItem = (id) => setMerchant(m => ({ ...m, catalog: m.catalog.filter(i => i.id !== id) }));

  useEffect(()=>{ setName(merchant.name); }, [merchant.name]);

  const saveName = () => setMerchant(m=>({ ...m, name, url: m.url.replace(/store\/.+$/, `store/${slugify(name)}-${m.id}`) }));

  return (
    <Section style={{ display: "grid", gridTemplateColumns: "1.1fr .9fr", gap: 24 }}>
      <div>
        <h2 style={{ fontSize: 32, margin: 0, fontWeight: 900, color: "#111827" }}>Dashboard</h2>
        <p style={{ color: "#6b7280" }}>Manage your store, inventory, and payment link.</p>

        <Card title="Store profile" style={{ marginTop: 12 }}>
          <div style={{ display: "grid", gap: 10 }}>
            <Label>Store name</Label>
            <div style={{ display: "flex", gap: 8 }}>
              <Input value={name} onChange={e=>setName(e.target.value)} />
              <Button onClick={saveName}>Save</Button>
            </div>
            <Label>Public store URL</Label>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <Input readOnly value={url} />
              <Button variant="outline" onClick={()=>navigator.clipboard?.writeText(url)}>Copy</Button>
              <Button variant="outline" onClick={onGoStore}>Open</Button>
            </div>
          </div>
        </Card>

        <Card title="Inventory" style={{ marginTop: 12 }}>
          <div style={{ display: "grid", gap: 10 }}>
            <div style={{ display: "grid", gridTemplateColumns: "1fr .7fr .6fr .4fr", gap: 8 }}>
              <Input placeholder="Item name" value={item} onChange={e=>setItem(e.target.value)} />
              <Input placeholder="SKU (optional)" value={sku} onChange={e=>setSku(e.target.value)} />
              <Input type="number" placeholder="Price" value={price} onChange={e=>setPrice(e.target.value)} />
              <Button onClick={addItem}>Add</Button>
            </div>
            <div style={{ display: "grid", gap: 8, marginTop: 8 }}>
              {merchant.catalog.length === 0 && <div style={{ color: "#6b7280" }}>No items yet.</div>}
              {merchant.catalog.map(i => (
                <div key={i.id} style={{ display: "grid", gridTemplateColumns: "1.2fr .8fr .6fr .3fr", gap: 8, alignItems: "center", border: "1px solid #e5e7eb", borderRadius: 12, padding: 10 }}>
                  <div><strong>{i.name}</strong></div>
                  <div style={{ color: "#6b7280" }}>{i.sku}</div>
                  <div style={{ fontWeight: 700 }}>{formatMoney(i.price, i.unit)}</div>
                  <div style={{ textAlign: "right" }}><Button variant="outline" onClick={()=>removeItem(i.id)}>Remove</Button></div>
                </div>
              ))}
            </div>
          </div>
        </Card>
      </div>

      <div>
        <Card title="Shareable QR & Link" style={{ marginTop: 42 }}>
          <div style={{ display: "grid", placeItems: "center", gap: 10 }}>
            <PseudoQR value={url} />
            <div style={{ fontSize: 12, color: "#6b7280" }}>{url}</div>
          </div>
        </Card>

        <Card title="Quick actions" style={{ marginTop: 12 }}>
          <div style={{ display: "grid", gap: 10 }}>
            <Button onClick={onGoStore}>Preview storefront</Button>
            <Button variant="outline" onClick={()=>alert("B2B payment link created (demo)")}>Create B2B payment link</Button>
            <Button variant="outline" onClick={()=>alert("Promotion created (demo)")}>Launch promotion</Button>
          </div>
        </Card>
      </div>
    </Section>
  );
}

// ---------------------- Storefront -------------------------
function Storefront({ merchant }) {
  const [cart, setCart] = useState([]);
  const [rail, setRail] = useState("floatit"); // floatit | card | paypal

  const add = (prod) => setCart(c => {
    const idx = c.findIndex(x => x.id === prod.id);
    if (idx >= 0) { const copy = [...c]; copy[idx] = { ...copy[idx], qty: copy[idx].qty + 1 }; return copy; }
    return [...c, { ...prod, qty: 1 }];
  });
  const dec = (id) => setCart(c => c.map(x => x.id === id ? { ...x, qty: Math.max(0, x.qty - 1) } : x).filter(x => x.qty > 0));
  const rm = (id) => setCart(c => c.filter(x => x.id !== id));

  const subtotal = useMemo(() => cart.reduce((s,i)=>s + i.price * i.qty, 0), [cart]);
  const feeRate = rail === "floatit" ? 0.003 : 0.02; // choose 2% as the mid‑point demo for card/PayPal
  const feeText = rail === "floatit" ? "0.3% in‑app" : "~2% (avg 1.75%–3%, up to 5%)";
  const fee = useMemo(()=>Number((subtotal * feeRate).toFixed(2)), [subtotal, feeRate]);
  const total = useMemo(()=>Number((subtotal + fee).toFixed(2)), [subtotal, fee]);

  const checkout = () => {
    if (!cart.length) return alert("Your cart is empty.");
    alert(`Paid ${formatMoney(total, merchant.currency)} via ${rail.toUpperCase()} (demo).`);
    setCart([]);
  };

  return (
    <Section>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div style={{ height: 40, width: 40, borderRadius: 12, background: "linear-gradient(135deg,#6366f1,#a855f7)", color: "#fff", display: "grid", placeItems: "center", fontWeight: 800 }}>F</div>
          <div>
            <div style={{ fontWeight: 900, fontSize: 22 }}>{merchant.name}</div>
            <div style={{ fontSize: 12, color: "#6b7280" }}>{merchant.url}</div>
          </div>
        </div>
        <div>
          <Pill>Industry: {INDUSTRIES.find(i=>i.id===merchant.industry)?.label || merchant.industry}</Pill>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr .9fr", gap: 20, marginTop: 16 }}>
        <Card title="Menu / Catalog">
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(180px,1fr))", gap: 12 }}>
            {merchant.catalog.map(p => (
              <div key={p.id} style={{ border: "1px solid #e5e7eb", borderRadius: 16, padding: 12 }}>
                <div style={{ fontWeight: 800 }}>{p.name}</div>
                <div style={{ color: "#6b7280", fontSize: 12 }}>SKU: {p.sku}</div>
                <div style={{ fontWeight: 900, margin: "6px 0" }}>{formatMoney(p.price, merchant.currency)}</div>
                <Button onClick={()=>add(p)}>Add to cart</Button>
              </div>
            ))}
          </div>
        </Card>

        <Card title="Cart & Checkout">
          <div style={{ display: "grid", gap: 10 }}>
            {cart.length === 0 && <div style={{ color: "#6b7280" }}>No items yet.</div>}
            {cart.map(item => (
              <div key={item.id} style={{ display: "grid", gridTemplateColumns: "1.1fr .5fr .7fr .6fr .4fr", gap: 8, alignItems: "center" }}>
                <div style={{ fontWeight: 700 }}>{item.name}</div>
                <div>× {item.qty}</div>
                <div>{formatMoney(item.price, merchant.currency)}</div>
                <div style={{ fontWeight: 800 }}>{formatMoney(item.qty * item.price, merchant.currency)}</div>
                <div style={{ display: "flex", gap: 6, justifyContent: "flex-end" }}>
                  <Button variant="outline" onClick={()=>dec(item.id)}>-</Button>
                  <Button variant="outline" onClick={()=>rm(item.id)}>Remove</Button>
                </div>
              </div>
            ))}

            <div style={{ height: 1, background: "#eef2f7", margin: "6px 0" }} />

            <div style={{ display: "grid", gap: 8 }}>
              <Label>Payment rail</Label>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                {[
                  { id: "floatit", label: "Floatit Instant (0.3%)" },
                  { id: "card", label: "Visa / Mastercard" },
                  { id: "paypal", label: "PayPal" },
                ].map(opt => (
                  <label key={opt.id} style={{ border: "1px solid #e5e7eb", borderRadius: 999, padding: ".4rem .8rem", cursor: "pointer" }}>
                    <input type="radio" name="rail" value={opt.id} checked={rail===opt.id} onChange={e=>setRail(e.target.value)} /> {opt.label}
                  </label>
                ))}
              </div>
              <div style={{ fontSize: 14, color: "#4b5563" }}>Fee: <strong>{feeText}</strong> • Estimated fee amount: <strong>{formatMoney(fee, merchant.currency)}</strong></div>
            </div>

            <div style={{ display: "grid", gap: 6, marginTop: 6 }}>
              <div style={{ display: "flex", justifyContent: "space-between" }}><span>Subtotal</span><strong>{formatMoney(subtotal, merchant.currency)}</strong></div>
              <div style={{ display: "flex", justifyContent: "space-between" }}><span>Fees</span><strong>{formatMoney(fee, merchant.currency)}</strong></div>
              <div style={{ height: 1, background: "#eef2f7" }} />
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 18 }}><span>Total</span><strong>{formatMoney(total, merchant.currency)}</strong></div>
              <Button onClick={checkout} disabled={!cart.length}>Pay now</Button>
            </div>
          </div>
        </Card>
      </div>
    </Section>
  );
}

// ---------------------- Tests Panel ------------------------
function TestsPanel({ merchant }) {
  const results = [];
  const assert = (name, cond, details) => results.push({ name, pass: !!cond, details });

  // Test 1: slugify
  assert("slugify basic", slugify("My Store 123!") === "my-store-123", slugify("My Store 123!"));

  // Test 2: in‑app fee 0.3%
  const fee03 = Number((1000 * 0.003).toFixed(2));
  assert("fee 0.3% of 1000 = 3.00", fee03 === 3.00, fee03);

  // Test 3: pseudo QR determinism (first 10 cells of first row equal for same input)
  const a = makeMatrix("https://floatit.app/store/demo", 25)[0].slice(0,10).join("");
  const b = makeMatrix("https://floatit.app/store/demo", 25)[0].slice(0,10).join("");
  assert("pseudo‑QR deterministic", a === b, `${a} vs ${b}`);

  // Test 4: cart total calculation on sample items
  const sample = [{ price: 100, qty: 2 }, { price: 50, qty: 1 }];
  const subtotal = sample.reduce((s,i)=>s+i.price*i.qty,0);
  assert("cart subtotal", subtotal === 250, subtotal);

  return (
    <Section>
      <Card title="Test Panel (runtime)">
        <div style={{ display: "grid", gap: 8 }}>
          {results.map((r,i)=> (
            <div key={i} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", border: "1px solid #e5e7eb", borderRadius: 12, padding: 8, background: r.pass ? "#ecfdf5" : "#fef2f2", color: r.pass ? "#065f46" : "#991b1b" }}>
              <strong>{r.pass ? "✅ PASS" : "❌ FAIL"}</strong>
              <div style={{ flex: 1, marginLeft: 10 }}>{r.name}</div>
              <code style={{ fontSize: 12, color: r.pass ? "#065f46" : "#991b1b" }}>{String(r.details)}</code>
            </div>
          ))}
        </div>
      </Card>
    </Section>
  );
}

// ---------------------- Root App ---------------------------
export default function FloatitApp() {
  const [view, setView] = useState("landing");
  const [openSendMoney, setOpenSendMoney] = useState(false);
  const [merchant, setMerchant] = useState(null);

  const onCreated = (m) => { setMerchant(m); setView("dashboard"); };

  return (
    <div>
      <NavBar view={view} onNavigate={setView} hasMerchant={!!merchant} />

      {view === "landing" && (
        <Landing onGetStarted={()=>setView("signup")} openSendMoney={openSendMoney} setOpenSendMoney={setOpenSendMoney} />
      )}

      {view === "signup" && (
        <Signup onCreated={onCreated} />
      )}

      {merchant && view === "dashboard" && (
        <Dashboard merchant={merchant} setMerchant={setMerchant} onGoStore={()=>setView("store")} />
      )}

      {merchant && view === "store" && (
        <Storefront merchant={merchant} />
      )}

      <TestsPanel merchant={merchant} />

      <footer style={{ textAlign: "center", color: "#9ca3af", padding: "2rem 1rem" }}>
        Floatit © {new Date().getFullYear()} — Unified mobile + web platform for instant payments & commerce.
      </footer>
    </div>
  );
}
