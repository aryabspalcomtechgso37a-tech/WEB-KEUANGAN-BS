/* ============================================================
   TABUNGAN — app.js  (main application, requires auth.js)
   ============================================================ */
'use strict';

/* ---- Auth guard: cek login dulu ---- */
const session = window.AuthSystem.requireAuth();
if (!session) throw new Error('redirect'); /* stop execution, redirect handled */

/* ---- Constants ---- */
/* Kategori GLOBAL — satu daftar yang dipakai bersama oleh
   transaksi 'masuk' maupun 'keluar'. Kategori yang sama otomatis
   tersedia untuk Masuk & Keluar, saldo bersih per kategori bisa dihitung. */
const DEFAULT_CATEGORIES = [
  { id: 'shopeefood', name: 'ShopeeFood', icon: '🛵' },
  { id: 'bitcoin',    name: 'Bitcoin',    icon: '₿'  },
  { id: 'rekening',   name: 'Rekening',   icon: '🏦' },
  { id: 'pd_per_1',   name: 'PD PER 1',   icon: '🗓️' },
  { id: 'pd_per_30',  name: 'PD PER 30',  icon: '🗓️' },
  { id: 'makan',      name: 'Makan',      icon: '🍔' },
  { id: 'kebutuhan',  name: 'Kebutuhan',  icon: '🧺' }
];

const MONTHS_ID       = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
const MONTHS_SHORT_ID = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
const CAT_LIMIT       = 5;   /* max baris kategori sebelum "Lihat Semua" */
const TX_LIMIT        = 5;   /* max baris histori */
const PERIOD_LIMIT    = 10;  /* max baris keuangan (mode "Lihat Semua") */
const PERIOD_LIMIT_COMPACT = 3; /* baris default Keuangan sebelum "Lihat Semua" — disamakan tingginya dengan Statistik Bulanan */
const SCROLL_STEP     = 120; /* px per klik scroll */

/* ---- App state ---- */
let categories      = []; /* kosong di awal — kategori hanya muncul jika user tambah sendiri */
let transactions    = [];
let currentType     = 'masuk';
let catSegType      = 'terbaru';
let editingId       = null;
let activeFilter    = null;
let pendingIcon     = null;
let confirmCb       = null;
let periodType      = 'bulanan';
let periodShowAll   = false;
let expandedPeriods = new Set();
let chartType       = 'masuk';
let chartYear       = new Date().getFullYear();
let calViewYear, calViewMonth;
let selectedDateISO = null;
let catShowAll      = false;
let txShowAll       = false;
let currentUserId   = session.id;

/* ---- Investasi (Portofolio) state ----
   Aset SEKARANG memakai daftar `categories` yang sama dengan Kategori/History/
   Statistik/Keuangan, sehingga menambah "aset" di Portofolio otomatis muncul
   di fitur Kategori, dan sebaliknya. */
let investTx              = [];  /* [{id,assetId,type:'topup'|'profit'|'rugi'|'tarik',amount,avgPrice?,date,note,linkedTxId?}] */
let investPeriodType      = 'terbaru';
let expandedInvestPeriods = new Set();
let editingInvestId       = null;
let selectedInvestDateISO = null;
let investCalViewYear, investCalViewMonth;
let investAssetFilter     = 'semua';

/* ---- Pengelolaan Bisnis state ----
   Setiap bisnis (businesses[]) punya data MANDIRI sendiri (bahan, barang,
   transaksi, kategori, dst). Hanya "Modal Awal" & "Tarik Keuntungan" yang
   otomatis tersambung ke saldo utama (ledger `transactions`) — selebihnya
   (pembelian bahan, penjualan barang, biaya) murni internal per-bisnis. */
let businesses      = [];  /* [{id,name,icon}] daftar bisnis milik user */
let currentBizId    = null; /* bisnis yang sedang aktif/dilihat */
let bizTxFilterType  = 'semua'; /* semua|masuk|keluar — filter Riwayat Transaksi Bisnis */
let bizTxGranularity = 'bulanan'; /* harian|mingguan|bulanan — pengelompokan periode, sama seperti Keuangan */
let bizTxShowAll     = false;
let expandedBizTxPeriods = new Set();
const BIZ_TX_LIMIT        = 10;
const BIZ_TX_LIMIT_COMPACT = 3;

let bizCategories   = [];  /* [{id,name}] kategori bahan — bisa ditambah & dihapus */
let bizItems        = [];  /* [{id,name,categoryId,icon,harga,stok,satuan}] */
let bizStockLog     = [];  /* [{id,itemId,delta,resultStok,note,date,createdAt}] — riwayat perubahan stok */
let bizTx           = [];  /* [{id,type:'modal'|'pemasukan'|'biaya'|'tarik',amount,date,note}] */
let editingBizItemId = null;
let editingBizTxId   = null;
let pendingBizIcon    = null; /* icon sementara dr modal (data URL) sebelum disimpan */
let bizCatFilter      = 'semua';
let bizItemSearch     = '';
let bizItemSort       = 'default';
let bizStockModalMode = null;   /* 'plus' | 'minus' — aksi cepat atur stok */
let bizStockModalItemId = null;
let bizPeriodType     = 'keseluruhan'; /* harian|mingguan|bulanan|keseluruhan — filter Riwayat Transaksi Bisnis */
let selectedBizTxDateISO = null;
let bizTxCalViewYear, bizTxCalViewMonth;

/* ---- Barang Saya (barang jadi yang dijual) state ----
   Barang memakai kategori yang SAMA (bizCategories) dengan Bahan supaya
   kategori tetap satu sumber data. Setiap penjualan otomatis mengurangi
   stok barang & tercatat sebagai 2 baris tertaut di bizTx: 'pemasukan'
   (harga jual x qty) & 'biaya' (harga modal x qty, sbg HPP), sehingga
   Penghasilan Kotor/Bersih Bisnis & ledger utama (transactions) selalu
   sinkron dengan penjualan barang. */
let bizGoods          = [];  /* [{id,name,categoryId,icon,hargaModal,hargaJual,stok,satuan}] */
let bizGoodsSales     = [];  /* [{id,goodsId,qty,hargaJual,hargaModal,kotor,bersih,date,note,createdAt}] */
let editingBizGoodsId     = null;
let pendingBizGoodsIcon   = null; /* icon sementara dr modal (data URL) sebelum disimpan */
let pendingBizGoodsIconTargetId = null; /* id barang saat ganti foto langsung dari kartu */
let bizGoodsCatFilter     = 'semua';
let bizGoodsSearch        = '';
let bizGoodsSort          = 'default';
let bizGoodsStockModalItemId = null; /* item yg sedang direstock */
let bizGoodsSaleModalItemId  = null; /* item yg sedang dijual */
let selectedBizGoodsSaleDateISO = null;
let bizGoodsSaleCalViewYear, bizGoodsSaleCalViewMonth;
let bizGoodsPeriodType    = 'keseluruhan'; /* harian|mingguan|bulanan|keseluruhan — filter Riwayat Penjualan Barang */

/* ---- Tujuan Keuangan (Goals) state ---- */
let goals            = [];  /* [{id,name,target,icon}] */
let goalTx           = [];  /* [{id,goalId,type:'tambah'|'ambil',amount,date,note,linkedTxId?}] */
let goalFundType     = 'tambah';
let activeFundGoalId = null;
let goalFreq          = 'harian'; /* frekuensi menabung dipilih di modal tambah tujuan: harian|mingguan|bulanan */
const GOAL_CATEGORY_ID = 'tujuan_keuangan'; /* kategori bersama untuk transaksi tujuan keuangan */

/* ---- Helpers ---- */
const fmtRupiah    = n  => 'Rp ' + Math.round(n).toLocaleString('id-ID');
const fmtDateShort = d  => new Date(d + 'T00:00:00').toLocaleDateString('id-ID', { day:'numeric', month:'short', year:'numeric' });
const fmtDateLong  = d  => { const dt = new Date(d+'T00:00:00'); return `${dt.getDate()} ${MONTHS_ID[dt.getMonth()]} ${dt.getFullYear()}`; };
const toISO        = (y,m,d) => `${y}-${String(m+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
const uid          = () => Date.now().toString(36) + Math.random().toString(36).slice(2,7);

function iconHtml(icon) {
  if (icon && icon.startsWith('data:image')) return `<img src="${icon}" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:inherit;">`;
  return `<span>${icon || '📦'}</span>`;
}

/* ---- Toast ---- */
const toastEl = document.getElementById('toast');
function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  setTimeout(() => toastEl.classList.remove('show'), 2200);
}

/* ---- User greeting + logout ---- */
document.getElementById('userGreeting').textContent = `Halo, ${session.username} 👋`;
document.getElementById('logoutBtn').addEventListener('click', () => {
  window.AuthSystem.clearSession();
  window.location.href = 'login.html';
});

/* ---- Brand logo ganti foto ---- */
const brandMark      = document.getElementById('brandMark');
const brandEmoji     = document.getElementById('brandEmoji');
const brandImg       = document.getElementById('brandImg');
const brandFileInput = document.getElementById('brandFileInput');

async function loadBrandLogo() {
  try {
    const r = await window.storage.get(`brand_logo_${currentUserId}`);
    if (r && r.value) applyBrandLogo(r.value);
  } catch(_) {}
}
function applyBrandLogo(dataUrl) {
  brandEmoji.style.display = 'none';
  brandImg.src = dataUrl;
  brandImg.style.display = 'block';
}
brandMark.addEventListener('click', () => brandFileInput.click());
brandFileInput.addEventListener('change', function(e) {
  const file = e.target.files[0]; e.target.value = '';
  if (!file) return;
  const reader = new FileReader();
  reader.onload = ev => {
    const img = new Image();
    img.onload = () => {
      const S = 120, canvas = document.createElement('canvas');
      canvas.width = S; canvas.height = S;
      const ctx = canvas.getContext('2d');
      const scale = Math.max(S/img.width, S/img.height);
      const w = img.width*scale, h = img.height*scale;
      ctx.drawImage(img, (S-w)/2, (S-h)/2, w, h);
      const url = canvas.toDataURL('image/jpeg', 0.85);
      applyBrandLogo(url);
      window.storage.set(`brand_logo_${currentUserId}`, url);
      showToast('Logo diperbarui ✓');
    };
    img.src = ev.target.result;
  };
  reader.readAsDataURL(file);
});

/* ---- Confirm modal ---- */
function showConfirm(title, msg, cb, okLabel='Hapus') {
  document.getElementById('confirmTitle').textContent = title;
  document.getElementById('confirmMsg').textContent   = msg;
  document.getElementById('confirmOkBtn').textContent = okLabel;
  confirmCb = cb;
  document.getElementById('confirmOverlay').classList.add('show');
}
document.getElementById('confirmCancelBtn').addEventListener('click', () => {
  document.getElementById('confirmOverlay').classList.remove('show'); confirmCb = null;
});
document.getElementById('confirmOkBtn').addEventListener('click', () => {
  document.getElementById('confirmOverlay').classList.remove('show');
  const cb = confirmCb; confirmCb = null; if (cb) cb();
});
document.getElementById('confirmOverlay').addEventListener('click', e => {
  if (e.target.id === 'confirmOverlay') { document.getElementById('confirmOverlay').classList.remove('show'); confirmCb = null; }
});

/* ---- Storage (per-user keys) ---- */
const KEY_CAT      = () => `categories_${currentUserId}`;
const KEY_TX       = () => `transactions_${currentUserId}`;
const KEY_ASSETS   = () => `assets_${currentUserId}`; /* legacy — dibaca sekali untuk migrasi, lalu tidak dipakai lagi */
const KEY_INVESTTX = () => `investtx_${currentUserId}`;
const KEY_GOALS    = () => `goals_${currentUserId}`;
const KEY_GOALTX   = () => `goaltx_${currentUserId}`;
const KEY_BIZLIST     = () => `bizlist_${currentUserId}`;       /* daftar bisnis [{id,name,icon}] */
const KEY_ACTIVE_BIZ  = () => `activebiz_${currentUserId}`;     /* id bisnis terakhir dibuka */
const KEY_BIZCAT   = () => `bizcat_${currentUserId}_${currentBizId}`;
const KEY_BIZITEMS = () => `bizitems_${currentUserId}_${currentBizId}`;
const KEY_BIZSTOCKLOG = () => `bizstocklog_${currentUserId}_${currentBizId}`;
const KEY_BIZTX    = () => `biztx_${currentUserId}_${currentBizId}`;
const KEY_BIZGOODS      = () => `bizgoods_${currentUserId}_${currentBizId}`;
const KEY_BIZGOODSSALES = () => `bizgoodssales_${currentUserId}_${currentBizId}`;
/* Kunci LAMA (sebelum multi-bisnis) — dibaca sekali untuk migrasi ke bisnis "default" */
const KEY_BIZCAT_OLD    = () => `bizcat_${currentUserId}`;
const KEY_BIZITEMS_OLD  = () => `bizitems_${currentUserId}`;
const KEY_BIZSTOCKLOG_OLD = () => `bizstocklog_${currentUserId}`;
const KEY_BIZTX_OLD     = () => `biztx_${currentUserId}`;
const KEY_BIZGOODS_OLD      = () => `bizgoods_${currentUserId}`;
const KEY_BIZGOODSSALES_OLD = () => `bizgoodssales_${currentUserId}`;

async function loadData() {
  let idMap = null;
  try {
    const c = await window.storage.get(KEY_CAT());
    if (c && c.value) {
      const parsed = JSON.parse(c.value);
      if (Array.isArray(parsed)) {
        /* Kategori yang sudah dihapus user TIDAK dikembalikan lagi —
           daftar disimpan apa adanya sesuai pilihan user. */
        categories = parsed;
      } else if (parsed && typeof parsed === 'object') {
        /* Data lama: { masuk: [...], keluar: [...] }. Gabungkan jadi
           satu daftar global, dedup berdasarkan nama (case-insensitive). */
        const merged = [], seenByName = new Map();
        idMap = {};
        [...(parsed.masuk || []), ...(parsed.keluar || [])].forEach(cat => {
          const key = (cat.name || '').trim().toLowerCase();
          if (seenByName.has(key)) {
            idMap[cat.id] = seenByName.get(key);
          } else {
            seenByName.set(key, cat.id);
            idMap[cat.id] = cat.id;
            merged.push(cat);
          }
        });
        categories = merged; /* jika kosong, biarkan kosong (bukan diisi kategori default) */
      }
    }
  } catch(_) {}
  try { const t = await window.storage.get(KEY_TX());  if (t && t.value) transactions = JSON.parse(t.value); } catch(_) { transactions = []; }
  if (idMap) {
    transactions.forEach(tx => { if (idMap[tx.category] !== undefined) tx.category = idMap[tx.category]; });
    await saveCategories();
    await saveTransactions();
  }
  /* Migrasi: aset lama (fitur Portofolio) digabung ke daftar `categories`
     supaya aset & kategori jadi SATU daftar yang sama di semua fitur. */
  try {
    const a = await window.storage.get(KEY_ASSETS());
    if (a && a.value) {
      const oldAssets = JSON.parse(a.value);
      if (Array.isArray(oldAssets) && oldAssets.length) {
        let changed = false;
        oldAssets.forEach(asset => {
          const existsById   = categories.find(c => c.id === asset.id);
          const existsByName = categories.find(c => c.name.toLowerCase() === (asset.name||'').toLowerCase());
          if (!existsById && !existsByName) { categories.push({ id: asset.id, name: asset.name, icon: asset.icon || '📦' }); changed = true; }
        });
        if (changed) await saveCategories();
        await window.storage.delete(KEY_ASSETS()); /* selesai migrasi, hapus data lama */
      }
    }
  } catch(_) {}
  try { const it = await window.storage.get(KEY_INVESTTX()); if (it && it.value) investTx = JSON.parse(it.value); } catch(_) { investTx = []; }
  try { const g  = await window.storage.get(KEY_GOALS());    if (g  && g.value)  goals    = JSON.parse(g.value);  } catch(_) { goals    = []; }
  try { const gt = await window.storage.get(KEY_GOALTX());   if (gt && gt.value) goalTx   = JSON.parse(gt.value); } catch(_) { goalTx   = []; }
  await loadBusinessList();
  await loadBizData();
  initChartYear();
  await loadBrandLogo();
  render();
}

/* ============================================================
   MULTI-BISNIS: daftar bisnis + migrasi data lama (single-business)
   ============================================================ */
async function loadBusinessList() {
  try {
    const bl = await window.storage.get(KEY_BIZLIST());
    if (bl && bl.value) businesses = JSON.parse(bl.value);
  } catch(_) { businesses = []; }

  /* Migrasi: kalau belum ada daftar bisnis tapi ada data bisnis lama
     (format sebelum multi-bisnis), pindahkan jadi bisnis "Bisnis Saya". */
  if (!businesses.length) {
    let hadOldData = false;
    const defaultBizId = 'default';
    try {
      const oldPairs = [
        [KEY_BIZCAT_OLD(),        `bizcat_${currentUserId}_${defaultBizId}`],
        [KEY_BIZITEMS_OLD(),      `bizitems_${currentUserId}_${defaultBizId}`],
        [KEY_BIZSTOCKLOG_OLD(),   `bizstocklog_${currentUserId}_${defaultBizId}`],
        [KEY_BIZTX_OLD(),         `biztx_${currentUserId}_${defaultBizId}`],
        [KEY_BIZGOODS_OLD(),      `bizgoods_${currentUserId}_${defaultBizId}`],
        [KEY_BIZGOODSSALES_OLD(), `bizgoodssales_${currentUserId}_${defaultBizId}`]
      ];
      for (const [oldKey, newKey] of oldPairs) {
        const r = await window.storage.get(oldKey);
        if (r && r.value) { await window.storage.set(newKey, r.value); hadOldData = true; }
      }
    } catch(_) {}
    businesses = [{ id: defaultBizId, name: 'Bisnis Saya', icon: '🏪' }];
    await saveBusinessList();
    currentBizId = defaultBizId;
    await saveActiveBiz();
  }

  if (!currentBizId) {
    try {
      const ab = await window.storage.get(KEY_ACTIVE_BIZ());
      if (ab && ab.value && businesses.find(b => b.id === ab.value)) currentBizId = ab.value;
    } catch(_) {}
  }
  if (!currentBizId || !businesses.find(b => b.id === currentBizId)) {
    currentBizId = businesses[0].id;
    await saveActiveBiz();
  }
}
async function saveBusinessList() { try { await window.storage.set(KEY_BIZLIST(), JSON.stringify(businesses)); } catch(_) { showToast('Gagal simpan daftar bisnis'); } }
async function saveActiveBiz()    { try { await window.storage.set(KEY_ACTIVE_BIZ(), currentBizId); } catch(_) {} }

/* ---- Muat data bisnis yang sedang aktif (dipanggil saat load awal & saat ganti bisnis) ---- */
async function loadBizData() {
  try { const bc = await window.storage.get(KEY_BIZCAT());   if (bc && bc.value) bizCategories = JSON.parse(bc.value); else bizCategories = []; } catch(_) { bizCategories = []; }
  try { const bi = await window.storage.get(KEY_BIZITEMS()); if (bi && bi.value) bizItems      = JSON.parse(bi.value); else bizItems = []; } catch(_) { bizItems      = []; }
  try { const bl = await window.storage.get(KEY_BIZSTOCKLOG()); if (bl && bl.value) bizStockLog = JSON.parse(bl.value); else bizStockLog = []; } catch(_) { bizStockLog = []; }
  try { const bt = await window.storage.get(KEY_BIZTX());    if (bt && bt.value) bizTx         = JSON.parse(bt.value); else bizTx = []; } catch(_) { bizTx         = []; }
  try { const bg = await window.storage.get(KEY_BIZGOODS());      if (bg && bg.value) bizGoods      = JSON.parse(bg.value); else bizGoods = []; } catch(_) { bizGoods      = []; }
  try { const bgs = await window.storage.get(KEY_BIZGOODSSALES()); if (bgs && bgs.value) bizGoodsSales = JSON.parse(bgs.value); else bizGoodsSales = []; } catch(_) { bizGoodsSales = []; }
  /* reset state UI lokal supaya tidak "bocor" antar bisnis */
  bizCatFilter = 'semua'; bizItemSearch = ''; bizItemSort = 'default';
  bizGoodsCatFilter = 'semua'; bizGoodsSearch = ''; bizGoodsSort = 'default';
  bizTxFilterType = 'semua'; bizTxShowAll = false; expandedBizTxPeriods = new Set();
  bizGoodsPeriodType = 'keseluruhan';
}
async function switchBusiness(bizId) {
  if (bizId === currentBizId) return;
  currentBizId = bizId;
  await saveActiveBiz();
  await loadBizData();
  renderBizAll();
  showToast(`Beralih ke bisnis "${(businesses.find(b=>b.id===bizId)||{}).name || ''}" ✓`);
}
function renderBizAll() {
  renderBizSwitcher();
  renderBizCatChips();
  renderBizItemList();
  renderBizGoodsCatChips();
  renderBizGoodsList();
  renderBizGoodsSaleList();
  renderBizFinance();
  renderBizTxList();
}
async function saveCategories()   { try { await window.storage.set(KEY_CAT(), JSON.stringify(categories)); } catch(_) { showToast('Gagal simpan kategori'); } }
async function saveTransactions() { try { await window.storage.set(KEY_TX(),  JSON.stringify(transactions)); } catch(_) { showToast('Gagal simpan transaksi'); } }
async function saveInvestTx()     { try { await window.storage.set(KEY_INVESTTX(), JSON.stringify(investTx)); } catch(_) { showToast('Gagal simpan transaksi investasi'); } }
async function saveGoals()        { try { await window.storage.set(KEY_GOALS(),    JSON.stringify(goals));    } catch(_) { showToast('Gagal simpan tujuan keuangan'); } }
async function saveGoalTx()       { try { await window.storage.set(KEY_GOALTX(),   JSON.stringify(goalTx));   } catch(_) { showToast('Gagal simpan dana tujuan'); } }
async function saveBizCategories(){ try { await window.storage.set(KEY_BIZCAT(),   JSON.stringify(bizCategories)); } catch(_) { showToast('Gagal simpan kategori bahan'); } }
async function saveBizItems()     { try { await window.storage.set(KEY_BIZITEMS(), JSON.stringify(bizItems));      } catch(_) { showToast('Gagal simpan bahan'); } }
async function saveBizStockLog()  { try { await window.storage.set(KEY_BIZSTOCKLOG(), JSON.stringify(bizStockLog)); } catch(_) { showToast('Gagal simpan riwayat stok'); } }
async function saveBizTx()        { try { await window.storage.set(KEY_BIZTX(),    JSON.stringify(bizTx));         } catch(_) { showToast('Gagal simpan transaksi bisnis'); } }
async function saveBizGoods()      { try { await window.storage.set(KEY_BIZGOODS(),      JSON.stringify(bizGoods));      } catch(_) { showToast('Gagal simpan barang'); } }
async function saveBizGoodsSales() { try { await window.storage.set(KEY_BIZGOODSSALES(), JSON.stringify(bizGoodsSales)); } catch(_) { showToast('Gagal simpan riwayat penjualan'); } }

/* ---- Helper: pastikan sebuah kategori tersedia (dipakai lintas fitur) ---- */
function ensureCategory(id, name, icon) {
  let cat = categories.find(c => c.id === id);
  if (!cat) { cat = { id, name, icon }; categories.push(cat); }
  return cat;
}

/* ---- Master render ---- */
function render() {
  renderHero();
  renderCatBreakdown();
  renderFilterCategoryOptions();
  renderTxList();
  renderPeriodList();
  renderChart();
  renderInvestAssetFilterOptions();
  renderInvestSummary();
  renderAssetCards();
  renderInvestPeriodList();
  renderGoalList();
  renderBizAll();
}

/* ============================================================
   LINKING: transaksi Portofolio & Tujuan Keuangan otomatis
   tercatat juga di ledger utama (transactions) supaya History,
   Kategori, Statistik Bulanan & Keuangan selalu sinkron.
   ============================================================ */
function upsertLinkedTx({ id, type, category, amount, date, note, source }) {
  let tx = transactions.find(t => t.id === id);
  if (tx) { tx.type=type; tx.category=category; tx.amount=amount; tx.date=date; tx.note=note; tx.autoLinked=source||tx.autoLinked||true; }
  else transactions.push({ id, type, category, amount, date, note, autoLinked: source || true });
}
function removeLinkedTx(id) { transactions = transactions.filter(t => t.id !== id); }

/* ---- Hero ---- */
function renderHero() {
  let masuk = 0, keluar = 0;
  transactions.forEach(t => t.type === 'masuk' ? masuk += t.amount : keluar += t.amount);
  document.getElementById('totalMasuk').textContent  = fmtRupiah(masuk);
  document.getElementById('totalKeluar').textContent = fmtRupiah(keluar);
  document.getElementById('totalSaldo').textContent  = fmtRupiah(masuk - keluar);
  document.getElementById('txCount').textContent     = transactions.length + ' transaksi';
}

/* ---- Scroll helpers ---- */
function bindScroll(upId, downId, listId, step) {
  const up   = document.getElementById(upId);
  const down = document.getElementById(downId);
  const list = document.getElementById(listId);
  if (!up || !down || !list) return;
  up.addEventListener('click',   () => { list.scrollBy({ top: -step, behavior: 'smooth' }); });
  down.addEventListener('click', () => { list.scrollBy({ top:  step, behavior: 'smooth' }); });
}

/* ---- Category breakdown ---- */
function renderCatBreakdown() {
  const wrap   = document.getElementById('catBreakdown');
  const seeBar = document.getElementById('catSeeAllBar');
  const seeBtn = document.getElementById('catSeeAll');
  const hint   = document.getElementById('catHint');

  if (hint) {
    hint.textContent = catSegType === 'terbaru'
      ? ''
      : `Total ${catSegType === 'masuk' ? 'uang masuk' : 'uang keluar'}`;
  }

  if (!categories.length) { wrap.innerHTML = `<div class="empty"><div class="e-icon">📭</div>Belum ada kategori.</div>`; seeBar.style.display='none'; return; }

  /* Hitung total masuk & keluar per kategori */
  const masukTotals = {}, keluarTotals = {};
  categories.forEach(c => { masukTotals[c.id] = 0; keluarTotals[c.id] = 0; });
  transactions.forEach(t => {
    if (!(t.category in masukTotals)) { masukTotals[t.category] = 0; keluarTotals[t.category] = 0; }
    if (t.type === 'masuk') masukTotals[t.category] += t.amount; else keluarTotals[t.category] += t.amount;
  });

  let rows, max, html;

  if (catSegType === 'terbaru') {
    rows = categories.map(c => {
      const m = masukTotals[c.id] || 0, k = keluarTotals[c.id] || 0;
      return { ...c, masuk: m, keluar: k, net: m - k, total: Math.abs(m - k) };
    }).sort((a, b) => b.total - a.total);
    max = Math.max(1, ...rows.map(r => r.total));
    const shown = catShowAll ? rows : rows.slice(0, CAT_LIMIT);
    html = shown.map(r => {
      const netColor = r.net >= 0 ? 'var(--income)' : 'var(--expense)';
      return `
      <div class="cat-box ${activeFilter===r.id?'active-filter':''}" data-cat="${r.id}">
        <div class="cat-box-icon" data-icon-cat="${r.id}" title="Klik untuk ganti foto">
          ${iconHtml(r.icon)}<span class="icon-edit-badge">📷</span>
        </div>
        <div class="cat-box-body">
          <div class="cat-box-name">${r.name}</div>
          <div class="cat-box-sub"><span class="in">⬆ ${fmtRupiah(r.masuk)}</span> &nbsp;·&nbsp; <span class="out">⬇ ${fmtRupiah(r.keluar)}</span></div>
          <div class="bar-track"><div class="bar-fill" style="width:${(r.total/max*100).toFixed(1)}%;background:${netColor};"></div></div>
        </div>
        <div class="cat-box-amount" style="color:${netColor}">${r.net>=0?'+':'-'} ${fmtRupiah(Math.abs(r.net))}</div>
        <button class="cat-del-btn" data-del-cat="${r.id}">✕</button>
      </div>`;
    }).join('');
  } else {
    const color      = catSegType === 'masuk' ? 'var(--income)' : 'var(--expense)';
    const totalsMap  = catSegType === 'masuk' ? masukTotals : keluarTotals;
    rows = categories.map(c => ({ ...c, total: totalsMap[c.id] || 0 })).sort((a, b) => b.total - a.total);
    max = Math.max(1, ...rows.map(r => r.total));
    const shown = catShowAll ? rows : rows.slice(0, CAT_LIMIT);
    html = shown.map(r => `
      <div class="cat-box ${activeFilter===r.id?'active-filter':''}" data-cat="${r.id}">
        <div class="cat-box-icon" data-icon-cat="${r.id}" title="Klik untuk ganti foto">
          ${iconHtml(r.icon)}<span class="icon-edit-badge">📷</span>
        </div>
        <div class="cat-box-body">
          <div class="cat-box-name">${r.name}</div>
          <div class="bar-track"><div class="bar-fill" style="width:${(r.total/max*100).toFixed(1)}%;background:${color};"></div></div>
        </div>
        <div class="cat-box-amount" style="color:${color}">${fmtRupiah(r.total)}</div>
        <button class="cat-del-btn" data-del-cat="${r.id}">✕</button>
      </div>`).join('');
  }

  wrap.innerHTML = html;

  if (rows.length > CAT_LIMIT) {
    seeBar.style.display = 'block';
    seeBtn.textContent   = catShowAll ? 'Sembunyikan' : `Lihat Semua Kategori (${rows.length})`;
  } else {
    seeBar.style.display = 'none';
  }
}
document.getElementById('catSeeAll').addEventListener('click', () => { catShowAll = !catShowAll; renderCatBreakdown(); });

/* ---- Filter options ---- */
function renderFilterCategoryOptions() {
  const optsHtml = categories.map(c => `<option value="${c.id}">${c.icon && c.icon.startsWith('data:image') ? '🖼️' : c.icon} ${c.name}</option>`).join('');

  const sel = document.getElementById('filterCategory');
  const cur = sel.value;
  sel.innerHTML = '<option value="semua">Semua kategori</option>' + optsHtml;
  if ([...categories.map(o=>o.id),'semua'].includes(cur)) sel.value = cur;

  const periodSel = document.getElementById('periodCatFilter');
  if (periodSel) {
    const curP = periodSel.value;
    periodSel.innerHTML = '<option value="semua">Semua kategori</option>' + optsHtml;
    if ([...categories.map(o=>o.id),'semua'].includes(curP)) periodSel.value = curP;
  }
}

/* ---- Transaction item HTML ---- */
function buildTxItemHtml(t) {
  const catInfo = categories.find(c=>c.id===t.category) || {name:'Lainnya',icon:'📦'};
  return `
    <div class="tx-item" data-id="${t.id}">
      <div class="tx-icon ${t.type}">${iconHtml(catInfo.icon)}</div>
      <div class="tx-mid">
        <div class="cat">${catInfo.name}${t.autoLinked==='goal'?' · <span style="font-weight:600;color:var(--muted);">Tujuan Keuangan</span>':(t.autoLinked?' · <span style="font-weight:600;color:var(--muted);">Investasi</span>':'')}</div>
        <div class="note">${t.note||'—'}</div>
      </div>
      <div class="tx-right">
        <div class="amt ${t.type}">${t.type==='masuk'?'+':'-'} ${fmtRupiah(t.amount)}</div>
        <div class="date">${fmtDateShort(t.date)}</div>
      </div>
      <button class="tx-del" data-del="${t.id}">✕</button>
    </div>`;
}

/* Item investasi (profit/rugi — tanpa efek kas) ditampilkan di History
   supaya "apapun yang ditambahkan" tetap terlihat di satu linimasa. */
function buildInvestAsHistoryItem(t) {
  const asset = categories.find(a => a.id === t.assetId) || { name: 'Aset', icon: '📦' };
  const meta  = INVEST_TYPE_META[t.type] || { label: t.type, cls: 'keluar', sign: '-' };
  return `
    <div class="tx-item" data-investid="${t.id}">
      <div class="tx-icon ${meta.cls}">${iconHtml(asset.icon)}</div>
      <div class="tx-mid">
        <div class="cat">${asset.name} · <span style="font-weight:600;color:var(--muted);">${meta.label} (Investasi)</span></div>
        <div class="note">${t.note||'—'}${t.avgPrice?` · Harga rata-rata ${fmtRupiah(t.avgPrice)}`:''}</div>
      </div>
      <div class="tx-right">
        <div class="amt ${meta.cls}">${meta.sign} ${fmtRupiah(t.amount)}</div>
        <div class="date">${fmtDateShort(t.date)}</div>
      </div>
      <button class="tx-del" data-delinvest="${t.id}">✕</button>
    </div>`;
}

/* ---- Transaction list ---- */
function renderTxList() {
  const listEl = document.getElementById('txList');
  const seeBar = document.getElementById('txSeeAllBar');
  const seeBtn = document.getElementById('txSeeAll');
  const ftype  = document.getElementById('filterType').value;
  const fcat   = document.getElementById('filterCategory').value;

  if (ftype === 'investasi') {
    let invList = [...investTx.filter(t => t.type === 'profit' || t.type === 'rugi')];
    if (fcat !== 'semua') invList = invList.filter(t => t.assetId === fcat);
    invList.sort((a,b) => new Date(b.date) - new Date(a.date));
    if (!invList.length) { listEl.innerHTML = `<div class="empty"><div class="e-icon">📈</div>Belum ada catatan profit/rugi investasi.</div>`; seeBar.style.display='none'; return; }
    const shown = txShowAll ? invList : invList.slice(0, TX_LIMIT);
    listEl.innerHTML = shown.map(buildInvestAsHistoryItem).join('');
    seeBar.style.display = invList.length > TX_LIMIT ? 'block' : 'none';
    seeBtn.textContent = txShowAll ? 'Sembunyikan' : `Lihat Semua Transaksi (${invList.length})`;
    return;
  }

  let filtered = [...transactions];
  if (ftype !== 'semua') filtered = filtered.filter(t => t.type === ftype);
  if (fcat  !== 'semua') filtered = filtered.filter(t => t.category === fcat);
  filtered.sort((a,b) => new Date(b.date) - new Date(a.date));

  if (!filtered.length) { listEl.innerHTML = `<div class="empty"><div class="e-icon">🗒️</div>Belum ada transaksi.</div>`; seeBar.style.display='none'; return; }

  const shown = txShowAll ? filtered : filtered.slice(0, TX_LIMIT);
  listEl.innerHTML = shown.map(buildTxItemHtml).join('');

  if (filtered.length > TX_LIMIT) {
    seeBar.style.display = 'block';
    seeBtn.textContent   = txShowAll ? 'Sembunyikan' : `Lihat Semua Transaksi (${filtered.length})`;
  } else {
    seeBar.style.display = 'none';
  }
}
document.getElementById('txSeeAll').addEventListener('click', () => { txShowAll = !txShowAll; renderTxList(); });

/* ---- TX click handler ---- */
function handleTxItemClick(e) {
  const delInvestId = e.target.closest('[data-delinvest]')?.dataset.delinvest;
  if (delInvestId) {
    showConfirm('Hapus Catatan Investasi?', 'Data akan dihapus permanen.', async () => {
      investTx = investTx.filter(t => t.id !== delInvestId);
      await saveInvestTx(); render(); showToast('Catatan investasi dihapus');
    }); return;
  }
  const delId = e.target.closest('[data-del]')?.dataset.del;
  if (delId) {
    showConfirm('Hapus Transaksi?', 'Data akan dihapus permanen.', async () => {
      const wasAuto = transactions.find(t => t.id === delId)?.autoLinked;
      transactions = transactions.filter(t => t.id !== delId);
      if (wasAuto === 'invest' || wasAuto === true) {
        const srcInv = investTx.find(t => linkedInvestTxId(t.id) === delId);
        if (srcInv) { investTx = investTx.filter(t => t.id !== srcInv.id); await saveInvestTx(); }
      } else if (wasAuto === 'goal') {
        const srcGoal = goalTx.find(t => linkedGoalTxId(t.id) === delId);
        if (srcGoal) { goalTx = goalTx.filter(t => t.id !== srcGoal.id); await saveGoalTx(); }
      }
      await saveTransactions(); render(); showToast('Transaksi dihapus');
    }); return;
  }
  const investItem = e.target.closest('.tx-item[data-investid]');
  if (investItem) { const t = investTx.find(x => x.id === investItem.dataset.investid); if (t) openInvestModal(t); return; }
  const item = e.target.closest('.tx-item');
  if (!item) return;
  const tx = transactions.find(t => t.id === item.dataset.id);
  if (tx) openModal(tx);
}
document.getElementById('txList').addEventListener('click', handleTxItemClick);

/* ---- Cat segment ---- */
document.getElementById('catSegment').addEventListener('click', e => {
  const btn = e.target.closest('button'); if (!btn) return;
  catSegType = btn.dataset.type; catShowAll = false; activeFilter = null;
  document.querySelectorAll('#catSegment button').forEach(b => b.classList.toggle('active', b===btn));
  renderCatBreakdown();
});

/* ---- Cat breakdown clicks ---- */
document.getElementById('catBreakdown').addEventListener('click', e => {
  const delBtn = e.target.closest('[data-del-cat]');
  if (delBtn) {
    const catId = delBtn.dataset.delCat;
    const used       = transactions.some(t => t.category === catId);
    const usedInvest = investTx.some(t => t.assetId === catId);
    const usedGoal   = catId === GOAL_CATEGORY_ID && goalTx.length > 0;
    let msg = 'Hapus kategori ini?';
    if (usedInvest) msg = 'Kategori ini dipakai sebagai aset di Portofolio. Transaksi investasinya akan tetap ada tapi tidak lagi muncul di daftar aset.';
    else if (usedGoal) msg = 'Kategori ini dipakai oleh transaksi Tujuan Keuangan. Sebaiknya jangan dihapus.';
    else if (used) msg = 'Kategori ini masih punya transaksi masuk/keluar, yang akan tampil sebagai "Lainnya".';
    showConfirm('Hapus Kategori?', msg,
      async () => {
        categories = categories.filter(c => c.id !== catId);
        await saveCategories();
        if (activeFilter === catId) activeFilter = null;
        renderCatBreakdown(); renderFilterCategoryOptions(); renderTxList();
        renderInvestAssetFilterOptions(); renderInvestSummary(); renderAssetCards(); renderInvestPeriodList();
        showToast('Kategori dihapus');
      }); return;
  }
  const iconEl = e.target.closest('[data-icon-cat]');
  if (iconEl) { e.stopPropagation(); pendingIcon = {id: iconEl.dataset.iconCat}; document.getElementById('iconFileInput').click(); return; }
  const box = e.target.closest('.cat-box'); if (!box) return;
  const catId = box.dataset.cat; activeFilter = catId;
  document.getElementById('filterType').value = catSegType === 'terbaru' ? 'semua' : catSegType;
  renderFilterCategoryOptions();
  document.getElementById('filterCategory').value = catId;
  renderCatBreakdown(); renderTxList();
  document.getElementById('historyCard').scrollIntoView({behavior:'smooth', block:'start'});
});

/* ---- Icon file change ---- */
document.getElementById('iconFileInput').addEventListener('change', function(e) {
  const file = e.target.files[0]; e.target.value = '';
  if (!file || !pendingIcon) return;
  const reader = new FileReader();
  reader.onload = ev => {
    const img = new Image();
    img.onload = () => {
      const S = 120, canvas = document.createElement('canvas');
      canvas.width = S; canvas.height = S;
      const ctx = canvas.getContext('2d');
      const scale = Math.max(S/img.width, S/img.height);
      const w = img.width*scale, h = img.height*scale;
      ctx.drawImage(img, (S-w)/2, (S-h)/2, w, h);
      const url = canvas.toDataURL('image/jpeg', 0.85);
      const target = pendingIcon; pendingIcon = null;
      const cat = categories.find(c => c.id === target.id);
      if (cat) { cat.icon = url; saveCategories(); renderCatBreakdown(); renderTxList(); renderPeriodList(); showToast('Foto kategori diperbarui ✓'); }
    };
    img.onerror = () => showToast('Gagal membaca gambar');
    img.src = ev.target.result;
  };
  reader.onerror = () => showToast('Gagal membaca file');
  reader.readAsDataURL(file);
});

/* ---- Filters ---- */
document.getElementById('filterType').addEventListener('change', () => { activeFilter=null; txShowAll=false; renderFilterCategoryOptions(); renderCatBreakdown(); renderTxList(); });
document.getElementById('filterCategory').addEventListener('change', () => { activeFilter=null; txShowAll=false; renderCatBreakdown(); renderTxList(); });

/* ---- Period (Keuangan) ---- */

/* Generic grouper by harian/mingguan/bulanan, reused by Keuangan & Portofolio */
function groupByPeriod(list, type) {
  const groups = {};
  list.forEach(t => {
    const d = new Date(t.date+'T00:00:00');
    const y = d.getFullYear(), m = d.getMonth(), day = d.getDate();
    let key, label, sortKey;
    if (type === 'harian')    { key=t.date; label=fmtDateLong(t.date); sortKey=t.date; }
    else if (type==='mingguan') { const w=Math.min(4,Math.ceil(day/7)); key=`${y}-${m}-w${w}`; label=`Minggu ke-${w} ${MONTHS_ID[m]} ${y}`; sortKey=`${y}-${String(m).padStart(2,'0')}-${w}`; }
    else { key=`${y}-${m}`; label=`${MONTHS_ID[m]} ${y}`; sortKey=`${y}-${String(m).padStart(2,'0')}`; }
    if (!groups[key]) groups[key] = {label, sortKey, items:[]};
    groups[key].items.push(t);
  });
  return Object.values(groups).sort((a,b) => b.sortKey.localeCompare(a.sortKey));
}

/* Read current drill-down filters (jenis + kategori) for Keuangan */
function getFilteredMainTx() {
  const ft = document.getElementById('periodTypeFilter').value;
  const fc = document.getElementById('periodCatFilter').value;
  let list = [...transactions];
  if (ft !== 'semua') list = list.filter(t => t.type === ft);
  if (fc !== 'semua') list = list.filter(t => t.category === fc);
  return { list, ft, fc };
}

function getPeriodGroups(type, list) {
  const src = list || transactions;
  return groupByPeriod(src, type).map(g => {
    let masuk = 0, keluar = 0;
    g.items.forEach(t => { if (t.type === 'masuk') masuk += t.amount; else keluar += t.amount; });
    return { ...g, masuk, keluar };
  });
}

function renderPeriodList() {
  const wrap   = document.getElementById('periodList');
  const hint   = document.getElementById('periodHint');
  const seeBar = document.getElementById('periodSeeAllBar');
  const seeBtn = document.getElementById('periodSeeAll');
  const { list, ft, fc } = getFilteredMainTx();
  const groups = getPeriodGroups(periodType, list);

  if (hint) {
    if (ft === 'semua' && fc === 'semua') {
      hint.textContent = '';
    } else {
      const catName   = fc === 'semua' ? '' : (categories.find(c => c.id === fc)?.name || '');
      const typeLabel = ft === 'semua' ? 'Masuk & Keluar' : (ft === 'masuk' ? 'Uang Masuk' : 'Uang Keluar');
      const totalAll  = list.reduce((s,t) => s + t.amount, 0);
      hint.textContent = `${typeLabel}${catName ? ' · ' + catName : ''} — Total: ${fmtRupiah(totalAll)} (${list.length} transaksi)`;
    }
  }

  if (!groups.length) { wrap.innerHTML = `<div class="empty"><div class="e-icon">🗂️</div>Belum ada data.</div>`; seeBar.style.display='none'; return; }

  /* Kompak secara default (disamakan tingginya dengan Statistik Bulanan);
     "Lihat Semua" membuka sampai PERIOD_LIMIT baris. */
  const shown = periodShowAll ? groups.slice(0, PERIOD_LIMIT) : groups.slice(0, PERIOD_LIMIT_COMPACT);
  wrap.innerHTML = shown.map(g => {
    const expanded = expandedPeriods.has(g.label);
    const saldo    = g.masuk - g.keluar;
    const items    = expanded ? [...g.items].sort((a,b)=>new Date(b.date)-new Date(a.date)).map(buildTxItemHtml).join('') : '';
    return `
      <div class="period-card">
        <div class="period-header" data-period-key="${g.label}">
          <div class="period-title">${g.label}</div>
          <div class="period-chevron">${expanded?'▾':'▸'}</div>
        </div>
        <div class="period-stats">
          <div class="pstat in">⬆ ${fmtRupiah(g.masuk)}</div>
          <div class="pstat out">⬇ ${fmtRupiah(g.keluar)}</div>
          <div class="pstat balance">Saldo ${fmtRupiah(saldo)}</div>
        </div>
        ${expanded ? `<div class="period-body">${items}</div>` : ''}
      </div>`;
  }).join('');

  if (groups.length > PERIOD_LIMIT_COMPACT) {
    seeBar.style.display = 'block';
    seeBtn.textContent   = periodShowAll ? 'Sembunyikan' : `Lihat Semua Keuangan (${groups.length})`;
  } else {
    seeBar.style.display = 'none';
  }
}
document.getElementById('periodSeeAll').addEventListener('click', () => { periodShowAll = !periodShowAll; renderPeriodList(); });

document.getElementById('periodSegment').addEventListener('click', e => {
  const btn = e.target.closest('button'); if (!btn) return;
  periodType = btn.dataset.period;
  periodShowAll = false;
  document.querySelectorAll('#periodSegment button').forEach(b => b.classList.toggle('active', b===btn));
  renderPeriodList();
});

document.getElementById('periodTypeFilter').addEventListener('change', () => { expandedPeriods.clear(); periodShowAll=false; renderPeriodList(); });
document.getElementById('periodCatFilter').addEventListener('change',  () => { expandedPeriods.clear(); periodShowAll=false; renderPeriodList(); });

document.getElementById('periodList').addEventListener('click', e => {
  const header = e.target.closest('.period-header');
  if (header) { const key=header.dataset.periodKey; expandedPeriods.has(key)?expandedPeriods.delete(key):expandedPeriods.add(key); renderPeriodList(); return; }
  handleTxItemClick(e);
});

/* ============================================================
   PORTOFOLIO (Keuangan Investasi)
   "Aset" memakai daftar `categories` yang sama dengan fitur lain.
   - Modal Awal & Tarik Dana otomatis tercatat juga di ledger utama
     (transactions) → langsung sinkron dengan History, Kategori,
     Statistik Bulanan & Keuangan.
     Modal Awal (tambah dana) = 'masuk' → menambah total saldo.
     Tarik Dana (tarik dana)  = 'keluar' → mengurangi total saldo.
   - Profit & Rugi adalah pembaruan valuasi (harga rata-rata aset),
     tidak memindahkan saldo kas, tapi tetap tampil di History.
   ============================================================ */
const INVEST_TYPE_META = {
  topup:  { label: 'Modal Awal', cls: 'masuk',  sign: '+' },
  profit: { label: 'Profit',      cls: 'masuk',  sign: '+' },
  tarik:  { label: 'Tarik Dana',  cls: 'keluar', sign: '-' },
  rugi:   { label: 'Rugi',        cls: 'keluar', sign: '-' }
};

function linkedInvestTxId(investId) { return `inv_link_${investId}`; }

/* Sinkronkan efek kas dari transaksi investasi ke ledger utama */
async function syncInvestCashLink(t) {
  const linkId = linkedInvestTxId(t.id);
  if (t.type === 'topup') {
    upsertLinkedTx({ id: linkId, type: 'masuk', category: t.assetId, amount: t.amount, date: t.date, note: `[Investasi] Modal awal${t.note?': '+t.note:''}`, source: 'invest' });
  } else if (t.type === 'tarik') {
    upsertLinkedTx({ id: linkId, type: 'keluar', category: t.assetId, amount: t.amount, date: t.date, note: `[Investasi] Tarik dana${t.note?': '+t.note:''}`, source: 'invest' });
  } else {
    removeLinkedTx(linkId); /* profit/rugi tidak memindahkan kas */
  }
  await saveTransactions();
}
async function removeInvestCashLink(investId) { removeLinkedTx(linkedInvestTxId(investId)); await saveTransactions(); }

/* ---- Statistik per aset: modal, harga rata-rata, estimasi nilai, %P/L ----
   Harga Rata-Rata Aset SEKARANG selalu ikut data harga TERAKHIR yang
   ditambahkan (baik dari Modal Awal/topup maupun update Profit/Rugi) —
   bukan lagi rata-rata tertimbang dari seluruh riwayat. Jadi begitu kamu
   input harga baru (topup dengan harga beli baru, atau catat Profit/Rugi
   dengan "Harga Terbaru"), angka "Harga Rata-Rata" langsung mengikuti.
   - Modal (cost basis) tetap dihitung dari total uang yang masuk (topup)
     dikurangi yang ditarik, supaya nilai investasi & P/L tetap akurat.
   - Tarik Dana mengurangi modal & unit secara proporsional memakai biaya
     rata-rata riil saat itu (internal), terlepas dari harga acuan yang
     ditampilkan ke user.
   - Profit/Loss % = (Estimasi Nilai − Modal) / Modal, dibandingkan
     terhadap total uang yang ditanam, bukan terhadap harga rata-rata beli. */
function computeAssetStats(assetId) {
  const items = investTx.filter(t => t.assetId === assetId)
    .sort((a,b) => new Date(a.date) - new Date(b.date) || String(a.id).localeCompare(String(b.id)));

  let units = 0;          /* jumlah unit/lot aset yang dimiliki */
  let costBasis = 0;      /* total modal (Rp) untuk unit yang masih dimiliki */
  let refPrice = null;    /* harga acuan terkini — ikut data terakhir yang ditambahkan */
  let lastActivity = null;

  items.forEach(t => {
    if (t.type === 'topup') {
      const buyPrice = t.avgPrice || refPrice; /* fallback ke harga acuan terakhir jika kosong */
      if (buyPrice) units += t.amount / buyPrice;
      costBasis += t.amount;
      if (t.avgPrice) refPrice = t.avgPrice; /* harga acuan ikut harga topup terbaru */
    } else if (t.type === 'tarik') {
      const costPerUnit = units > 0 ? costBasis / units : null; /* biaya rata-rata riil, dipakai internal saja */
      const sellPrice = refPrice || costPerUnit;
      if (sellPrice && units > 0) {
        const unitsSold = Math.min(units, t.amount / sellPrice);
        costBasis -= (costPerUnit || 0) * unitsSold;
        units -= unitsSold;
      } else {
        costBasis -= t.amount;
      }
      costBasis = Math.max(0, costBasis);
      units = Math.max(0, units);
    } else if (t.type === 'profit' || t.type === 'rugi') {
      if (t.avgPrice) refPrice = t.avgPrice; /* harga acuan ikut update harga terbaru */
    }
    lastActivity = t.date;
  });

  const modal    = Math.round(costBasis);
  const estValue = (units > 0 && refPrice) ? Math.round(units * refPrice) : modal;
  const plPercent = modal > 0 ? ((estValue - modal) / modal) * 100 : 0;

  return { modal, avgPrice: refPrice, latestPrice: refPrice, plPercent, estValue, units, lastActivity, hasActivity: items.length > 0 };
}

function getPortfolioAssetIds() {
  const ids = new Set(investTx.map(t => t.assetId));
  return categories.filter(c => ids.has(c.id)).map(c => c.id);
}

function computeInvestTotals() {
  const assetIds = getPortfolioAssetIds();
  let totalModal = 0, totalEst = 0;
  assetIds.forEach(id => { const s = computeAssetStats(id); totalModal += s.modal; totalEst += s.estValue; });
  const plPercent = totalModal > 0 ? ((totalEst - totalModal) / totalModal) * 100 : 0;
  return { totalInvestasi: totalModal, totalEstValue: totalEst, plPercent, assetCount: assetIds.length };
}

function renderInvestAssetFilterOptions() {
  const wrap     = document.getElementById('investAssetTabs');
  const assetIds = getPortfolioAssetIds();
  if (!assetIds.includes(investAssetFilter)) investAssetFilter = 'semua';
  const tabs = assetIds.map(id => {
    const c = categories.find(x => x.id === id); if (!c) return '';
    const icon = c.icon && c.icon.startsWith('data:image') ? '🖼️' : (c.icon || '');
    return `<button data-asset="${c.id}" class="${investAssetFilter===c.id?'active':''}">${icon} ${c.name}</button>`;
  }).join('');
  wrap.innerHTML = `<button data-asset="semua" class="${investAssetFilter==='semua'?'active':''}">Semua</button>` + tabs;
}
function setInvestAssetFilter(id) {
  investAssetFilter = id;
  document.querySelectorAll('#investAssetTabs button').forEach(b => b.classList.toggle('active', b.dataset.asset===id));
  expandedInvestPeriods.clear();
  renderAssetCards(); renderInvestPeriodList();
}
document.getElementById('investAssetTabs').addEventListener('click', e => {
  const btn = e.target.closest('button'); if (!btn) return;
  setInvestAssetFilter(btn.dataset.asset);
});

function renderInvestSummary() {
  const { totalInvestasi, totalEstValue, plPercent, assetCount } = computeInvestTotals();
  document.getElementById('investTotal').textContent    = fmtRupiah(totalInvestasi);
  document.getElementById('investEstValue').textContent = fmtRupiah(totalEstValue);
  const plEl = document.getElementById('investPL');
  plEl.textContent = (plPercent >= 0 ? '+ ' : '- ') + Math.abs(plPercent).toFixed(1) + '%';
  plEl.classList.toggle('pos', plPercent >= 0);
  plEl.classList.toggle('neg', plPercent < 0);
  document.getElementById('investAssetCount').textContent = assetCount;
}

/* ---- Kartu ringkasan per-aset (klik untuk filter 1 aset) ---- */
function renderAssetCards() {
  const wrap = document.getElementById('investAssetCards');
  let assetIds = getPortfolioAssetIds();
  if (investAssetFilter !== 'semua') assetIds = assetIds.filter(id => id === investAssetFilter);
  if (!assetIds.length) { wrap.innerHTML = ''; return; }
  wrap.innerHTML = assetIds.map(id => {
    const c = categories.find(x => x.id === id); if (!c) return '';
    const s = computeAssetStats(id);
    const pctTxt = s.avgPrice ? (s.plPercent >= 0 ? '+' : '') + s.plPercent.toFixed(1) + '%' : '—';
    return `
      <div class="asset-card ${investAssetFilter===id?'active-asset':''}" data-asset-card="${id}">
        <div class="asset-card-top">
          <div class="asset-card-icon">${iconHtml(c.icon)}</div>
          <div class="asset-card-name">${c.name}</div>
        </div>
        <div class="asset-card-row"><span>Modal</span><span>${fmtRupiah(s.modal)}</span></div>
        <div class="asset-card-row"><span>Harga Rata-Rata</span><span>${s.avgPrice ? fmtRupiah(Math.round(s.avgPrice)) : '—'}</span></div>
        <div class="asset-card-row"><span>Estimasi Nilai</span><span>${fmtRupiah(s.estValue)}</span></div>
        <div class="asset-card-row"><span>Profit/Loss</span><span class="asset-card-pct ${s.plPercent>=0?'pos':'neg'}">${pctTxt}</span></div>
      </div>`;
  }).join('');
}
document.getElementById('investAssetCards').addEventListener('click', e => {
  const card = e.target.closest('[data-asset-card]'); if (!card) return;
  const id = card.dataset.assetCard;
  setInvestAssetFilter(investAssetFilter === id ? 'semua' : id);
});

function getFilteredInvestTx() {
  return investAssetFilter === 'semua' ? investTx : investTx.filter(t => t.assetId === investAssetFilter);
}

function getInvestPeriodGroups(type, list) {
  return groupByPeriod(list, type).map(g => {
    let modal = 0, tarik = 0, priceUpdateCount = 0, lastPriceUpdate = null;
    g.items.slice().sort((a,b) => new Date(a.date) - new Date(b.date)).forEach(t => {
      if (t.type === 'topup') modal += t.amount;
      else if (t.type === 'tarik') tarik += t.amount;
      else if (t.type === 'profit' || t.type === 'rugi') { priceUpdateCount++; if (t.avgPrice) lastPriceUpdate = t.avgPrice; }
    });
    return { ...g, modal, tarik, priceUpdateCount, lastPriceUpdate };
  });
}

function buildInvestTxItemHtml(t) {
  const asset = categories.find(a => a.id === t.assetId) || { name: 'Aset', icon: '📦' };
  const meta  = INVEST_TYPE_META[t.type] || { label: t.type, cls: 'keluar', sign: '-' };
  const isPriceUpdate = t.type === 'profit' || t.type === 'rugi';
  const priceNote = (!isPriceUpdate && t.avgPrice) ? ` · Harga rata-rata ${fmtRupiah(t.avgPrice)}` : '';
  const rightMain = isPriceUpdate ? fmtRupiah(t.avgPrice || 0) : `${meta.sign} ${fmtRupiah(t.amount)}`;
  return `
    <div class="tx-item" data-investid="${t.id}">
      <div class="tx-icon ${meta.cls}">${iconHtml(asset.icon)}</div>
      <div class="tx-mid">
        <div class="cat">${asset.name} · ${meta.label}</div>
        <div class="note">${(t.note||'—')}${priceNote}</div>
      </div>
      <div class="tx-right">
        <div class="amt ${meta.cls}">${rightMain}</div>
        <div class="date">${fmtDateShort(t.date)}</div>
      </div>
      <button class="tx-del" data-delinvest="${t.id}">✕</button>
    </div>`;
}

/* ---- Tab "Terbaru": status terkini tiap aset (bukan dikelompokkan per periode) ---- */
function renderInvestLatestView(wrap) {
  let assetIds = getPortfolioAssetIds();
  if (investAssetFilter !== 'semua') assetIds = assetIds.filter(id => id === investAssetFilter);
  if (!assetIds.length) { wrap.innerHTML = `<div class="empty"><div class="e-icon">📈</div>Belum ada transaksi investasi.</div>`; return; }
  const sorted = assetIds.map(id => ({ id, s: computeAssetStats(id) })).sort((a,b) => new Date(b.s.lastActivity||0) - new Date(a.s.lastActivity||0));
  wrap.innerHTML = sorted.map(({id, s}) => {
    const c = categories.find(x => x.id === id); if (!c) return '';
    const pctTxt = s.avgPrice ? (s.plPercent >= 0 ? '+' : '') + s.plPercent.toFixed(1) + '%' : '—';
    const recent = investTx.filter(t => t.assetId === id).sort((a,b)=>new Date(b.date)-new Date(a.date)).slice(0,3).map(buildInvestTxItemHtml).join('');
    return `
      <div class="period-card">
        <div class="period-header" data-invest-period-key="latest-${id}">
          <div class="period-title">${c.name} — Terbaru</div>
          <div class="period-chevron">${expandedInvestPeriods.has('latest-'+id)?'▾':'▸'}</div>
        </div>
        <div class="period-stats">
          <div class="pstat in">💰 Modal ${fmtRupiah(s.modal)}</div>
          <div class="pstat balance">🏷️ Rata-rata ${s.avgPrice ? fmtRupiah(Math.round(s.avgPrice)) : '—'}</div>
          <div class="pstat balance">📊 Nilai ${fmtRupiah(s.estValue)}</div>
          <div class="pstat ${s.plPercent>=0?'in':'out'}">${s.plPercent>=0?'📈':'📉'} ${pctTxt}</div>
        </div>
        ${expandedInvestPeriods.has('latest-'+id) ? `<div class="period-body">${recent || '<div class="empty" style="padding:10px;">Belum ada transaksi.</div>'}</div>` : ''}
      </div>`;
  }).join('');
}

function renderInvestPeriodList() {
  const wrap = document.getElementById('investPeriodList');
  const list = getFilteredInvestTx();

  if (investPeriodType === 'terbaru') { renderInvestLatestView(wrap); return; }

  const groups = getInvestPeriodGroups(investPeriodType, list);
  if (!groups.length) { wrap.innerHTML = `<div class="empty"><div class="e-icon">📈</div>Belum ada transaksi investasi.</div>`; return; }

  const shown = groups.slice(0, PERIOD_LIMIT);
  wrap.innerHTML = shown.map(g => {
    const expanded = expandedInvestPeriods.has(g.label);
    const items    = expanded ? [...g.items].sort((a,b)=>new Date(b.date)-new Date(a.date)).map(buildInvestTxItemHtml).join('') : '';
    return `
      <div class="period-card">
        <div class="period-header" data-invest-period-key="${g.label}">
          <div class="period-title">${g.label}</div>
          <div class="period-chevron">${expanded?'▾':'▸'}</div>
        </div>
        <div class="period-stats">
          <div class="pstat in">➕ ${fmtRupiah(g.modal)}</div>
          <div class="pstat balance">🏷️ ${g.priceUpdateCount ? (g.priceUpdateCount + 'x update · ' + fmtRupiah(g.lastPriceUpdate||0)) : '—'}</div>
          <div class="pstat out">↩ ${fmtRupiah(g.tarik)}</div>
        </div>
        ${expanded ? `<div class="period-body">${items}</div>` : ''}
      </div>`;
  }).join('');

  if (groups.length > PERIOD_LIMIT) {
    wrap.innerHTML += `<div class="see-all-bar"><span style="font-size:12px;color:var(--muted);">Menampilkan ${PERIOD_LIMIT} dari ${groups.length} periode</span></div>`;
  }
}

document.getElementById('investPeriodSegment').addEventListener('click', e => {
  const btn = e.target.closest('button'); if (!btn) return;
  investPeriodType = btn.dataset.period;
  expandedInvestPeriods.clear();
  document.querySelectorAll('#investPeriodSegment button').forEach(b => b.classList.toggle('active', b===btn));
  renderInvestPeriodList();
});

document.getElementById('investPeriodList').addEventListener('click', e => {
  const header = e.target.closest('[data-invest-period-key]');
  if (header) { const key=header.dataset.investPeriodKey; expandedInvestPeriods.has(key)?expandedInvestPeriods.delete(key):expandedInvestPeriods.add(key); renderInvestPeriodList(); return; }
  const delBtn = e.target.closest('[data-delinvest]');
  if (delBtn) {
    const id = delBtn.dataset.delinvest;
    showConfirm('Hapus Transaksi Investasi?', 'Data akan dihapus permanen (termasuk pengaruhnya di Keuangan bila ada).', async () => {
      investTx = investTx.filter(t => t.id !== id);
      await saveInvestTx(); await removeInvestCashLink(id);
      renderHero(); renderCatBreakdown(); renderTxList(); renderPeriodList();
      renderInvestSummary(); renderAssetCards(); renderInvestPeriodList(); showToast('Transaksi investasi dihapus');
    });
    return;
  }
  const item = e.target.closest('.tx-item[data-investid]');
  if (item) { const t = investTx.find(x => x.id === item.dataset.investid); if (t) openInvestModal(t); }
});

/* ---- Investasi: pilih/tambah aset (memakai daftar `categories`) ---- */
function fillInvestAssetSelect(selectedId) {
  const sel  = document.getElementById('investAssetSelect');
  const opts = categories.map(a => `<option value="${a.id}">${a.icon && a.icon.startsWith('data:image') ? '🖼️' : a.icon} ${a.name}</option>`).join('');
  sel.innerHTML = opts + `<option value="__add__">➕ Tambah Aset / Kategori</option>`;
  if (selectedId) sel.value = selectedId;
  /* Belum ada kategori sama sekali: select otomatis jatuh ke "__add__" — tampilkan form-nya */
  document.getElementById('newAssetSection').style.display = sel.value === '__add__' ? 'block' : 'none';
}
document.getElementById('investAssetSelect').addEventListener('change', () => {
  const v = document.getElementById('investAssetSelect').value;
  document.getElementById('newAssetSection').style.display = v === '__add__' ? 'block' : 'none';
  if (v === '__add__') document.getElementById('newAssetInput').focus();
});
document.getElementById('cancelAssetBtn').addEventListener('click', () => {
  document.getElementById('newAssetSection').style.display = 'none';
  document.getElementById('newAssetInput').value = '';
  if (categories.length) document.getElementById('investAssetSelect').value = categories[0].id;
});
document.getElementById('addAssetBtn').addEventListener('click', async () => {
  const input = document.getElementById('newAssetInput'), name = input.value.trim();
  if (!name) { showToast('Tulis nama aset dulu'); return; }
  const existing = categories.find(a => a.name.toLowerCase() === name.toLowerCase());
  if (existing) { fillInvestAssetSelect(existing.id); input.value=''; showToast(`Aset "${existing.name}" sudah ada — dipilih`); return; }
  const newAsset = { id: uid(), name, icon: '📦' };
  categories.push(newAsset);
  await saveCategories(); fillInvestAssetSelect(newAsset.id); input.value = '';
  renderCatBreakdown(); renderFilterCategoryOptions(); renderInvestAssetFilterOptions();
  showToast(`Aset "${name}" ditambahkan — juga tersedia di fitur Kategori`);
});

/* ---- Investasi: modal transaksi ---- */
function updateInvestFieldsForType(type) {
  const isPriceUpdate = type === 'profit' || type === 'rugi';
  document.getElementById('investAmountField').style.display = isPriceUpdate ? 'none' : 'block';
  document.getElementById('investAvgPriceField').style.display = (type === 'topup' || isPriceUpdate) ? 'block' : 'none';
  document.getElementById('investAmountLabel').textContent = 'Jumlah';
  const priceLabel = document.getElementById('investAvgPriceLabel');
  const priceHint  = document.getElementById('investAvgPriceHint');
  if (isPriceUpdate) {
    priceLabel.innerHTML = 'Harga Terbaru';
    priceHint.textContent = 'Fitur ini hanya memperbarui harga rata-rata acuan aset, tidak menambah atau mengurangi modal.';
  } else {
    priceLabel.innerHTML = 'Harga Rata-rata Aset <span style="font-weight:500;color:var(--muted);">(opsional)</span>';
    priceHint.textContent = '';
  }
}
document.getElementById('investTypeSelect').addEventListener('change', () => {
  updateInvestFieldsForType(document.getElementById('investTypeSelect').value);
});

function openInvestModal(tx) {
  editingInvestId = tx ? tx.id : null;
  document.getElementById('investModalTitle').textContent = tx ? 'Edit Transaksi Investasi' : 'Transaksi Investasi';
  document.getElementById('investSaveBtn').textContent = tx ? 'Update' : 'Simpan';
  fillInvestAssetSelect(tx ? tx.assetId : (categories[0] ? categories[0].id : null));
  const type = tx ? tx.type : 'topup';
  document.getElementById('investTypeSelect').value = type;
  updateInvestFieldsForType(type);
  document.getElementById('investAmountInput').value = tx ? formatRupiahInput(String(tx.amount)) : '';
  document.getElementById('investAvgPriceInput').value = (tx && tx.avgPrice) ? formatRupiahInput(String(tx.avgPrice)) : '';
  document.getElementById('investNoteInput').value = tx ? (tx.note || '') : '';
  document.getElementById('newAssetInput').value = '';
  const dateStr = tx ? tx.date : new Date().toISOString().slice(0,10);
  selectedInvestDateISO = dateStr;
  const [y,m] = dateStr.split('-').map(Number); investCalViewYear = y; investCalViewMonth = m-1;
  document.getElementById('investDateFieldText').textContent = fmtDateLong(dateStr);
  document.getElementById('investCalendarPanel').style.display = 'none';
  renderInvestCalendar();
  document.getElementById('investOverlay').classList.add('show');
}
function closeInvestModal() { document.getElementById('investOverlay').classList.remove('show'); editingInvestId = null; }
document.getElementById('openInvestModalBtn').addEventListener('click', () => openInvestModal(null));
document.getElementById('investCancelBtn').addEventListener('click', closeInvestModal);
document.getElementById('investOverlay').addEventListener('click', e => { if (e.target.id === 'investOverlay') closeInvestModal(); });

document.getElementById('investAmountInput').addEventListener('input', () => {
  const el = document.getElementById('investAmountInput');
  el.value = formatRupiahInput(el.value); el.setSelectionRange(el.value.length, el.value.length);
});
document.getElementById('investAvgPriceInput').addEventListener('input', () => {
  const el = document.getElementById('investAvgPriceInput');
  el.value = formatRupiahInput(el.value); el.setSelectionRange(el.value.length, el.value.length);
});

document.getElementById('investSaveBtn').addEventListener('click', async () => {
  const assetSel = document.getElementById('investAssetSelect').value;
  if (assetSel === '__add__') { showToast('Selesaikan menambah aset dulu'); return; }
  if (!assetSel) { showToast('Pilih atau tambah aset dulu'); return; }
  const type   = document.getElementById('investTypeSelect').value;
  const isPriceUpdate = type === 'profit' || type === 'rugi';
  const amount   = isPriceUpdate ? 0 : parseInt(document.getElementById('investAmountInput').value.replace(/\D/g,''), 10);
  const avgPriceRaw = document.getElementById('investAvgPriceInput').value.replace(/\D/g,'');
  const avgPrice = avgPriceRaw ? parseInt(avgPriceRaw, 10) : null;
  const note   = document.getElementById('investNoteInput').value.trim();
  if (!isPriceUpdate && (!amount || amount <= 0)) { showToast('Masukkan jumlah yang valid'); return; }
  if (isPriceUpdate && (!avgPrice || avgPrice <= 0)) { showToast('Masukkan harga terbaru yang valid'); return; }
  if (!selectedInvestDateISO) { showToast('Pilih tanggal'); return; }
  const includeAvgPrice = type === 'topup' || type === 'profit' || type === 'rugi';
  if (editingInvestId) {
    const t = investTx.find(x => x.id === editingInvestId);
    if (t) { t.assetId=assetSel; t.type=type; t.amount=amount; t.date=selectedInvestDateISO; t.note=note; t.avgPrice = includeAvgPrice ? avgPrice : null; }
    await saveInvestTx(); await syncInvestCashLink(t);
    closeInvestModal();
    renderHero(); renderCatBreakdown(); renderTxList(); renderPeriodList();
    renderInvestAssetFilterOptions(); renderInvestSummary(); renderAssetCards(); renderInvestPeriodList();
    showToast('Transaksi investasi diperbarui');
  } else {
    const t = { id: uid(), assetId: assetSel, type, amount, avgPrice: includeAvgPrice ? avgPrice : null, date: selectedInvestDateISO, note };
    investTx.push(t);
    await saveInvestTx(); await syncInvestCashLink(t);
    closeInvestModal();
    renderHero(); renderCatBreakdown(); renderTxList(); renderPeriodList();
    renderInvestAssetFilterOptions(); renderInvestSummary(); renderAssetCards(); renderInvestPeriodList();
    showToast('Transaksi investasi tersimpan ✓');
  }
});

/* ---- Investasi: calendar ---- */
document.getElementById('investDateFieldBtn').addEventListener('click', () => { const p=document.getElementById('investCalendarPanel'); p.style.display=p.style.display==='none'?'block':'none'; });
document.getElementById('investCalPrev').addEventListener('click', () => { investCalViewMonth--; if(investCalViewMonth<0){investCalViewMonth=11;investCalViewYear--;} renderInvestCalendar(); });
document.getElementById('investCalNext').addEventListener('click', () => { investCalViewMonth++; if(investCalViewMonth>11){investCalViewMonth=0;investCalViewYear++;} renderInvestCalendar(); });
function renderInvestCalendar() {
  document.getElementById('investCalMonthYear').textContent = `${MONTHS_ID[investCalViewMonth]} ${investCalViewYear}`;
  const grid = document.getElementById('investCalendarGrid');
  const firstDay = new Date(investCalViewYear, investCalViewMonth, 1).getDay();
  const daysInMonth = new Date(investCalViewYear, investCalViewMonth+1, 0).getDate();
  const todayISO = new Date().toISOString().slice(0,10);
  let cells = '';
  for (let i=0;i<firstDay;i++) cells += `<button class="cal-day disabled-empty" tabindex="-1"></button>`;
  for (let d=1; d<=daysInMonth; d++) {
    const iso = toISO(investCalViewYear, investCalViewMonth, d), cls = ['cal-day'];
    if (iso===todayISO) cls.push('today'); if (iso===selectedInvestDateISO) cls.push('selected');
    cells += `<button type="button" class="${cls.join(' ')}" data-iso="${iso}">${d}</button>`;
  }
  grid.innerHTML = cells;
}
document.getElementById('investCalendarGrid').addEventListener('click', e => {
  const btn = e.target.closest('[data-iso]'); if (!btn) return;
  selectedInvestDateISO = btn.dataset.iso;
  document.getElementById('investDateFieldText').textContent = fmtDateLong(selectedInvestDateISO);
  document.getElementById('investCalendarPanel').style.display = 'none';
  renderInvestCalendar();
});

/* ============================================================
   TUJUAN KEUANGAN (Goals)
   Tambah/Ambil Dana otomatis tercatat juga di ledger utama
   (kategori bersama "Tujuan Keuangan") supaya tetap sinkron dengan
   Kategori, History, Statistik Bulanan & Keuangan.
   Arah kas SENGAJA dibuat berbeda dari Portofolio:
     - Tambah Dana → kas MASUK (menambah saldo total)
     - Ambil Dana  → kas KELUAR (mengurangi saldo total)
   Sebuah tujuan yang sudah mencapai 100% (goal.achievedAt terisi)
   akan tetap tercatat "Tercapai" secara permanen di Riwayat, walau
   dananya kemudian ditarik sebagian/seluruhnya.
   ============================================================ */
/* ---- Jadwal menabung & tagihan telat ----
   Setiap tujuan bisa punya deadline (goal.deadline, format YYYY-MM-DD)
   dan frekuensi menabung (goal.frequency: 'harian'|'mingguan'|'bulanan').
   Dari situ dihitung berapa yang harus ditabung per periode supaya
   target tercapai tepat waktu, dan berapa "tagihan telat" (uang yang
   seharusnya sudah ditabung sampai hari ini tapi belum). */
const FREQ_LABEL = { harian: 'hari', mingguan: 'minggu', bulanan: 'bulan' };
const FREQ_DAYS  = { harian: 1, mingguan: 7, bulanan: 30 };

function daysBetween(a, b) {
  const MS = 24 * 60 * 60 * 1000;
  const da = new Date(a + 'T00:00:00');
  const db = new Date(b + 'T00:00:00');
  return Math.round((db - da) / MS);
}

function computeGoalSchedule(g) {
  if (!g.deadline || !g.frequency) return null;
  const periodDays = FREQ_DAYS[g.frequency] || 1;
  const today      = new Date().toISOString().slice(0, 10);
  const created    = (g.createdAt ? g.createdAt.slice(0, 10) : today);

  const totalDays    = Math.max(1, daysBetween(created, g.deadline));
  const totalPeriods = Math.max(1, Math.ceil(totalDays / periodDays));
  const perPeriodAmount = Math.ceil(g.target / totalPeriods);

  const elapsedDays  = Math.max(0, Math.min(totalDays, daysBetween(created, today)));
  const periodsDue   = Math.min(totalPeriods, Math.floor(elapsedDays / periodDays));
  const expectedByNow = perPeriodAmount * periodsDue;

  const collected = Math.max(0, computeGoalCollected(g.id));
  const overdue   = Math.max(0, expectedByNow - collected);

  const daysLeft       = daysBetween(today, g.deadline);
  const isPastDeadline = daysLeft < 0;

  return {
    periodDays, totalPeriods, perPeriodAmount, periodsDue, expectedByNow,
    collected, overdue, daysLeft, isPastDeadline,
    freqLabel: FREQ_LABEL[g.frequency] || 'hari'
  };
}

function computeGoalCollected(goalId) {
  let sum = 0;
  goalTx.forEach(t => { if (t.goalId === goalId) sum += t.type === 'tambah' ? t.amount : -t.amount; });
  return sum;
}
function goalPct(g) {
  const collected = Math.max(0, computeGoalCollected(g.id));
  return g.target > 0 ? Math.min(100, Math.round(collected / g.target * 100)) : 0;
}
/* Total dana yang pernah diambil (ditarik) dari sebuah tujuan */
function computeGoalWithdrawn(goalId) {
  let sum = 0;
  goalTx.forEach(t => { if (t.goalId === goalId && t.type === 'ambil') sum += t.amount; });
  return sum;
}

function buildGoalCardHtml(g, completed) {
  const collected = Math.max(0, computeGoalCollected(g.id));
  /* Tujuan yang sudah tercapai tetap tampil "berhasil" (progress penuh)
     walau sebagian/semua dananya sudah ditarik belakangan. */
  const pct = completed ? 100 : goalPct(g);
  const withdrawn = computeGoalWithdrawn(g.id);
  const fullyWithdrawn    = completed && collected <= 0 && withdrawn > 0;
  const partiallyWithdrawn = completed && !fullyWithdrawn && collected < g.target && withdrawn > 0;
  const sched = !completed ? computeGoalSchedule(g) : null;
  return `
    <div class="goal-card ${completed ? 'completed' : ''}" data-goal="${g.id}">
      <div class="goal-top">
        <div class="goal-name">${iconHtml(g.icon || '🎯')} ${g.name}</div>
        ${completed ? '<span class="goal-done-badge">✅ Tercapai</span>' : `<button class="goal-del-btn" data-delgoal="${g.id}">✕</button>`}
      </div>
      <div class="goal-progress-track"><div class="goal-progress-fill ${completed?'done':''}" style="width:${pct}%;"></div></div>
      <div class="goal-meta">
        <span><span class="collected">${fmtRupiah(collected)}</span> / ${fmtRupiah(g.target)}</span>
        <span>${pct}%</span>
      </div>
      ${fullyWithdrawn ? `<div class="goal-withdrawn-note">💸 Semua dana (${fmtRupiah(g.target)}) sudah diambil</div>` : ''}
      ${partiallyWithdrawn ? `<div class="goal-withdrawn-note">💸 ${fmtRupiah(withdrawn)} sudah diambil dari dana tujuan ini</div>` : ''}
      ${sched ? `<div class="goal-schedule-note">📌 Nabung ${fmtRupiah(sched.perPeriodAmount)} / ${sched.freqLabel} agar tercapai ${sched.isPastDeadline ? '(tenggat sudah lewat)' : `sebelum ${fmtDateShort(g.deadline)}`}</div>` : ''}
      ${sched && sched.overdue > 0 ? `<div class="goal-overdue-note">⏰ Tagihan telat: ${fmtRupiah(sched.overdue)} belum ditabung</div>` : ''}
      <div class="goal-actions">
        <button class="btn btn-ghost" data-fund="${g.id}" type="button">💰 Kelola Dana</button>
        ${completed ? `<button class="btn btn-ghost" data-delgoal="${g.id}" type="button">🗑️ Hapus</button>` : ''}
      </div>
    </div>`;
}

function renderGoalList() {
  const wrap        = document.getElementById('goalList');
  const historySec   = document.getElementById('goalHistorySection');
  const historyWrap  = document.getElementById('goalHistoryList');
  const badge        = document.getElementById('goalOverallBadge');

  /* Status "tercapai" bersifat permanen (goal.achievedAt) — sekali sebuah
     tujuan mencapai 100%, ia tetap tercatat berhasil walau dananya
     kemudian ditarik sebagian/seluruhnya. */
  const active    = goals.filter(g => !g.achievedAt);
  const completed = goals.filter(g => !!g.achievedAt);

  if (!goals.length) {
    wrap.innerHTML = `<div class="empty"><div class="e-icon">🎯</div>Belum ada tujuan keuangan.</div>`;
  } else if (!active.length) {
    wrap.innerHTML = `<div class="empty"><div class="e-icon">🎉</div>Semua tujuan sudah tercapai! Buat tujuan baru?</div>`;
  } else {
    wrap.innerHTML = active.map(g => buildGoalCardHtml(g, false)).join('');
  }

  if (completed.length) {
    historySec.style.display = 'block';
    historyWrap.innerHTML = completed.map(g => buildGoalCardHtml(g, true)).join('');
  } else {
    historySec.style.display = 'none';
  }

  const totalTarget    = goals.reduce((s,g) => s + g.target, 0);
  const totalCollected = goals.reduce((s,g) => {
    /* Tujuan yang sudah tercapai tetap dihitung penuh, agar % keseluruhan
       tidak turun hanya karena dananya sudah ditarik/dipakai. */
    if (g.achievedAt) return s + g.target;
    return s + Math.min(g.target, Math.max(0, computeGoalCollected(g.id)));
  }, 0);
  const overallPct     = totalTarget > 0 ? Math.round(totalCollected / totalTarget * 100) : 0;
  badge.textContent = `${overallPct}% tercapai (${completed.length}/${goals.length} selesai)`;
}

async function handleDeleteGoal(id) {
  goals  = goals.filter(g => g.id !== id);
  const relatedTxIds = goalTx.filter(t => t.goalId === id).map(t => linkedGoalTxId(t.id));
  goalTx = goalTx.filter(t => t.goalId !== id);
  relatedTxIds.forEach(removeLinkedTx);
  await saveGoals(); await saveGoalTx(); await saveTransactions();
  renderHero(); renderCatBreakdown(); renderTxList(); renderPeriodList(); renderGoalList();
}
function bindGoalListClicks(container) {
  container.addEventListener('click', e => {
    const del = e.target.closest('[data-delgoal]');
    if (del) {
      const id = del.dataset.delgoal;
      showConfirm('Hapus Tujuan Keuangan?', 'Riwayat dana tujuan ini juga akan dihapus, termasuk jejaknya di Keuangan.', () => handleDeleteGoal(id));
      return;
    }
    const fundBtn = e.target.closest('[data-fund]');
    if (fundBtn) openGoalFundModal(fundBtn.dataset.fund);
  });
}
bindGoalListClicks(document.getElementById('goalList'));
bindGoalListClicks(document.getElementById('goalHistoryList'));

/* ---- Goals: modal tambah tujuan ---- */
document.getElementById('openGoalModalBtn').addEventListener('click', () => {
  document.getElementById('goalNameInput').value = '';
  document.getElementById('goalTargetInput').value = '';
  document.getElementById('goalDeadlineInput').value = '';
  document.getElementById('goalDeadlineInput').min = new Date().toISOString().slice(0,10);
  goalFreq = 'harian';
  document.querySelectorAll('#goalFreqToggle button').forEach(b => b.classList.toggle('active', b.dataset.freq === 'harian'));
  document.getElementById('goalOverlay').classList.add('show');
});
document.getElementById('goalCancelBtn').addEventListener('click', () => document.getElementById('goalOverlay').classList.remove('show'));
document.getElementById('goalOverlay').addEventListener('click', e => { if (e.target.id === 'goalOverlay') document.getElementById('goalOverlay').classList.remove('show'); });
document.getElementById('goalTargetInput').addEventListener('input', () => {
  const el = document.getElementById('goalTargetInput');
  el.value = formatRupiahInput(el.value); el.setSelectionRange(el.value.length, el.value.length);
});
document.getElementById('goalFreqToggle').addEventListener('click', e => {
  const btn = e.target.closest('button'); if (!btn) return;
  goalFreq = btn.dataset.freq;
  document.querySelectorAll('#goalFreqToggle button').forEach(b => b.classList.toggle('active', b === btn));
});
document.getElementById('goalSaveBtn').addEventListener('click', async () => {
  const name     = document.getElementById('goalNameInput').value.trim();
  const target   = parseInt(document.getElementById('goalTargetInput').value.replace(/\D/g,''), 10);
  const deadline = document.getElementById('goalDeadlineInput').value;
  if (!name) { showToast('Tulis nama tujuan dulu'); return; }
  if (!target || target <= 0) { showToast('Masukkan target yang valid'); return; }
  if (!deadline) { showToast('Pilih target tanggal tercapai'); return; }
  const today = new Date().toISOString().slice(0,10);
  if (deadline < today) { showToast('Tanggal tidak boleh sebelum hari ini'); return; }
  goals.push({
    id: uid(), name, target, icon: '🎯',
    deadline, frequency: goalFreq,
    createdAt: new Date().toISOString()
  });
  await saveGoals(); document.getElementById('goalOverlay').classList.remove('show'); renderGoalList();
  showToast('Tujuan keuangan ditambahkan ✓');
});

/* ---- Goals: modal kelola dana ---- */
function openGoalFundModal(goalId) {
  activeFundGoalId = goalId;
  goalFundType = 'tambah';
  document.querySelectorAll('#goalFundToggle button').forEach(b => b.classList.toggle('active', b.dataset.type === 'tambah'));
  document.getElementById('goalFundAmountInput').value = '';
  document.getElementById('goalFundNoteInput').value = '';
  const g = goals.find(x => x.id === goalId);
  document.getElementById('goalFundTitle').textContent = `Kelola Dana — ${g ? g.name : ''}`;
  document.getElementById('goalFundOverlay').classList.add('show');
}
document.getElementById('goalFundToggle').addEventListener('click', e => {
  const btn = e.target.closest('button'); if (!btn) return;
  goalFundType = btn.dataset.type;
  document.querySelectorAll('#goalFundToggle button').forEach(b => b.classList.toggle('active', b===btn));
});
document.getElementById('goalFundCancelBtn').addEventListener('click', () => document.getElementById('goalFundOverlay').classList.remove('show'));
document.getElementById('goalFundOverlay').addEventListener('click', e => { if (e.target.id === 'goalFundOverlay') document.getElementById('goalFundOverlay').classList.remove('show'); });
document.getElementById('goalFundAmountInput').addEventListener('input', () => {
  const el = document.getElementById('goalFundAmountInput');
  el.value = formatRupiahInput(el.value); el.setSelectionRange(el.value.length, el.value.length);
});

function linkedGoalTxId(goalTxId) { return `goal_link_${goalTxId}`; }

document.getElementById('goalFundSaveBtn').addEventListener('click', async () => {
  const amount = parseInt(document.getElementById('goalFundAmountInput').value.replace(/\D/g,''), 10);
  const note   = document.getElementById('goalFundNoteInput').value.trim();
  if (!amount || amount <= 0) { showToast('Masukkan jumlah yang valid'); return; }
  if (goalFundType === 'ambil') {
    const collected = Math.max(0, computeGoalCollected(activeFundGoalId));
    if (amount > collected) { showToast('Jumlah melebihi dana terkumpul'); return; }
  }
  const g = goals.find(x => x.id === activeFundGoalId);
  const gtx = { id: uid(), goalId: activeFundGoalId, type: goalFundType, amount, date: new Date().toISOString().slice(0,10), note };
  goalTx.push(gtx);
  await saveGoalTx();

  /* Cek pencapaian tujuan — status "tercapai" bersifat permanen: sekali
     goal.achievedAt terisi, tujuan akan terus tampil di Riwayat Tujuan
     Tercapai walau dananya nanti ditarik sebagian/seluruhnya. */
  if (g && !g.achievedAt) {
    const collectedNow = Math.max(0, computeGoalCollected(activeFundGoalId));
    if (g.target > 0 && collectedNow >= g.target) {
      g.achievedAt = new Date().toISOString();
      await saveGoals();
    }
  }

  /* Sinkronkan ke ledger utama: Tambah Dana = kas masuk (menambah saldo
     total), Ambil Dana = kas keluar (mengurangi saldo total) */
  ensureCategory(GOAL_CATEGORY_ID, 'Tujuan Keuangan', '🎯');
  await saveCategories();
  upsertLinkedTx({
    id: linkedGoalTxId(gtx.id),
    type: goalFundType === 'tambah' ? 'masuk' : 'keluar',
    category: GOAL_CATEGORY_ID,
    amount, date: gtx.date,
    note: `[Tujuan] ${g ? g.name : ''}${note?': '+note:''}`,
    source: 'goal'
  });
  await saveTransactions();
  document.getElementById('goalFundOverlay').classList.remove('show');
  renderHero(); renderCatBreakdown(); renderFilterCategoryOptions(); renderTxList(); renderPeriodList(); renderGoalList();
  showToast(goalFundType === 'tambah' ? 'Dana ditambahkan ✓' : 'Dana ditarik');
});

/* ============================================================
   PENGELOLAAN BISNIS
   - Bahan (bizItems) punya kategori sendiri (bizCategories) yang bisa
     ditambah & dihapus, foto bisa diganti langsung dari galeri (baik
     lewat modal maupun langsung klik foto di kartu), plus harga & stok.
   - Transaksi bisnis (Modal Awal, Penjualan, Biaya, Tarik Keuntungan)
     otomatis tercatat juga di ledger utama (transactions) supaya
     History, Kategori, Statistik Bulanan & Keuangan tetap sinkron —
     sama seperti Portofolio & Tujuan Keuangan.
   ============================================================ */
let pendingBizIconTargetId = null; /* id bahan saat ganti foto langsung dari kartu (di luar modal) */
const BIZ_CATEGORY_ID = 'bisnis'; /* kategori bersama utk transaksi bisnis di ledger utama */
/* mainSync: true → transaksi ini "digabungkan" ke Saldo Utama (ledger `transactions`).
   HANYA Modal Awal & Tarik Keuntungan yang digabung. Pemasukan (penjualan) &
   Biaya (termasuk beli bahan) murni internal per-bisnis, TIDAK menyentuh Saldo Utama. */
const BIZ_TYPE_META = {
  modal:     { label: 'Modal Awal',            cls: 'masuk',  sign: '+', mainType: 'masuk',  emoji: '💰', mainSync: true  },
  pemasukan: { label: 'Penjualan / Pemasukan', cls: 'masuk',  sign: '+', mainType: 'masuk',  emoji: '📈', mainSync: false },
  biaya:     { label: 'Biaya / Beli Bahan',    cls: 'keluar', sign: '-', mainType: 'keluar', emoji: '📉', mainSync: false },
  tarik:     { label: 'Tarik Keuntungan',      cls: 'keluar', sign: '-', mainType: 'keluar', emoji: '↩️', mainSync: true  }
};

/* ---- Sinkronkan efek kas transaksi bisnis ke Saldo Utama (hanya modal & tarik) ---- */
function linkedBizTxId(id) { return `biz_link_${id}`; }
async function syncBizCashLink(t) {
  const meta = BIZ_TYPE_META[t.type];
  if (!meta.mainSync) { await removeBizCashLink(t.id); return; }
  const bizName = (businesses.find(b => b.id === currentBizId) || {}).name || 'Bisnis';
  ensureCategory(BIZ_CATEGORY_ID, 'Bisnis', '🏪');
  await saveCategories();
  upsertLinkedTx({
    id: linkedBizTxId(t.id),
    type: meta.mainType,
    category: BIZ_CATEGORY_ID,
    amount: t.amount,
    date: t.date,
    note: `[${bizName}] ${meta.label}${t.note ? ': ' + t.note : ''}`,
    source: 'biz'
  });
  await saveTransactions();
}
async function removeBizCashLink(id) { removeLinkedTx(linkedBizTxId(id)); await saveTransactions(); }

/* ---- Filter Riwayat Transaksi Bisnis: harian / mingguan / bulanan / keseluruhan ---- */
function isDateInBizPeriod(dateStr, type) {
  if (type === 'keseluruhan') return true;
  const d   = new Date(dateStr + 'T00:00:00');
  const now = new Date();
  if (type === 'harian') {
    return d.toDateString() === now.toDateString();
  }
  if (type === 'mingguan') {
    /* Minggu berjalan: Senin 00:00 s/d Minggu 23:59 */
    const dow = (now.getDay() + 6) % 7; /* 0 = Senin */
    const startOfWeek = new Date(now);
    startOfWeek.setHours(0,0,0,0);
    startOfWeek.setDate(now.getDate() - dow);
    const endOfWeek = new Date(startOfWeek);
    endOfWeek.setDate(startOfWeek.getDate() + 7);
    return d >= startOfWeek && d < endOfWeek;
  }
  if (type === 'bulanan') {
    return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
  }
  return true;
}
const BIZ_PERIOD_LABEL = { harian: 'Hari Ini', mingguan: 'Minggu Ini', bulanan: 'Bulan Ini', keseluruhan: 'Keseluruhan' };

/* ---- Ringkasan keuangan bisnis ----
   Modal        = total modal yang PERNAH dimasukkan (tidak berkurang).
   Saldo Bisnis = uang bisnis yang BERGERAK: modal + pemasukan - biaya - tarik.
                  Ini yang otomatis terpotong saat beli/restock bahan.
   Untung Bersih = pemasukan - biaya (murni performa, di luar modal & tarik). */
function computeBizFinance() {
  let modal = 0, kotor = 0, biaya = 0, tarik = 0;
  bizTx.forEach(t => {
    if (t.type === 'modal') modal += t.amount;
    else if (t.type === 'pemasukan') kotor += t.amount;
    else if (t.type === 'biaya') biaya += t.amount;
    else if (t.type === 'tarik') tarik += t.amount;
  });
  const saldo  = modal + kotor - biaya - tarik;
  const bersih = kotor - biaya;
  return { modal, kotor, biaya, tarik, saldo, bersih };
}
function renderBizFinance() {
  const { modal, saldo, bersih } = computeBizFinance();
  document.getElementById('bizModalTotal').textContent = fmtRupiah(modal);
  const saldoEl = document.getElementById('bizSaldoTotal');
  if (saldoEl) {
    saldoEl.textContent = (saldo < 0 ? '- ' : '') + fmtRupiah(Math.abs(saldo));
    saldoEl.classList.remove('pos','neg'); saldoEl.classList.add(saldo >= 0 ? 'pos' : 'neg');
  }
  const bersihEl = document.getElementById('bizBersihTotal');
  bersihEl.textContent = (bersih < 0 ? '- ' : '') + fmtRupiah(Math.abs(bersih));
  bersihEl.classList.remove('pos', 'neg');
  bersihEl.classList.add(bersih >= 0 ? 'pos' : 'neg');
}

/* ============================================================
   SWITCHER BISNIS: pilih/tambah/ganti nama/hapus bisnis.
   Setiap bisnis punya nama & datanya sendiri (mandiri), tinggal pilih
   dari dropdown untuk melihat data bisnis lain, atau tambah baru.
   ============================================================ */
function renderBizSwitcher() {
  const sel = document.getElementById('bizSwitcherSelect');
  if (!sel) return;
  sel.innerHTML = businesses.map(b => `<option value="${b.id}">${b.icon || '🏪'} ${b.name}</option>`).join('');
  sel.value = currentBizId;
  const label = document.getElementById('bizSwitcherCount');
  if (label) label.textContent = businesses.length > 1 ? `${businesses.length} bisnis` : '';
}
document.getElementById('bizSwitcherSelect').addEventListener('change', e => { switchBusiness(e.target.value); });

let bizModalMode = 'add'; /* 'add' | 'rename' */
function openBizBusinessModal(mode) {
  bizModalMode = mode;
  const current = businesses.find(b => b.id === currentBizId);
  document.getElementById('bizBizModalTitle').textContent = mode === 'add' ? '🏪 Bisnis Baru' : '✏️ Ganti Nama Bisnis';
  document.getElementById('bizBizNameInput').value = mode === 'rename' && current ? current.name : '';
  document.getElementById('bizBizIconInput').value = mode === 'rename' && current ? (current.icon || '🏪') : '🏪';
  document.getElementById('bizBizOverlay').classList.add('show');
  setTimeout(() => document.getElementById('bizBizNameInput').focus(), 50);
}
document.getElementById('bizAddBtn').addEventListener('click', () => openBizBusinessModal('add'));
document.getElementById('bizRenameBtn').addEventListener('click', () => openBizBusinessModal('rename'));
document.getElementById('bizBizCancelBtn').addEventListener('click', () => document.getElementById('bizBizOverlay').classList.remove('show'));
document.getElementById('bizBizOverlay').addEventListener('click', e => { if (e.target.id === 'bizBizOverlay') document.getElementById('bizBizOverlay').classList.remove('show'); });
document.getElementById('bizBizSaveBtn').addEventListener('click', async () => {
  const name = document.getElementById('bizBizNameInput').value.trim();
  const icon = document.getElementById('bizBizIconInput').value.trim() || '🏪';
  if (!name) { showToast('Tulis nama bisnis dulu'); return; }
  if (bizModalMode === 'add') {
    const newBiz = { id: uid(), name, icon };
    businesses.push(newBiz);
    await saveBusinessList();
    document.getElementById('bizBizOverlay').classList.remove('show');
    await switchBusiness(newBiz.id);
    showToast(`Bisnis "${name}" ditambahkan ✓`);
  } else {
    const biz = businesses.find(b => b.id === currentBizId);
    if (biz) { biz.name = name; biz.icon = icon; }
    await saveBusinessList();
    document.getElementById('bizBizOverlay').classList.remove('show');
    renderBizSwitcher();
    showToast('Nama bisnis diperbarui ✓');
  }
});
document.getElementById('bizDeleteBtn').addEventListener('click', () => {
  if (businesses.length <= 1) { showToast('Minimal harus ada 1 bisnis'); return; }
  const biz = businesses.find(b => b.id === currentBizId);
  showConfirm('Hapus Bisnis?', `Semua data "${biz?biz.name:''}" (bahan, barang, transaksi) akan dihapus permanen. Saldo Utama tidak berubah.`, async () => {
    const idToDelete = currentBizId;
    businesses = businesses.filter(b => b.id !== idToDelete);
    await saveBusinessList();
    try {
      await window.storage.delete(`bizcat_${currentUserId}_${idToDelete}`);
      await window.storage.delete(`bizitems_${currentUserId}_${idToDelete}`);
      await window.storage.delete(`bizstocklog_${currentUserId}_${idToDelete}`);
      await window.storage.delete(`biztx_${currentUserId}_${idToDelete}`);
      await window.storage.delete(`bizgoods_${currentUserId}_${idToDelete}`);
      await window.storage.delete(`bizgoodssales_${currentUserId}_${idToDelete}`);
    } catch(_) {}
    currentBizId = null;
    await loadBusinessList();
    await loadBizData();
    renderBizAll();
    showToast('Bisnis dihapus');
  }, 'Hapus Bisnis');
});

/* ---- Kategori Bahan: chip filter + hapus ---- */
function renderBizCatChips() {
  const wrap = document.getElementById('bizCatChips');
  if (!bizCategories.length) {
    wrap.innerHTML = `<span style="font-size:11.5px;color:var(--muted);font-weight:600;">Belum ada kategori bahan — tambah lewat tombol "＋ Bahan"</span>`;
    return;
  }
  const chips = [`<div class="biz-cat-chip ${bizCatFilter==='semua'?'active':''}" data-bizcatfilter="semua"><span>Semua</span></div>`]
    .concat(bizCategories.map(c => `
      <div class="biz-cat-chip ${bizCatFilter===c.id?'active':''}" data-bizcatfilter="${c.id}">
        <span>${c.name}</span>
        <button class="biz-cat-del" data-delbizcat="${c.id}" title="Hapus kategori">✕</button>
      </div>`));
  wrap.innerHTML = chips.join('');
}
document.getElementById('bizCatChips').addEventListener('click', e => {
  const delBtn = e.target.closest('[data-delbizcat]');
  if (delBtn) {
    const catId = delBtn.dataset.delbizcat;
    const used  = bizItems.some(i => i.categoryId === catId);
    const msg   = used ? 'Kategori ini masih dipakai oleh beberapa bahan — bahan tersebut akan tampil tanpa kategori.' : 'Hapus kategori bahan ini?';
    showConfirm('Hapus Kategori Bahan?', msg, async () => {
      bizCategories = bizCategories.filter(c => c.id !== catId);
      bizItems.forEach(i => { if (i.categoryId === catId) i.categoryId = null; });
      await saveBizCategories(); await saveBizItems();
      if (bizCatFilter === catId) bizCatFilter = 'semua';
      renderBizCatChips(); renderBizItemList();
      showToast('Kategori bahan dihapus');
    });
    return;
  }
  const chip = e.target.closest('[data-bizcatfilter]'); if (!chip) return;
  bizCatFilter = chip.dataset.bizcatfilter;
  renderBizCatChips(); renderBizItemList();
});

/* ---- Bahan: daftar kartu kecil & minimalis ---- */
function buildBizItemCardHtml(item) {
  const satuan  = item.satuan ? ' ' + item.satuan : '';
  const stok    = item.stok ?? 0;
  const harga   = item.harga ?? 0;
  const stokLow = stok <= 0;
  const total   = harga * stok;
  return `
    <div class="biz-item-card" data-bizitem="${item.id}">
      <div class="biz-item-top">
        <div class="biz-item-icon" data-bizicon="${item.id}" title="Klik untuk ganti foto">
          ${iconHtml(item.icon)}<span class="icon-edit-badge">📷</span>
        </div>
        <div class="biz-item-body">
          <div class="biz-item-name">${item.name}</div>
          <div class="biz-item-sub">${fmtRupiah(harga)}${satuan}</div>
          <div class="biz-item-sub ${stokLow?'biz-stok-low':''}">Stok: ${stok}${satuan}</div>
          <div class="biz-item-sub biz-item-total">Total: ${fmtRupiah(total)}</div>
        </div>
        <button class="biz-item-del" data-delbizitem="${item.id}" title="Hapus bahan">✕</button>
      </div>
      <div class="biz-item-actions">
        <button class="biz-item-qty-btn minus" data-bizstock="minus" data-bizitem="${item.id}" title="Kurangi stok (pakai)">− Pakai</button>
        <button class="biz-item-qty-btn plus" data-bizstock="plus" data-bizitem="${item.id}" title="Tambah stok (restock)">+ Restock</button>
        <button class="biz-item-hist-btn" data-bizhist="${item.id}" title="Riwayat stok">🕘</button>
      </div>
    </div>`;
}
/* ---- Ringkasan Bahan: jumlah jenis & total nilai (harga x stok) semua bahan ---- */
function renderBizItemStats() {
  const countEl = document.getElementById('bizItemCountTotal');
  const valueEl = document.getElementById('bizItemValueTotal');
  if (countEl) countEl.textContent = `${bizItems.length} Jenis`;
  if (valueEl) {
    const totalValue = bizItems.reduce((s, i) => s + ((i.harga || 0) * (i.stok || 0)), 0);
    valueEl.textContent = fmtRupiah(totalValue);
  }
}
/* ---- Cari & urutkan bahan ---- */
function getFilteredSortedBizItems() {
  let items = bizCatFilter === 'semua' ? [...bizItems] : bizItems.filter(i => i.categoryId === bizCatFilter);
  const q = bizItemSearch.trim().toLowerCase();
  if (q) items = items.filter(i => i.name.toLowerCase().includes(q));
  switch (bizItemSort) {
    case 'name-asc':   items.sort((a,b) => a.name.localeCompare(b.name)); break;
    case 'name-desc':  items.sort((a,b) => b.name.localeCompare(a.name)); break;
    case 'stok-asc':   items.sort((a,b) => (a.stok||0) - (b.stok||0)); break;
    case 'stok-desc':  items.sort((a,b) => (b.stok||0) - (a.stok||0)); break;
    case 'harga-asc':  items.sort((a,b) => (a.harga||0) - (b.harga||0)); break;
    case 'harga-desc': items.sort((a,b) => (b.harga||0) - (a.harga||0)); break;
    default: break; /* urutan input asli */
  }
  return items;
}
function renderBizItemList() {
  const wrap  = document.getElementById('bizItemList');
  renderBizItemStats();
  const items = getFilteredSortedBizItems();
  if (!items.length) {
    const msg = bizItemSearch.trim() ? `Tidak ada bahan yang cocok dengan "${bizItemSearch.trim()}".` : 'Belum ada bahan.';
    wrap.innerHTML = `<div class="empty"><div class="e-icon">🧺</div>${msg}</div>`;
    return;
  }
  wrap.innerHTML = items.map(buildBizItemCardHtml).join('');
}
document.getElementById('bizItemSearchInput').addEventListener('input', e => {
  bizItemSearch = e.target.value;
  renderBizItemList();
});
document.getElementById('bizItemSortSelect').addEventListener('change', e => {
  bizItemSort = e.target.value;
  renderBizItemList();
});
document.getElementById('bizItemList').addEventListener('click', e => {
  const delBtn = e.target.closest('[data-delbizitem]');
  if (delBtn) {
    const id = delBtn.dataset.delbizitem;
    showConfirm('Hapus Bahan?', 'Data bahan ini akan dihapus permanen, termasuk riwayat stoknya.', async () => {
      bizItems = bizItems.filter(x => x.id !== id);
      bizStockLog = bizStockLog.filter(l => l.itemId !== id);
      await saveBizItems(); await saveBizStockLog(); renderBizItemList();
      showToast('Bahan dihapus');
    });
    return;
  }
  const stockBtn = e.target.closest('[data-bizstock]');
  if (stockBtn) { e.stopPropagation(); openBizStockModal(stockBtn.dataset.bizitem, stockBtn.dataset.bizstock); return; }
  const histBtn = e.target.closest('[data-bizhist]');
  if (histBtn) { e.stopPropagation(); openBizStockHistModal(histBtn.dataset.bizhist); return; }
  const iconEl = e.target.closest('[data-bizicon]');
  if (iconEl) { e.stopPropagation(); pendingBizIconTargetId = iconEl.dataset.bizicon; document.getElementById('bizPhotoFileInput').click(); return; }
  const card = e.target.closest('.biz-item-card'); if (!card) return;
  const item = bizItems.find(x => x.id === card.dataset.bizitem);
  if (item) openBizItemModal(item);
});

/* ---- Atur Stok Bahan: Restock (+) / Pakai (−), plus catat ke riwayat ---- */
function openBizStockModal(itemId, mode) {
  const item = bizItems.find(x => x.id === itemId);
  if (!item) return;
  bizStockModalItemId = itemId;
  bizStockModalMode    = mode;
  const satuan = item.satuan ? ' ' + item.satuan : '';
  document.getElementById('bizStockModalTitle').textContent = mode === 'plus' ? '➕ Tambah Stok (Restock)' : '➖ Kurangi Stok (Pakai)';
  document.getElementById('bizStockItemLabel').textContent  = `${item.name} — Stok saat ini: ${item.stok ?? 0}${satuan}`;
  document.getElementById('bizStockQtyLabel').textContent   = mode === 'plus' ? 'Jumlah ditambahkan' : 'Jumlah dipakai';
  document.getElementById('bizStockQtyInput').value  = '';
  document.getElementById('bizStockNoteInput').value = mode === 'plus' ? '' : '';
  document.getElementById('bizStockNoteInput').placeholder = mode === 'plus' ? 'cth: Beli dari supplier' : 'cth: Dipakai untuk produksi';
  document.getElementById('bizStockResultHint').style.display = 'none';
  document.getElementById('bizStockOverlay').classList.add('show');
  setTimeout(() => document.getElementById('bizStockQtyInput').focus(), 50);
}
document.getElementById('bizStockCancelBtn').addEventListener('click', () => document.getElementById('bizStockOverlay').classList.remove('show'));
document.getElementById('bizStockOverlay').addEventListener('click', e => { if (e.target.id === 'bizStockOverlay') document.getElementById('bizStockOverlay').classList.remove('show'); });
document.getElementById('bizStockQtyInput').addEventListener('input', () => {
  const el = document.getElementById('bizStockQtyInput');
  el.value = el.value.replace(/\D/g, '');
  const item = bizItems.find(x => x.id === bizStockModalItemId);
  const qty  = parseInt(el.value, 10) || 0;
  const hintEl = document.getElementById('bizStockResultHint');
  if (item && qty > 0) {
    const current = item.stok ?? 0;
    const result  = bizStockModalMode === 'plus' ? current + qty : Math.max(0, current - qty);
    const satuan  = item.satuan ? ' ' + item.satuan : '';
    hintEl.textContent   = `Stok setelah disimpan: ${result}${satuan}`;
    hintEl.style.display = 'block';
  } else {
    hintEl.style.display = 'none';
  }
});
document.getElementById('bizStockSaveBtn').addEventListener('click', async () => {
  const item = bizItems.find(x => x.id === bizStockModalItemId);
  if (!item) return;
  const qty = parseInt(document.getElementById('bizStockQtyInput').value.replace(/\D/g, ''), 10) || 0;
  if (qty <= 0) { showToast('Isi jumlah terlebih dahulu'); return; }
  const note = document.getElementById('bizStockNoteInput').value.trim();
  const current = item.stok ?? 0;
  const delta   = bizStockModalMode === 'plus' ? qty : -Math.min(qty, current);
  const result  = Math.max(0, current + delta);
  item.stok = result;
  bizStockLog.unshift({
    id: uid(),
    itemId: item.id,
    delta,
    resultStok: result,
    note: note || (bizStockModalMode === 'plus' ? 'Restock' : 'Pakai stok'),
    date: new Date().toISOString().slice(0,10),
    createdAt: Date.now()
  });
  await saveBizItems(); await saveBizStockLog();
  /* Restock (beli tambahan bahan) memotong Saldo Bisnis sebesar qty x harga.
     Pakai stok (mode minus) tidak punya efek kas — bahan sudah dibayar saat dibeli. */
  if (bizStockModalMode === 'plus' && (item.harga ?? 0) > 0) {
    await chargeBizStockPurchase(item.name, qty, item.harga, item.satuan);
  }
  document.getElementById('bizStockOverlay').classList.remove('show');
  renderBizItemList(); renderBizFinance(); renderBizTxList();
  showToast(bizStockModalMode === 'plus'
    ? `Stok ditambahkan ✓${(item.harga??0)>0 ? ' — Saldo Bisnis terpotong '+fmtRupiah(qty*item.harga) : ''}`
    : 'Stok dikurangi ✓');
});

/* ---- Riwayat Stok Bahan ---- */
function buildBizStockHistItemHtml(log) {
  const isPlus = log.delta > 0;
  const sign   = isPlus ? '+' : '−';
  return `
    <div class="biz-hist-item">
      <div class="biz-hist-mid">
        <div class="biz-hist-note">${log.note || (isPlus ? 'Restock' : 'Pakai stok')}</div>
        <div class="biz-hist-date">${fmtDateShort(log.date)} · Sisa stok: ${log.resultStok}</div>
      </div>
      <div class="biz-hist-delta ${isPlus?'plus':'minus'}">${sign} ${Math.abs(log.delta)}</div>
    </div>`;
}
function openBizStockHistModal(itemId) {
  const item = bizItems.find(x => x.id === itemId);
  if (!item) return;
  document.getElementById('bizStockHistTitle').textContent = `🕘 Riwayat Stok — ${item.name}`;
  const logs = bizStockLog.filter(l => l.itemId === itemId).sort((a,b) => (b.createdAt||0) - (a.createdAt||0));
  const wrap = document.getElementById('bizStockHistList');
  wrap.innerHTML = logs.length
    ? logs.map(buildBizStockHistItemHtml).join('')
    : `<div class="empty"><div class="e-icon">🕘</div>Belum ada riwayat perubahan stok.</div>`;
  document.getElementById('bizStockHistOverlay').classList.add('show');
}
document.getElementById('bizStockHistCloseBtn').addEventListener('click', () => document.getElementById('bizStockHistOverlay').classList.remove('show'));
document.getElementById('bizStockHistOverlay').addEventListener('click', e => { if (e.target.id === 'bizStockHistOverlay') document.getElementById('bizStockHistOverlay').classList.remove('show'); });

/* ---- Bahan: pilih/tambah kategori bahan di dalam modal ---- */
function fillBizItemCatSelect(selectedId) {
  const sel  = document.getElementById('bizItemCatSelect');
  const opts = bizCategories.map(c => `<option value="${c.id}">${c.name}</option>`).join('');
  sel.innerHTML = opts + `<option value="__add__">➕ Tambah Kategori</option>`;
  if (selectedId) sel.value = selectedId;
  document.getElementById('bizNewCatSection').style.display = sel.value === '__add__' ? 'block' : 'none';
}
document.getElementById('bizItemCatSelect').addEventListener('change', () => {
  const v = document.getElementById('bizItemCatSelect').value;
  document.getElementById('bizNewCatSection').style.display = v === '__add__' ? 'block' : 'none';
  if (v === '__add__') document.getElementById('bizNewCatInput').focus();
});
document.getElementById('bizCancelCatBtn').addEventListener('click', () => {
  document.getElementById('bizNewCatSection').style.display = 'none';
  document.getElementById('bizNewCatInput').value = '';
  if (bizCategories.length) document.getElementById('bizItemCatSelect').value = bizCategories[0].id;
});
document.getElementById('bizAddCatBtn').addEventListener('click', async () => {
  const input = document.getElementById('bizNewCatInput'), name = input.value.trim();
  if (!name) { showToast('Tulis nama kategori dulu'); return; }
  const existing = bizCategories.find(c => c.name.toLowerCase() === name.toLowerCase());
  if (existing) { fillBizItemCatSelect(existing.id); input.value=''; showToast(`Kategori "${existing.name}" sudah ada — dipilih`); return; }
  const newCat = { id: uid(), name };
  bizCategories.push(newCat);
  await saveBizCategories(); fillBizItemCatSelect(newCat.id); input.value = '';
  renderBizCatChips();
  showToast(`Kategori "${name}" ditambahkan`);
});

/* ---- Bahan: modal tambah/edit ---- */
function applyBizPhotoPreview(dataUrl) {
  const ph  = document.getElementById('bizPhotoPlaceholder');
  const img = document.getElementById('bizPhotoPreview');
  if (dataUrl && dataUrl.startsWith('data:image')) { img.src = dataUrl; img.style.display = 'block'; ph.style.display = 'none'; }
  else { img.style.display = 'none'; ph.style.display = 'flex'; ph.textContent = dataUrl || '📦'; }
}
function openBizItemModal(item) {
  editingBizItemId = item ? item.id : null;
  pendingBizIcon   = item ? (item.icon || null) : null;
  document.getElementById('bizItemModalTitle').textContent = item ? 'Edit Bahan' : 'Bahan Baru';
  document.getElementById('bizItemSaveBtn').textContent    = item ? 'Update' : 'Simpan';
  document.getElementById('bizItemNameInput').value   = item ? item.name : '';
  document.getElementById('bizItemHargaInput').value  = (item && item.harga) ? formatRupiahInput(String(item.harga)) : '';
  document.getElementById('bizItemStokInput').value   = item ? String(item.stok ?? '') : '';
  document.getElementById('bizItemSatuanInput').value = item ? (item.satuan || '') : '';
  document.getElementById('bizNewCatInput').value = '';
  fillBizItemCatSelect(item ? item.categoryId : (bizCategories[0] ? bizCategories[0].id : null));
  applyBizPhotoPreview(pendingBizIcon);
  updateBizItemSubtotalHint();
  document.getElementById('bizItemOverlay').classList.add('show');
}
document.getElementById('openBizItemModalBtn').addEventListener('click', () => openBizItemModal(null));
document.getElementById('bizItemCancelBtn').addEventListener('click', () => document.getElementById('bizItemOverlay').classList.remove('show'));
document.getElementById('bizItemOverlay').addEventListener('click', e => { if (e.target.id === 'bizItemOverlay') document.getElementById('bizItemOverlay').classList.remove('show'); });
document.getElementById('bizPhotoPicker').addEventListener('click', () => { pendingBizIconTargetId = null; document.getElementById('bizPhotoFileInput').click(); });

/* ---- Subtotal langsung (Harga x Stok) di modal Bahan ---- */
function updateBizItemSubtotalHint() {
  const harga = parseInt(document.getElementById('bizItemHargaInput').value.replace(/\D/g, ''), 10) || 0;
  const stok  = parseInt(document.getElementById('bizItemStokInput').value.replace(/\D/g, ''), 10) || 0;
  const hintEl = document.getElementById('bizItemSubtotalHint');
  const valEl  = document.getElementById('bizItemSubtotalVal');
  if (!hintEl || !valEl) return;
  if (harga > 0 && stok > 0) {
    valEl.textContent = fmtRupiah(harga * stok);
    hintEl.style.display = 'block';
  } else {
    hintEl.style.display = 'none';
  }
}
document.getElementById('bizItemHargaInput').addEventListener('input', () => {
  const el = document.getElementById('bizItemHargaInput');
  el.value = formatRupiahInput(el.value); el.setSelectionRange(el.value.length, el.value.length);
  updateBizItemSubtotalHint();
});
document.getElementById('bizItemStokInput').addEventListener('input', () => {
  const el = document.getElementById('bizItemStokInput');
  el.value = el.value.replace(/\D/g, '');
  updateBizItemSubtotalHint();
});

/* Foto bahan: dipakai baik dari dalam modal (picker) maupun langsung
   dari kartu bahan di dashboard (klik ikon foto → ganti dari galeri) */
document.getElementById('bizPhotoFileInput').addEventListener('change', function(e) {
  const file = e.target.files[0]; e.target.value = '';
  if (!file) return;
  const reader = new FileReader();
  reader.onload = ev => {
    const img = new Image();
    img.onload = () => {
      const S = 160, canvas = document.createElement('canvas');
      canvas.width = S; canvas.height = S;
      const ctx = canvas.getContext('2d');
      const scale = Math.max(S/img.width, S/img.height);
      const w = img.width*scale, h = img.height*scale;
      ctx.drawImage(img, (S-w)/2, (S-h)/2, w, h);
      const url = canvas.toDataURL('image/jpeg', 0.85);
      if (pendingBizIconTargetId) {
        const it = bizItems.find(x => x.id === pendingBizIconTargetId);
        if (it) { it.icon = url; saveBizItems(); renderBizItemList(); showToast('Foto bahan diperbarui ✓'); }
        pendingBizIconTargetId = null;
      } else {
        pendingBizIcon = url;
        applyBizPhotoPreview(url);
      }
    };
    img.onerror = () => showToast('Gagal membaca gambar');
    img.src = ev.target.result;
  };
  reader.onerror = () => showToast('Gagal membaca file');
  reader.readAsDataURL(file);
});

document.getElementById('bizItemSaveBtn').addEventListener('click', async () => {
  if (document.getElementById('bizItemCatSelect').value === '__add__') { showToast('Selesaikan menambah kategori dulu'); return; }
  const name       = document.getElementById('bizItemNameInput').value.trim();
  const catVal     = document.getElementById('bizItemCatSelect').value;
  const categoryId = catVal || null;
  const harga      = parseInt(document.getElementById('bizItemHargaInput').value.replace(/\D/g,''), 10) || 0;
  const stok       = parseInt(document.getElementById('bizItemStokInput').value.replace(/\D/g,''), 10) || 0;
  const satuan     = document.getElementById('bizItemSatuanInput').value.trim();
  if (!name) { showToast('Tulis nama bahan dulu'); return; }
  const icon = pendingBizIcon || '📦';
  if (editingBizItemId) {
    const it = bizItems.find(x => x.id === editingBizItemId);
    const oldStok = it ? (it.stok ?? 0) : 0;
    if (it) { it.name=name; it.categoryId=categoryId; it.harga=harga; it.stok=stok; it.satuan=satuan; it.icon=icon; }
    /* Kalau stok ditambah lewat edit (bukan lewat tombol Restock), tetap
       dianggap "beli bahan" — potong Saldo Bisnis sebesar selisihnya. */
    if (stok > oldStok && harga > 0) {
      await chargeBizStockPurchase(name, (stok - oldStok), harga, satuan);
    }
    await saveBizItems();
    document.getElementById('bizItemOverlay').classList.remove('show');
    renderBizItemList(); renderBizFinance(); renderBizTxList();
    showToast('Bahan diperbarui ✓');
  } else {
    bizItems.push({ id: uid(), name, categoryId, harga, stok, satuan, icon });
    await saveBizItems();
    if (stok > 0 && harga > 0) {
      await chargeBizStockPurchase(name, stok, harga, satuan);
    }
    document.getElementById('bizItemOverlay').classList.remove('show');
    renderBizItemList(); renderBizFinance(); renderBizTxList();
    showToast('Bahan ditambahkan ✓' + (stok > 0 && harga > 0 ? ` — Saldo Bisnis terpotong ${fmtRupiah(stok*harga)}` : ''));
  }
});

/* ---- Catat biaya pembelian bahan (mengurangi Saldo Bisnis, TIDAK menyentuh Saldo Utama) ---- */
async function chargeBizStockPurchase(itemName, qty, hargaSatuan, satuan) {
  const amount = qty * hargaSatuan;
  if (amount <= 0) return;
  const t = {
    id: uid(), type: 'biaya', amount,
    date: new Date().toISOString().slice(0,10),
    note: `[Bahan] Beli ${itemName} x${qty}${satuan ? ' '+satuan : ''}`
  };
  bizTx.push(t);
  await saveBizTx();
}

/* ============================================================
   BARANG SAYA (barang jadi yang dijual, mis. Mie Jebew)
   - Desain kartu & toolbar sama seperti Bahan, memakai kategori
     (bizCategories) yang SAMA dengan Bahan.
   - Setiap penjualan otomatis: mengurangi stok barang, tercatat di
     bizGoodsSales (utk statistik per-item & per-hari), DAN membuat
     2 baris tertaut di bizTx ('pemasukan' = harga jual x qty,
     'biaya' = harga modal x qty sbg HPP) lewat syncBizCashLink yang
     sudah ada, sehingga Penghasilan Kotor/Bersih Bisnis, Riwayat
     Transaksi Bisnis, ledger utama (transactions), Kategori, History
     & Statistik semuanya otomatis sinkron dengan satu sumber data.
   ============================================================ */

/* ---- Kategori Barang: pakai bizCategories yang sama, filter sendiri ---- */
function renderBizGoodsCatChips() {
  const wrap = document.getElementById('bizGoodsCatChips');
  if (!wrap) return;
  if (!bizCategories.length) {
    wrap.innerHTML = `<span style="font-size:11.5px;color:var(--muted);font-weight:600;">Belum ada kategori — tambah lewat tombol "＋ Barang" atau "＋ Bahan"</span>`;
    return;
  }
  const chips = [`<div class="biz-cat-chip ${bizGoodsCatFilter==='semua'?'active':''}" data-bizgoodscatfilter="semua"><span>Semua</span></div>`]
    .concat(bizCategories.map(c => `
      <div class="biz-cat-chip ${bizGoodsCatFilter===c.id?'active':''}" data-bizgoodscatfilter="${c.id}">
        <span>${c.name}</span>
        <button class="biz-cat-del" data-delbizgoodscat="${c.id}" title="Hapus kategori">✕</button>
      </div>`));
  wrap.innerHTML = chips.join('');
}
document.getElementById('bizGoodsCatChips').addEventListener('click', e => {
  const delBtn = e.target.closest('[data-delbizgoodscat]');
  if (delBtn) {
    const catId = delBtn.dataset.delbizgoodscat;
    const used  = bizItems.some(i => i.categoryId === catId) || bizGoods.some(i => i.categoryId === catId);
    const msg   = used ? 'Kategori ini masih dipakai oleh beberapa bahan/barang — data tersebut akan tampil tanpa kategori.' : 'Hapus kategori ini?';
    showConfirm('Hapus Kategori?', msg, async () => {
      bizCategories = bizCategories.filter(c => c.id !== catId);
      bizItems.forEach(i => { if (i.categoryId === catId) i.categoryId = null; });
      bizGoods.forEach(i => { if (i.categoryId === catId) i.categoryId = null; });
      await saveBizCategories(); await saveBizItems(); await saveBizGoods();
      if (bizCatFilter === catId) bizCatFilter = 'semua';
      if (bizGoodsCatFilter === catId) bizGoodsCatFilter = 'semua';
      renderBizCatChips(); renderBizItemList();
      renderBizGoodsCatChips(); renderBizGoodsList();
      showToast('Kategori dihapus');
    });
    return;
  }
  const chip = e.target.closest('[data-bizgoodscatfilter]'); if (!chip) return;
  bizGoodsCatFilter = chip.dataset.bizgoodscatfilter;
  renderBizGoodsCatChips(); renderBizGoodsList();
});

/* ---- Agregat penjualan per barang ---- */
function bizGoodsSoldQty(goodsId)    { return bizGoodsSales.filter(s => s.goodsId === goodsId).reduce((s,x) => s + x.qty, 0); }
function bizGoodsKotorTotal(goodsId) { return bizGoodsSales.filter(s => s.goodsId === goodsId).reduce((s,x) => s + x.kotor, 0); }
function bizGoodsBersihTotal(goodsId){ return bizGoodsSales.filter(s => s.goodsId === goodsId).reduce((s,x) => s + x.bersih, 0); }

/* ---- Barang: kartu kecil & minimalis (desain sama seperti Bahan) ---- */
function buildBizGoodsCardHtml(item) {
  const satuan     = item.satuan ? ' ' + item.satuan : '';
  const stok       = item.stok ?? 0;
  const hargaModal = item.hargaModal ?? 0;
  const hargaJual  = item.hargaJual ?? 0;
  const stokLow    = stok <= 0;
  const terjual    = bizGoodsSoldQty(item.id);
  const bersih     = bizGoodsBersihTotal(item.id);
  return `
    <div class="biz-item-card" data-bizgoods="${item.id}">
      <div class="biz-item-top">
        <div class="biz-item-icon" data-bizgoodsicon="${item.id}" title="Klik untuk ganti foto">
          ${iconHtml(item.icon)}<span class="icon-edit-badge">📷</span>
        </div>
        <div class="biz-item-body">
          <div class="biz-item-name">${item.name}</div>
          <div class="biz-item-sub">Jual ${fmtRupiah(hargaJual)}${satuan} · Modal ${fmtRupiah(hargaModal)}</div>
          <div class="biz-item-sub ${stokLow?'biz-stok-low':''}">Stok: ${stok}${satuan} · Terjual: ${terjual}${satuan}</div>
          <div class="biz-item-sub biz-item-total">Untung Bersih: ${fmtRupiah(bersih)}</div>
        </div>
        <button class="biz-item-del" data-delbizgoods="${item.id}" title="Hapus barang">✕</button>
      </div>
      <div class="biz-item-actions">
        <button class="biz-item-qty-btn plus" data-bizgoodsstock="${item.id}" title="Tambah stok (produksi/restock)">+ Stok</button>
        <button class="biz-item-qty-btn sell" data-bizgoodssell="${item.id}" title="Catat penjualan">🛒 Jual</button>
        <button class="biz-item-hist-btn" data-bizgoodshist="${item.id}" title="Riwayat penjualan">🕘</button>
      </div>
    </div>`;
}
/* ---- Ringkasan Barang: jenis, terjual (semua/hari ini), kotor & bersih total ---- */
function renderBizGoodsStats() {
  const countEl = document.getElementById('bizGoodsCountTotal');
  const soldEl  = document.getElementById('bizGoodsSoldTotal');
  const todayEl = document.getElementById('bizGoodsSoldTodayTotal');
  const kotorEl = document.getElementById('bizGoodsKotorTotal');
  const bersihEl = document.getElementById('bizGoodsBersihTotal');
  if (countEl) countEl.textContent = `${bizGoods.length} Jenis`;
  const todayISO = new Date().toISOString().slice(0,10);
  let totalQty = 0, todayQty = 0, totalKotor = 0, totalBersih = 0;
  bizGoodsSales.forEach(s => {
    totalQty += s.qty; totalKotor += s.kotor; totalBersih += s.bersih;
    if (s.date === todayISO) todayQty += s.qty;
  });
  if (soldEl)  soldEl.textContent  = `${totalQty} pcs`;
  if (todayEl) todayEl.textContent = `${todayQty} pcs`;
  if (kotorEl) kotorEl.textContent = fmtRupiah(totalKotor);
  if (bersihEl) bersihEl.textContent = fmtRupiah(totalBersih);
}
/* ---- Cari & urutkan barang ---- */
function getFilteredSortedBizGoods() {
  let items = bizGoodsCatFilter === 'semua' ? [...bizGoods] : bizGoods.filter(i => i.categoryId === bizGoodsCatFilter);
  const q = bizGoodsSearch.trim().toLowerCase();
  if (q) items = items.filter(i => i.name.toLowerCase().includes(q));
  switch (bizGoodsSort) {
    case 'name-asc':     items.sort((a,b) => a.name.localeCompare(b.name)); break;
    case 'name-desc':    items.sort((a,b) => b.name.localeCompare(a.name)); break;
    case 'stok-asc':     items.sort((a,b) => (a.stok||0) - (b.stok||0)); break;
    case 'stok-desc':    items.sort((a,b) => (b.stok||0) - (a.stok||0)); break;
    case 'terjual-desc': items.sort((a,b) => bizGoodsSoldQty(b.id) - bizGoodsSoldQty(a.id)); break;
    default: break;
  }
  return items;
}
function renderBizGoodsList() {
  const wrap = document.getElementById('bizGoodsList');
  if (!wrap) return;
  renderBizGoodsStats();
  const items = getFilteredSortedBizGoods();
  if (!items.length) {
    const msg = bizGoodsSearch.trim() ? `Tidak ada barang yang cocok dengan "${bizGoodsSearch.trim()}".` : 'Belum ada barang. Tambahkan lewat tombol "＋ Barang".';
    wrap.innerHTML = `<div class="empty"><div class="e-icon">📦</div>${msg}</div>`;
    return;
  }
  wrap.innerHTML = items.map(buildBizGoodsCardHtml).join('');
}
document.getElementById('bizGoodsSearchInput').addEventListener('input', e => {
  bizGoodsSearch = e.target.value;
  renderBizGoodsList();
});
document.getElementById('bizGoodsSortSelect').addEventListener('change', e => {
  bizGoodsSort = e.target.value;
  renderBizGoodsList();
});
document.getElementById('bizGoodsList').addEventListener('click', e => {
  const delBtn = e.target.closest('[data-delbizgoods]');
  if (delBtn) {
    const id = delBtn.dataset.delbizgoods;
    showConfirm('Hapus Barang?', 'Data barang ini akan dihapus permanen, termasuk riwayat penjualannya (transaksi bisnis terkait juga akan dihapus).', async () => {
      const relatedSales = bizGoodsSales.filter(s => s.goodsId === id);
      for (const s of relatedSales) {
        if (s.bizTxIncomeId) { bizTx = bizTx.filter(t => t.id !== s.bizTxIncomeId); await removeBizCashLink(s.bizTxIncomeId); }
        if (s.bizTxCostId)   { bizTx = bizTx.filter(t => t.id !== s.bizTxCostId);   await removeBizCashLink(s.bizTxCostId); }
      }
      bizGoodsSales = bizGoodsSales.filter(s => s.goodsId !== id);
      bizGoods = bizGoods.filter(x => x.id !== id);
      await saveBizGoods(); await saveBizGoodsSales(); await saveBizTx();
      renderHero(); renderCatBreakdown(); renderTxList(); renderPeriodList();
      renderBizFinance(); renderBizTxList(); renderBizGoodsList(); renderBizGoodsSaleList();
      showToast('Barang dihapus');
    });
    return;
  }
  const stockBtn = e.target.closest('[data-bizgoodsstock]');
  if (stockBtn) { e.stopPropagation(); openBizGoodsStockModal(stockBtn.dataset.bizgoodsstock); return; }
  const sellBtn = e.target.closest('[data-bizgoodssell]');
  if (sellBtn) { e.stopPropagation(); openBizGoodsSaleModal(sellBtn.dataset.bizgoodssell); return; }
  const histBtn = e.target.closest('[data-bizgoodshist]');
  if (histBtn) { e.stopPropagation(); openBizGoodsSaleHistModal(histBtn.dataset.bizgoodshist); return; }
  const iconEl = e.target.closest('[data-bizgoodsicon]');
  if (iconEl) { e.stopPropagation(); pendingBizGoodsIconTargetId = iconEl.dataset.bizgoodsicon; document.getElementById('bizGoodsPhotoFileInput').click(); return; }
  const card = e.target.closest('.biz-item-card[data-bizgoods]'); if (!card) return;
  const item = bizGoods.find(x => x.id === card.dataset.bizgoods);
  if (item) openBizGoodsModal(item);
});

/* ---- Tambah Stok Barang (produksi/restock) — versi sederhana, tanpa log terpisah ---- */
function openBizGoodsStockModal(itemId) {
  const item = bizGoods.find(x => x.id === itemId);
  if (!item) return;
  bizGoodsStockModalItemId = itemId;
  const satuan = item.satuan ? ' ' + item.satuan : '';
  document.getElementById('bizGoodsStockItemLabel').textContent = `${item.name} — Stok saat ini: ${item.stok ?? 0}${satuan}`;
  document.getElementById('bizGoodsStockQtyInput').value  = '';
  document.getElementById('bizGoodsStockNoteInput').value = '';
  document.getElementById('bizGoodsStockResultHint').style.display = 'none';
  document.getElementById('bizGoodsStockOverlay').classList.add('show');
  setTimeout(() => document.getElementById('bizGoodsStockQtyInput').focus(), 50);
}
document.getElementById('bizGoodsStockCancelBtn').addEventListener('click', () => document.getElementById('bizGoodsStockOverlay').classList.remove('show'));
document.getElementById('bizGoodsStockOverlay').addEventListener('click', e => { if (e.target.id === 'bizGoodsStockOverlay') document.getElementById('bizGoodsStockOverlay').classList.remove('show'); });
document.getElementById('bizGoodsStockQtyInput').addEventListener('input', () => {
  const el = document.getElementById('bizGoodsStockQtyInput');
  el.value = el.value.replace(/\D/g, '');
  const item = bizGoods.find(x => x.id === bizGoodsStockModalItemId);
  const qty  = parseInt(el.value, 10) || 0;
  const hintEl = document.getElementById('bizGoodsStockResultHint');
  if (item && qty > 0) {
    const satuan = item.satuan ? ' ' + item.satuan : '';
    hintEl.textContent   = `Stok setelah disimpan: ${(item.stok ?? 0) + qty}${satuan}`;
    hintEl.style.display = 'block';
  } else {
    hintEl.style.display = 'none';
  }
});
document.getElementById('bizGoodsStockSaveBtn').addEventListener('click', async () => {
  const item = bizGoods.find(x => x.id === bizGoodsStockModalItemId);
  if (!item) return;
  const qty = parseInt(document.getElementById('bizGoodsStockQtyInput').value.replace(/\D/g, ''), 10) || 0;
  if (qty <= 0) { showToast('Isi jumlah terlebih dahulu'); return; }
  item.stok = (item.stok ?? 0) + qty;
  await saveBizGoods();
  document.getElementById('bizGoodsStockOverlay').classList.remove('show');
  renderBizGoodsList();
  showToast('Stok barang ditambahkan ✓');
});

/* ---- Jual Barang: mengurangi stok + tercatat sbg Kotor/Bersih & tertaut ke Keuangan Bisnis ---- */
function updateBizGoodsSaleHint() {
  const item = bizGoods.find(x => x.id === bizGoodsSaleModalItemId);
  const qty  = parseInt(document.getElementById('bizGoodsSaleQtyInput').value.replace(/\D/g, ''), 10) || 0;
  const hintEl = document.getElementById('bizGoodsSaleResultHint');
  if (item && qty > 0) {
    const kotor  = qty * (item.hargaJual ?? 0);
    const bersih = kotor - qty * (item.hargaModal ?? 0);
    hintEl.textContent   = `Kotor: ${fmtRupiah(kotor)} · Bersih: ${fmtRupiah(bersih)} · Sisa stok: ${Math.max(0,(item.stok??0)-qty)}`;
    hintEl.style.display = 'block';
  } else {
    hintEl.style.display = 'none';
  }
}
function openBizGoodsSaleModal(itemId) {
  const item = bizGoods.find(x => x.id === itemId);
  if (!item) return;
  bizGoodsSaleModalItemId = itemId;
  const satuan = item.satuan ? ' ' + item.satuan : '';
  document.getElementById('bizGoodsSaleItemLabel').textContent = `${item.name} — Stok tersedia: ${item.stok ?? 0}${satuan}`;
  document.getElementById('bizGoodsSaleQtyInput').value  = '';
  document.getElementById('bizGoodsSaleNoteInput').value = '';
  document.getElementById('bizGoodsSaleResultHint').style.display = 'none';
  const dateStr = new Date().toISOString().slice(0,10);
  selectedBizGoodsSaleDateISO = dateStr;
  const [y,m] = dateStr.split('-').map(Number); bizGoodsSaleCalViewYear = y; bizGoodsSaleCalViewMonth = m-1;
  document.getElementById('bizGoodsSaleDateFieldText').textContent = fmtDateLong(dateStr);
  document.getElementById('bizGoodsSaleCalendarPanel').style.display = 'none';
  renderBizGoodsSaleCalendar();
  document.getElementById('bizGoodsSaleOverlay').classList.add('show');
  setTimeout(() => document.getElementById('bizGoodsSaleQtyInput').focus(), 50);
}
document.getElementById('bizGoodsSaleCancelBtn').addEventListener('click', () => document.getElementById('bizGoodsSaleOverlay').classList.remove('show'));
document.getElementById('bizGoodsSaleOverlay').addEventListener('click', e => { if (e.target.id === 'bizGoodsSaleOverlay') document.getElementById('bizGoodsSaleOverlay').classList.remove('show'); });
document.getElementById('bizGoodsSaleQtyInput').addEventListener('input', () => {
  const el = document.getElementById('bizGoodsSaleQtyInput');
  el.value = el.value.replace(/\D/g, '');
  updateBizGoodsSaleHint();
});
document.getElementById('bizGoodsSaleDateFieldBtn').addEventListener('click', () => { const p=document.getElementById('bizGoodsSaleCalendarPanel'); p.style.display = p.style.display==='none' ? 'block' : 'none'; });
document.getElementById('bizGoodsSaleCalPrev').addEventListener('click', () => { bizGoodsSaleCalViewMonth--; if (bizGoodsSaleCalViewMonth<0){bizGoodsSaleCalViewMonth=11;bizGoodsSaleCalViewYear--;} renderBizGoodsSaleCalendar(); });
document.getElementById('bizGoodsSaleCalNext').addEventListener('click', () => { bizGoodsSaleCalViewMonth++; if (bizGoodsSaleCalViewMonth>11){bizGoodsSaleCalViewMonth=0;bizGoodsSaleCalViewYear++;} renderBizGoodsSaleCalendar(); });
function renderBizGoodsSaleCalendar() {
  document.getElementById('bizGoodsSaleCalMonthYear').textContent = `${MONTHS_ID[bizGoodsSaleCalViewMonth]} ${bizGoodsSaleCalViewYear}`;
  const grid = document.getElementById('bizGoodsSaleCalendarGrid');
  const firstDay = new Date(bizGoodsSaleCalViewYear, bizGoodsSaleCalViewMonth, 1).getDay();
  const daysInMonth = new Date(bizGoodsSaleCalViewYear, bizGoodsSaleCalViewMonth+1, 0).getDate();
  const todayISO = new Date().toISOString().slice(0,10);
  let cells = '';
  for (let i=0;i<firstDay;i++) cells += `<button class="cal-day disabled-empty" tabindex="-1"></button>`;
  for (let d=1; d<=daysInMonth; d++) {
    const iso = toISO(bizGoodsSaleCalViewYear, bizGoodsSaleCalViewMonth, d), cls = ['cal-day'];
    if (iso===todayISO) cls.push('today'); if (iso===selectedBizGoodsSaleDateISO) cls.push('selected');
    cells += `<button type="button" class="${cls.join(' ')}" data-iso="${iso}">${d}</button>`;
  }
  grid.innerHTML = cells;
}
document.getElementById('bizGoodsSaleCalendarGrid').addEventListener('click', e => {
  const btn = e.target.closest('[data-iso]'); if (!btn) return;
  selectedBizGoodsSaleDateISO = btn.dataset.iso;
  document.getElementById('bizGoodsSaleDateFieldText').textContent = fmtDateLong(selectedBizGoodsSaleDateISO);
  document.getElementById('bizGoodsSaleCalendarPanel').style.display = 'none';
  renderBizGoodsSaleCalendar();
});
document.getElementById('bizGoodsSaleSaveBtn').addEventListener('click', async () => {
  const item = bizGoods.find(x => x.id === bizGoodsSaleModalItemId);
  if (!item) return;
  const qty = parseInt(document.getElementById('bizGoodsSaleQtyInput').value.replace(/\D/g, ''), 10) || 0;
  if (qty <= 0) { showToast('Isi jumlah terjual dulu'); return; }
  if (qty > (item.stok ?? 0)) { showToast('Stok tidak cukup untuk jumlah ini'); return; }
  if (!selectedBizGoodsSaleDateISO) { showToast('Pilih tanggal'); return; }
  const note = document.getElementById('bizGoodsSaleNoteInput').value.trim();
  const hargaJual  = item.hargaJual ?? 0;
  const hargaModal = item.hargaModal ?? 0;
  const kotor  = qty * hargaJual;
  const bersih = kotor - qty * hargaModal;

  item.stok = (item.stok ?? 0) - qty;

  /* CATATAN PENTING (perbaikan double-counting biaya):
     Dulu di sini dibuat 2 baris bizTx: 'pemasukan' (kotor) DAN 'biaya' (HPP =
     qty x hargaModal). Itu keliru — biaya bahan bakunya SUDAH terpotong dari
     Saldo Bisnis saat Bahan dibeli (lihat chargeBizStockPurchase). Kalau HPP
     ditagih LAGI di sini, ongkos bahan yang sama kepotong 2x, jadi Saldo
     Bisnis malah anjlok padahal barusan jualan (harusnya nambah).
     Sekarang: penjualan HANYA menambah 'pemasukan' sebesar harga jual penuh
     ke Saldo Bisnis. Nilai HPP/hargaModal tetap disimpan & dipakai untuk
     hitung "Untung Bersih" (bersih) sebagai angka laporan/statistik saja,
     tanpa membuat transaksi kas kedua. */
  const saleId = uid();
  const incomeTx = { id: uid(), type: 'pemasukan', amount: kotor, date: selectedBizGoodsSaleDateISO, note: `[Barang] ${item.name} x${qty}${note ? ' — ' + note : ''}` };

  bizTx.push(incomeTx); await syncBizCashLink(incomeTx);
  await saveBizTx();

  bizGoodsSales.unshift({
    id: saleId, goodsId: item.id, qty, hargaJual, hargaModal, kotor, bersih,
    date: selectedBizGoodsSaleDateISO, note,
    bizTxIncomeId: incomeTx.id, bizTxCostId: null,
    createdAt: Date.now()
  });
  await saveBizGoods(); await saveBizGoodsSales();

  document.getElementById('bizGoodsSaleOverlay').classList.remove('show');
  renderHero(); renderCatBreakdown(); renderTxList(); renderPeriodList();
  renderBizFinance(); renderBizTxList(); renderBizGoodsList(); renderBizGoodsSaleList();
  showToast(`Penjualan dicatat ✓ Bersih ${fmtRupiah(bersih)}`);
});

/* ---- Riwayat Penjualan Barang (semua barang, dgn filter periode) ---- */
function isDateInBizGoodsPeriod(dateStr) { return isDateInBizPeriod(dateStr, bizGoodsPeriodType); }
function getFilteredBizGoodsSales() { return bizGoodsSales.filter(s => isDateInBizGoodsPeriod(s.date)); }
function renderBizGoodsPeriodHint() {
  const hint = document.getElementById('bizGoodsPeriodHint');
  if (!hint) return;
  const list = getFilteredBizGoodsSales();
  const qty    = list.reduce((s,x) => s + x.qty, 0);
  const kotor  = list.reduce((s,x) => s + x.kotor, 0);
  const bersih = list.reduce((s,x) => s + x.bersih, 0);
  hint.textContent = `${BIZ_PERIOD_LABEL[bizGoodsPeriodType]} — Terjual: ${qty} pcs · Kotor: ${fmtRupiah(kotor)} · Bersih: ${fmtRupiah(bersih)} (${list.length} transaksi)`;
}
document.getElementById('bizGoodsPeriodSegment').addEventListener('click', e => {
  const btn = e.target.closest('button'); if (!btn) return;
  bizGoodsPeriodType = btn.dataset.period;
  document.querySelectorAll('#bizGoodsPeriodSegment button').forEach(b => b.classList.toggle('active', b===btn));
  renderBizGoodsSaleList();
});
function buildBizGoodsSaleItemHtml(s) {
  const item   = bizGoods.find(x => x.id === s.goodsId);
  const name   = item ? item.name : 'Barang (dihapus)';
  const satuan = item && item.satuan ? ' ' + item.satuan : '';
  return `
    <div class="tx-item" data-bizgoodssaleid="${s.id}">
      <div class="tx-icon masuk"><span>🛒</span></div>
      <div class="tx-mid">
        <div class="cat">${name} × ${s.qty}${satuan}</div>
        <div class="note">Kotor ${fmtRupiah(s.kotor)} · Bersih ${fmtRupiah(s.bersih)}${s.note ? ' · ' + s.note : ''}</div>
      </div>
      <div class="tx-right">
        <div class="amt masuk">+ ${fmtRupiah(s.kotor)}</div>
        <div class="date">${fmtDateShort(s.date)}</div>
      </div>
      <button class="tx-del" data-delbizgoodssale="${s.id}">✕</button>
    </div>`;
}
function renderBizGoodsSaleList() {
  const wrap = document.getElementById('bizGoodsSaleList');
  if (!wrap) return;
  renderBizGoodsPeriodHint();
  const filtered = getFilteredBizGoodsSales();
  if (!filtered.length) {
    const msg = bizGoodsPeriodType === 'keseluruhan' ? 'Belum ada penjualan barang.' : `Belum ada penjualan untuk periode ${BIZ_PERIOD_LABEL[bizGoodsPeriodType].toLowerCase()}.`;
    wrap.innerHTML = `<div class="empty"><div class="e-icon">🛒</div>${msg}</div>`;
    return;
  }
  const sorted = [...filtered].sort((a,b) => (b.createdAt||0) - (a.createdAt||0));
  wrap.innerHTML = sorted.map(buildBizGoodsSaleItemHtml).join('');
}
async function removeBizGoodsSale(id) {
  const sale = bizGoodsSales.find(s => s.id === id);
  if (!sale) return;
  const item = bizGoods.find(x => x.id === sale.goodsId);
  if (item) item.stok = (item.stok ?? 0) + sale.qty; /* kembalikan stok */
  if (sale.bizTxIncomeId) { bizTx = bizTx.filter(t => t.id !== sale.bizTxIncomeId); await removeBizCashLink(sale.bizTxIncomeId); }
  if (sale.bizTxCostId)   { bizTx = bizTx.filter(t => t.id !== sale.bizTxCostId);   await removeBizCashLink(sale.bizTxCostId); }
  bizGoodsSales = bizGoodsSales.filter(s => s.id !== id);
  await saveBizGoods(); await saveBizGoodsSales(); await saveBizTx();
}
document.getElementById('bizGoodsSaleList').addEventListener('click', e => {
  const delBtn = e.target.closest('[data-delbizgoodssale]');
  if (delBtn) {
    const id = delBtn.dataset.delbizgoodssale;
    showConfirm('Hapus Penjualan?', 'Stok akan dikembalikan & transaksi terkait di Keuangan Bisnis akan dihapus.', async () => {
      await removeBizGoodsSale(id);
      renderHero(); renderCatBreakdown(); renderTxList(); renderPeriodList();
      renderBizFinance(); renderBizTxList(); renderBizGoodsList(); renderBizGoodsSaleList();
      showToast('Penjualan dihapus, stok dikembalikan');
    });
  }
});

/* ---- Riwayat Penjualan per Barang: dikelompokkan per hari ("berapa item terjual perhari") ---- */
function openBizGoodsSaleHistModal(itemId) {
  const item = bizGoods.find(x => x.id === itemId);
  if (!item) return;
  document.getElementById('bizGoodsSaleHistTitle').textContent = `🧾 Riwayat Penjualan — ${item.name}`;
  const sales = bizGoodsSales.filter(s => s.goodsId === itemId);
  const totalQty = sales.reduce((s,x) => s + x.qty, 0);
  const totalKotor = sales.reduce((s,x) => s + x.kotor, 0);
  const totalBersih = sales.reduce((s,x) => s + x.bersih, 0);
  const summaryEl = document.getElementById('bizGoodsSaleHistSummary');
  summaryEl.style.display = 'block';
  summaryEl.innerHTML = `Total Terjual: <span>${totalQty}${item.satuan?(' '+item.satuan):''}</span> · Kotor: <span>${fmtRupiah(totalKotor)}</span> · Bersih: <span>${fmtRupiah(totalBersih)}</span>`;

  /* kelompokkan per tanggal, urut terbaru dulu */
  const byDate = {};
  sales.forEach(s => {
    if (!byDate[s.date]) byDate[s.date] = { qty: 0, kotor: 0, bersih: 0 };
    byDate[s.date].qty    += s.qty;
    byDate[s.date].kotor  += s.kotor;
    byDate[s.date].bersih += s.bersih;
  });
  const dates = Object.keys(byDate).sort((a,b) => new Date(b) - new Date(a));
  const wrap = document.getElementById('bizGoodsSaleHistList');
  wrap.innerHTML = dates.length
    ? dates.map(d => `
        <div class="biz-hist-item">
          <div class="biz-hist-mid">
            <div class="biz-hist-note">${fmtDateShort(d)}</div>
            <div class="biz-hist-date">Kotor ${fmtRupiah(byDate[d].kotor)} · Bersih ${fmtRupiah(byDate[d].bersih)}</div>
          </div>
          <div class="biz-hist-delta plus">${byDate[d].qty}${item.satuan?(' '+item.satuan):''}</div>
        </div>`).join('')
    : `<div class="empty"><div class="e-icon">🕘</div>Belum ada penjualan untuk barang ini.</div>`;
  document.getElementById('bizGoodsSaleHistOverlay').classList.add('show');
}
document.getElementById('bizGoodsSaleHistCloseBtn').addEventListener('click', () => document.getElementById('bizGoodsSaleHistOverlay').classList.remove('show'));
document.getElementById('bizGoodsSaleHistOverlay').addEventListener('click', e => { if (e.target.id === 'bizGoodsSaleHistOverlay') document.getElementById('bizGoodsSaleHistOverlay').classList.remove('show'); });

/* ---- Barang: pilih/tambah kategori (pakai bizCategories yang sama) ---- */
function fillBizGoodsCatSelect(selectedId) {
  const sel  = document.getElementById('bizGoodsCatSelect');
  const opts = bizCategories.map(c => `<option value="${c.id}">${c.name}</option>`).join('');
  sel.innerHTML = opts + `<option value="__add__">➕ Tambah Kategori</option>`;
  if (selectedId) sel.value = selectedId;
  document.getElementById('bizGoodsNewCatSection').style.display = sel.value === '__add__' ? 'block' : 'none';
}
document.getElementById('bizGoodsCatSelect').addEventListener('change', () => {
  const v = document.getElementById('bizGoodsCatSelect').value;
  document.getElementById('bizGoodsNewCatSection').style.display = v === '__add__' ? 'block' : 'none';
  if (v === '__add__') document.getElementById('bizGoodsNewCatInput').focus();
});
document.getElementById('bizGoodsCancelCatBtn').addEventListener('click', () => {
  document.getElementById('bizGoodsNewCatSection').style.display = 'none';
  document.getElementById('bizGoodsNewCatInput').value = '';
  if (bizCategories.length) document.getElementById('bizGoodsCatSelect').value = bizCategories[0].id;
});
document.getElementById('bizGoodsAddCatBtn').addEventListener('click', async () => {
  const input = document.getElementById('bizGoodsNewCatInput'), name = input.value.trim();
  if (!name) { showToast('Tulis nama kategori dulu'); return; }
  const existing = bizCategories.find(c => c.name.toLowerCase() === name.toLowerCase());
  if (existing) { fillBizGoodsCatSelect(existing.id); input.value=''; showToast(`Kategori "${existing.name}" sudah ada — dipilih`); return; }
  const newCat = { id: uid(), name };
  bizCategories.push(newCat);
  await saveBizCategories(); fillBizGoodsCatSelect(newCat.id); input.value = '';
  renderBizCatChips(); renderBizGoodsCatChips();
  showToast(`Kategori "${name}" ditambahkan`);
});

/* ---- Barang: modal tambah/edit ---- */
function applyBizGoodsPhotoPreview(dataUrl) {
  const ph  = document.getElementById('bizGoodsPhotoPlaceholder');
  const img = document.getElementById('bizGoodsPhotoPreview');
  if (dataUrl && dataUrl.startsWith('data:image')) { img.src = dataUrl; img.style.display = 'block'; ph.style.display = 'none'; }
  else { img.style.display = 'none'; ph.style.display = 'flex'; ph.textContent = dataUrl || '📦'; }
}
function updateBizGoodsProfitHint() {
  const hargaModal = parseInt(document.getElementById('bizGoodsModalHargaInput').value.replace(/\D/g, ''), 10) || 0;
  const hargaJual  = parseInt(document.getElementById('bizGoodsJualHargaInput').value.replace(/\D/g, ''), 10) || 0;
  const hintEl = document.getElementById('bizGoodsProfitHint');
  const valEl  = document.getElementById('bizGoodsProfitVal');
  if (!hintEl || !valEl) return;
  if (hargaJual > 0) {
    const profit = hargaJual - hargaModal;
    valEl.textContent = fmtRupiah(profit);
    valEl.style.color = profit >= 0 ? 'var(--income)' : 'var(--expense)';
    hintEl.style.display = 'block';
  } else {
    hintEl.style.display = 'none';
  }
}
function openBizGoodsModal(item) {
  editingBizGoodsId  = item ? item.id : null;
  pendingBizGoodsIcon = item ? (item.icon || null) : null;
  document.getElementById('bizGoodsModalTitle').textContent = item ? 'Edit Barang' : 'Barang Baru';
  document.getElementById('bizGoodsSaveBtn').textContent    = item ? 'Update' : 'Simpan';
  document.getElementById('bizGoodsNameInput').value       = item ? item.name : '';
  document.getElementById('bizGoodsModalHargaInput').value = (item && item.hargaModal) ? formatRupiahInput(String(item.hargaModal)) : '';
  document.getElementById('bizGoodsJualHargaInput').value  = (item && item.hargaJual)  ? formatRupiahInput(String(item.hargaJual))  : '';
  document.getElementById('bizGoodsStokInput').value       = item ? String(item.stok ?? '') : '';
  document.getElementById('bizGoodsSatuanInput').value     = item ? (item.satuan || '') : '';
  document.getElementById('bizGoodsNewCatInput').value = '';
  fillBizGoodsCatSelect(item ? item.categoryId : (bizCategories[0] ? bizCategories[0].id : null));
  applyBizGoodsPhotoPreview(pendingBizGoodsIcon);
  updateBizGoodsProfitHint();
  document.getElementById('bizGoodsOverlay').classList.add('show');
}
document.getElementById('openBizGoodsModalBtn').addEventListener('click', () => openBizGoodsModal(null));
document.getElementById('bizGoodsCancelBtn').addEventListener('click', () => document.getElementById('bizGoodsOverlay').classList.remove('show'));
document.getElementById('bizGoodsOverlay').addEventListener('click', e => { if (e.target.id === 'bizGoodsOverlay') document.getElementById('bizGoodsOverlay').classList.remove('show'); });
document.getElementById('bizGoodsPhotoPicker').addEventListener('click', () => { pendingBizGoodsIconTargetId = null; document.getElementById('bizGoodsPhotoFileInput').click(); });

document.getElementById('bizGoodsModalHargaInput').addEventListener('input', () => {
  const el = document.getElementById('bizGoodsModalHargaInput');
  el.value = formatRupiahInput(el.value); el.setSelectionRange(el.value.length, el.value.length);
  updateBizGoodsProfitHint();
});
document.getElementById('bizGoodsJualHargaInput').addEventListener('input', () => {
  const el = document.getElementById('bizGoodsJualHargaInput');
  el.value = formatRupiahInput(el.value); el.setSelectionRange(el.value.length, el.value.length);
  updateBizGoodsProfitHint();
});
document.getElementById('bizGoodsStokInput').addEventListener('input', () => {
  const el = document.getElementById('bizGoodsStokInput');
  el.value = el.value.replace(/\D/g, '');
});

/* Foto barang: dari dalam modal (picker) maupun langsung dari kartu */
document.getElementById('bizGoodsPhotoFileInput').addEventListener('change', function(e) {
  const file = e.target.files[0]; e.target.value = '';
  if (!file) return;
  const reader = new FileReader();
  reader.onload = ev => {
    const img = new Image();
    img.onload = () => {
      const S = 160, canvas = document.createElement('canvas');
      canvas.width = S; canvas.height = S;
      const ctx = canvas.getContext('2d');
      const scale = Math.max(S/img.width, S/img.height);
      const w = img.width*scale, h = img.height*scale;
      ctx.drawImage(img, (S-w)/2, (S-h)/2, w, h);
      const url = canvas.toDataURL('image/jpeg', 0.85);
      if (pendingBizGoodsIconTargetId) {
        const it = bizGoods.find(x => x.id === pendingBizGoodsIconTargetId);
        if (it) { it.icon = url; saveBizGoods(); renderBizGoodsList(); showToast('Foto barang diperbarui ✓'); }
        pendingBizGoodsIconTargetId = null;
      } else {
        pendingBizGoodsIcon = url;
        applyBizGoodsPhotoPreview(url);
      }
    };
    img.onerror = () => showToast('Gagal membaca gambar');
    img.src = ev.target.result;
  };
  reader.onerror = () => showToast('Gagal membaca file');
  reader.readAsDataURL(file);
});

document.getElementById('bizGoodsSaveBtn').addEventListener('click', async () => {
  if (document.getElementById('bizGoodsCatSelect').value === '__add__') { showToast('Selesaikan menambah kategori dulu'); return; }
  const name        = document.getElementById('bizGoodsNameInput').value.trim();
  const catVal      = document.getElementById('bizGoodsCatSelect').value;
  const categoryId  = catVal || null;
  const hargaModal  = parseInt(document.getElementById('bizGoodsModalHargaInput').value.replace(/\D/g,''), 10) || 0;
  const hargaJual   = parseInt(document.getElementById('bizGoodsJualHargaInput').value.replace(/\D/g,''), 10) || 0;
  const stok        = parseInt(document.getElementById('bizGoodsStokInput').value.replace(/\D/g,''), 10) || 0;
  const satuan      = document.getElementById('bizGoodsSatuanInput').value.trim();
  if (!name) { showToast('Tulis nama barang dulu'); return; }
  const icon = pendingBizGoodsIcon || '📦';
  if (editingBizGoodsId) {
    const it = bizGoods.find(x => x.id === editingBizGoodsId);
    if (it) { it.name=name; it.categoryId=categoryId; it.hargaModal=hargaModal; it.hargaJual=hargaJual; it.stok=stok; it.satuan=satuan; it.icon=icon; }
    await saveBizGoods();
    document.getElementById('bizGoodsOverlay').classList.remove('show');
    renderBizGoodsList();
    showToast('Barang diperbarui ✓');
  } else {
    bizGoods.push({ id: uid(), name, categoryId, hargaModal, hargaJual, stok, satuan, icon });
    await saveBizGoods();
    document.getElementById('bizGoodsOverlay').classList.remove('show');
    renderBizGoodsList();
    showToast('Barang ditambahkan ✓');
  }
});

/* ---- Transaksi Bisnis: daftar, dikelompokkan per periode — SAMA seperti fitur Keuangan ---- */
function buildBizTxItemHtml(t) {
  const meta = BIZ_TYPE_META[t.type] || { label: t.type, cls: 'keluar', sign: '-', emoji: '📦' };
  return `
    <div class="tx-item" data-biztxid="${t.id}">
      <div class="tx-icon ${meta.cls}"><span>${meta.emoji}</span></div>
      <div class="tx-mid">
        <div class="cat">${meta.label}</div>
        <div class="note">${t.note || '—'}</div>
      </div>
      <div class="tx-right">
        <div class="amt ${meta.cls}">${meta.sign} ${fmtRupiah(t.amount)}</div>
        <div class="date">${fmtDateShort(t.date)}</div>
      </div>
      <button class="tx-del" data-delbiztx="${t.id}">✕</button>
    </div>`;
}
function getFilteredBizTxByType() {
  let list = [...bizTx];
  if (bizTxFilterType === 'masuk')  list = list.filter(t => BIZ_TYPE_META[t.type].cls === 'masuk');
  if (bizTxFilterType === 'keluar') list = list.filter(t => BIZ_TYPE_META[t.type].cls === 'keluar');
  return list;
}
function getBizTxPeriodGroups(list) {
  return groupByPeriod(list, bizTxGranularity).map(g => {
    let masuk = 0, keluar = 0;
    g.items.forEach(t => { if (BIZ_TYPE_META[t.type].cls === 'masuk') masuk += t.amount; else keluar += t.amount; });
    return { ...g, masuk, keluar };
  });
}
function renderBizTxList() {
  const wrap   = document.getElementById('bizTxList');
  const hint   = document.getElementById('bizTxHint');
  const seeBar = document.getElementById('bizTxSeeAllBar');
  const seeBtn = document.getElementById('bizTxSeeAll');
  if (!wrap) return;
  const list   = getFilteredBizTxByType();
  const groups = getBizTxPeriodGroups(list);

  if (hint) {
    const typeLabel = bizTxFilterType === 'semua' ? 'Semua Transaksi' : (bizTxFilterType === 'masuk' ? 'Uang Masuk' : 'Uang Keluar');
    const totalAll  = list.reduce((s,t) => s + t.amount, 0);
    hint.textContent = list.length ? `${typeLabel} — Total: ${fmtRupiah(totalAll)} (${list.length} transaksi)` : '';
  }

  if (!groups.length) { wrap.innerHTML = `<div class="empty"><div class="e-icon">💼</div>Belum ada transaksi bisnis.</div>`; if (seeBar) seeBar.style.display='none'; return; }

  const shown = bizTxShowAll ? groups.slice(0, BIZ_TX_LIMIT) : groups.slice(0, BIZ_TX_LIMIT_COMPACT);
  wrap.innerHTML = shown.map(g => {
    const expanded = expandedBizTxPeriods.has(g.label);
    const saldo    = g.masuk - g.keluar;
    const items    = expanded ? [...g.items].sort((a,b)=>new Date(b.date)-new Date(a.date)).map(buildBizTxItemHtml).join('') : '';
    return `
      <div class="period-card">
        <div class="period-header" data-biztx-period-key="${g.label}">
          <div class="period-title">${g.label}</div>
          <div class="period-chevron">${expanded?'▾':'▸'}</div>
        </div>
        <div class="period-stats">
          <div class="pstat in">⬆ ${fmtRupiah(g.masuk)}</div>
          <div class="pstat out">⬇ ${fmtRupiah(g.keluar)}</div>
          <div class="pstat balance">Saldo ${fmtRupiah(saldo)}</div>
        </div>
        ${expanded ? `<div class="period-body">${items}</div>` : ''}
      </div>`;
  }).join('');

  if (seeBar && seeBtn) {
    if (groups.length > BIZ_TX_LIMIT_COMPACT) {
      seeBar.style.display = 'block';
      seeBtn.textContent   = bizTxShowAll ? 'Sembunyikan' : `Lihat Semua Transaksi Bisnis (${groups.length})`;
    } else {
      seeBar.style.display = 'none';
    }
  }
}
document.getElementById('bizTxGranularitySegment').addEventListener('click', e => {
  const btn = e.target.closest('button'); if (!btn) return;
  bizTxGranularity = btn.dataset.period;
  document.querySelectorAll('#bizTxGranularitySegment button').forEach(b => b.classList.toggle('active', b===btn));
  expandedBizTxPeriods = new Set();
  renderBizTxList();
});
document.getElementById('bizTxFilterSelect').addEventListener('change', e => {
  bizTxFilterType = e.target.value; bizTxShowAll = false;
  renderBizTxList();
});
document.getElementById('bizTxSeeAll').addEventListener('click', () => { bizTxShowAll = !bizTxShowAll; renderBizTxList(); });
document.getElementById('bizTxList').addEventListener('click', e => {
  const delBtn = e.target.closest('[data-delbiztx]');
  if (delBtn) {
    const id = delBtn.dataset.delbiztx;
    showConfirm('Hapus Transaksi Bisnis?', 'Data akan dihapus permanen (termasuk pengaruhnya di Saldo Utama bila ada).', async () => {
      bizTx = bizTx.filter(t => t.id !== id);
      await saveBizTx(); await removeBizCashLink(id);
      renderHero(); renderCatBreakdown(); renderTxList(); renderPeriodList();
      renderBizFinance(); renderBizTxList();
      showToast('Transaksi bisnis dihapus');
    });
    return;
  }
  const periodHeader = e.target.closest('[data-biztx-period-key]');
  if (periodHeader) {
    const key = periodHeader.dataset.biztxPeriodKey;
    if (expandedBizTxPeriods.has(key)) expandedBizTxPeriods.delete(key); else expandedBizTxPeriods.add(key);
    renderBizTxList();
    return;
  }
  const item = e.target.closest('.tx-item[data-biztxid]');
  if (item) { const t = bizTx.find(x => x.id === item.dataset.biztxid); if (t) openBizTxModal(t); }
});

/* ---- Transaksi Bisnis: modal ---- */
function openBizTxModal(tx) {
  editingBizTxId = tx ? tx.id : null;
  document.getElementById('bizTxModalTitle').textContent = tx ? 'Edit Transaksi Bisnis' : 'Transaksi Bisnis';
  document.getElementById('bizTxSaveBtn').textContent     = tx ? 'Update' : 'Simpan';
  document.getElementById('bizTxTypeSelect').value   = tx ? tx.type : 'modal';
  document.getElementById('bizTxAmountInput').value  = tx ? formatRupiahInput(String(tx.amount)) : '';
  document.getElementById('bizTxNoteInput').value    = tx ? (tx.note || '') : '';
  const dateStr = tx ? tx.date : new Date().toISOString().slice(0,10);
  selectedBizTxDateISO = dateStr;
  const [y,m] = dateStr.split('-').map(Number); bizTxCalViewYear = y; bizTxCalViewMonth = m-1;
  document.getElementById('bizTxDateFieldText').textContent = fmtDateLong(dateStr);
  document.getElementById('bizTxCalendarPanel').style.display = 'none';
  renderBizTxCalendar();
  document.getElementById('bizTxOverlay').classList.add('show');
}
function closeBizTxModal() { document.getElementById('bizTxOverlay').classList.remove('show'); editingBizTxId = null; }
document.getElementById('openBizTxModalBtn').addEventListener('click', () => openBizTxModal(null));
document.getElementById('bizTxCancelBtn').addEventListener('click', closeBizTxModal);
document.getElementById('bizTxOverlay').addEventListener('click', e => { if (e.target.id === 'bizTxOverlay') closeBizTxModal(); });

document.getElementById('bizTxAmountInput').addEventListener('input', () => {
  const el = document.getElementById('bizTxAmountInput');
  el.value = formatRupiahInput(el.value); el.setSelectionRange(el.value.length, el.value.length);
});

document.getElementById('bizTxSaveBtn').addEventListener('click', async () => {
  const type   = document.getElementById('bizTxTypeSelect').value;
  const amount = parseInt(document.getElementById('bizTxAmountInput').value.replace(/\D/g,''), 10);
  const note   = document.getElementById('bizTxNoteInput').value.trim();
  if (!amount || amount <= 0) { showToast('Masukkan jumlah yang valid'); return; }
  if (!selectedBizTxDateISO) { showToast('Pilih tanggal'); return; }
  if (editingBizTxId) {
    const t = bizTx.find(x => x.id === editingBizTxId);
    if (t) { t.type=type; t.amount=amount; t.date=selectedBizTxDateISO; t.note=note; }
    await saveBizTx(); await syncBizCashLink(t);
    closeBizTxModal();
    renderHero(); renderCatBreakdown(); renderTxList(); renderPeriodList();
    renderBizFinance(); renderBizTxList();
    showToast('Transaksi bisnis diperbarui');
  } else {
    const t = { id: uid(), type, amount, date: selectedBizTxDateISO, note };
    bizTx.push(t);
    await saveBizTx(); await syncBizCashLink(t);
    closeBizTxModal();
    renderHero(); renderCatBreakdown(); renderTxList(); renderPeriodList();
    renderBizFinance(); renderBizTxList();
    showToast('Transaksi bisnis tersimpan ✓');
  }
});

/* ---- Transaksi Bisnis: calendar ---- */
document.getElementById('bizTxDateFieldBtn').addEventListener('click', () => { const p=document.getElementById('bizTxCalendarPanel'); p.style.display = p.style.display==='none' ? 'block' : 'none'; });
document.getElementById('bizTxCalPrev').addEventListener('click', () => { bizTxCalViewMonth--; if (bizTxCalViewMonth<0){bizTxCalViewMonth=11;bizTxCalViewYear--;} renderBizTxCalendar(); });
document.getElementById('bizTxCalNext').addEventListener('click', () => { bizTxCalViewMonth++; if (bizTxCalViewMonth>11){bizTxCalViewMonth=0;bizTxCalViewYear++;} renderBizTxCalendar(); });
function renderBizTxCalendar() {
  document.getElementById('bizTxCalMonthYear').textContent = `${MONTHS_ID[bizTxCalViewMonth]} ${bizTxCalViewYear}`;
  const grid = document.getElementById('bizTxCalendarGrid');
  const firstDay = new Date(bizTxCalViewYear, bizTxCalViewMonth, 1).getDay();
  const daysInMonth = new Date(bizTxCalViewYear, bizTxCalViewMonth+1, 0).getDate();
  const todayISO = new Date().toISOString().slice(0,10);
  let cells = '';
  for (let i=0;i<firstDay;i++) cells += `<button class="cal-day disabled-empty" tabindex="-1"></button>`;
  for (let d=1; d<=daysInMonth; d++) {
    const iso = toISO(bizTxCalViewYear, bizTxCalViewMonth, d), cls = ['cal-day'];
    if (iso===todayISO) cls.push('today'); if (iso===selectedBizTxDateISO) cls.push('selected');
    cells += `<button type="button" class="${cls.join(' ')}" data-iso="${iso}">${d}</button>`;
  }
  grid.innerHTML = cells;
}
document.getElementById('bizTxCalendarGrid').addEventListener('click', e => {
  const btn = e.target.closest('[data-iso]'); if (!btn) return;
  selectedBizTxDateISO = btn.dataset.iso;
  document.getElementById('bizTxDateFieldText').textContent = fmtDateLong(selectedBizTxDateISO);
  document.getElementById('bizTxCalendarPanel').style.display = 'none';
  renderBizTxCalendar();
});

/* ============================================================
   MENU TITIK 3 (navigasi cepat)
   ============================================================ */
const menuDotsBtn  = document.getElementById('menuDotsBtn');
const menuDropdown = document.getElementById('menuDropdown');
menuDotsBtn.addEventListener('click', e => { e.stopPropagation(); menuDropdown.classList.toggle('show'); });
document.addEventListener('click', e => { if (!menuDropdown.contains(e.target) && e.target !== menuDotsBtn) menuDropdown.classList.remove('show'); });
menuDropdown.addEventListener('click', e => {
  const btn = e.target.closest('button[data-nav]'); if (!btn) return;
  menuDropdown.classList.remove('show');
  const target = btn.dataset.nav;
  if (target === 'menu-catat') { openModal(null); return; }
  const el = document.getElementById(target);
  if (el) el.scrollIntoView({ behavior:'smooth', block:'start' });
});

/* ---- Chart ---- */
function fmtShort(n) {
  n = Math.abs(n);
  if (n>=1e9) return (n/1e9).toFixed(1).replace(/\.0$/,'')+'M';
  if (n>=1e6) return (n/1e6).toFixed(1).replace(/\.0$/,'')+'jt';
  if (n>=1e3) return Math.round(n/1e3)+'rb';
  return String(Math.round(n));
}
function niceMax(v) {
  if (v<=0) return 100000;
  const exp=Math.floor(Math.log10(v)), base=Math.pow(10,exp), n=v/base;
  return (n<=1?1:n<=2?2:n<=5?5:10)*base;
}
function initChartYear() {
  chartYear = transactions.length ? Math.max(...transactions.map(t=>new Date(t.date+'T00:00:00').getFullYear())) : new Date().getFullYear();
}
function renderChart() {
  document.getElementById('chartYearLabel').textContent = chartYear;
  const totals = new Array(12).fill(0);
  transactions.forEach(t => {
    if (t.type!==chartType) return;
    const d=new Date(t.date+'T00:00:00');
    if (d.getFullYear()===chartYear) totals[d.getMonth()]+=t.amount;
  });
  const max   = niceMax(Math.max(...totals,1));
  const color = chartType==='masuk' ? {a:'#0CA882',b:'#72DFC8'} : {a:'#E8404A',b:'#FFB0B5'};
  const W=460,H=180,mL=42,mR=8,mT=12,mB=26, cW=W-mL-mR, cH=H-mT-mB;
  const slot=cW/12, barW=slot*0.48;
  let gridLines='', bars='';
  [0,1,2,3].forEach(i => {
    const frac=i/3, y=mT+cH*(1-frac);
    gridLines+=`<line x1="${mL}" y1="${y.toFixed(1)}" x2="${mL+cW}" y2="${y.toFixed(1)}" stroke="#DDE8F8" stroke-width="1" stroke-dasharray="4 3"/>`;
    gridLines+=`<text x="${mL-6}" y="${(y+3.5).toFixed(1)}" text-anchor="end" font-size="9" fill="#6B82A6" font-family="Inter,sans-serif">${fmtShort(max*frac)}</text>`;
  });
  totals.forEach((val,i) => {
    const x=mL+i*slot+(slot-barW)/2, h=val>0?Math.max(3,(val/max)*cH):0, y=mT+(cH-h);
    bars+=`<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="5" fill="url(#cg)"><title>${MONTHS_ID[i]} ${chartYear}: ${fmtRupiah(val)}</title></rect>`;
    bars+=`<text x="${(x+barW/2).toFixed(1)}" y="${(mT+cH+16).toFixed(1)}" text-anchor="middle" font-size="9.5" font-weight="600" fill="#6B82A6" font-family="Inter,sans-serif">${MONTHS_SHORT_ID[i]}</text>`;
  });
  document.getElementById('chartWrap').innerHTML=`<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;"><defs><linearGradient id="cg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${color.a}"/><stop offset="100%" stop-color="${color.b}"/></linearGradient></defs>${gridLines}${bars}</svg>`;
}
document.getElementById('chartSegment').addEventListener('click', e => {
  const btn=e.target.closest('button'); if(!btn)return;
  chartType=btn.dataset.type;
  document.querySelectorAll('#chartSegment button').forEach(b=>b.classList.toggle('active',b===btn));
  renderChart();
});
document.getElementById('chartYearPrev').addEventListener('click', ()=>{chartYear--;renderChart();});
document.getElementById('chartYearNext').addEventListener('click', ()=>{chartYear++;renderChart();});

/* ---- Modal ---- */
const overlay   = document.getElementById('overlay');
const catSelect = document.getElementById('catSelect');
const amtInput  = document.getElementById('amountInput');
const noteInput = document.getElementById('noteInput');
const noteLabel = document.getElementById('noteLabel');
const newCatSec = document.getElementById('newCatSection');

function fillCatSelect(selectedId) {
  const opts=categories.map(c=>`<option value="${c.id}">${c.icon&&c.icon.startsWith('data:image')?'🖼️':c.icon} ${c.name}</option>`).join('');
  catSelect.innerHTML=opts+`<option value="__add__">➕ Tambah Kategori</option>`;
  if(selectedId) catSelect.value=selectedId;
  /* Jika belum ada kategori sama sekali, select otomatis jatuh ke "__add__" —
     tampilkan form tambah kategori supaya user langsung bisa mengetik nama. */
  newCatSec.style.display = catSelect.value==='__add__' ? 'block' : 'none';
}
catSelect.addEventListener('change', ()=>{ newCatSec.style.display=catSelect.value==='__add__'?'block':'none'; if(catSelect.value==='__add__') document.getElementById('newCatInput').focus(); });
document.getElementById('cancelCatBtn').addEventListener('click', ()=>{ newCatSec.style.display='none'; document.getElementById('newCatInput').value=''; if(categories.length) catSelect.value=categories[0].id; });
document.getElementById('addCatBtn').addEventListener('click', async ()=>{
  const input=document.getElementById('newCatInput'), name=input.value.trim();
  if(!name){showToast('Tulis nama kategori dulu');return;}
  const existing = categories.find(c=>c.name.toLowerCase()===name.toLowerCase());
  if (existing) {
    fillCatSelect(existing.id); input.value='';
    showToast(`Kategori "${existing.name}" sudah ada — dipilih`);
    return;
  }
  const newCat={id:uid(),name,icon:'🏷️'};
  categories.push(newCat);
  await saveCategories(); fillCatSelect(newCat.id); input.value='';
  renderCatBreakdown(); renderFilterCategoryOptions();
  showToast(`Kategori "${name}" ditambahkan — tersedia untuk Masuk & Keluar`);
});
function updateNoteLabel(){
  noteLabel.textContent = currentType==='keluar' ? 'Catatan (opsional)' : 'Catatan (opsional)';
  noteInput.placeholder = currentType==='keluar' ? '' : '';
}
function setType(type){ currentType=type; document.querySelectorAll('#typeToggle button').forEach(b=>b.classList.toggle('active',b.dataset.type===type)); updateNoteLabel(); }
function openModal(tx){
  editingId=tx?tx.id:null;
  document.getElementById('modalTitle').textContent=tx?'Edit Transaksi':'Catat Transaksi Baru';
  document.getElementById('saveBtn').textContent=tx?'Update':'Simpan';
  setType(tx?tx.type:'masuk'); fillCatSelect(tx?tx.category:null);
  amtInput.value=tx?formatRupiahInput(String(tx.amount)):''; noteInput.value=tx?(tx.note||''):'';
  document.getElementById('newCatInput').value='';
  const dateStr=tx?tx.date:new Date().toISOString().slice(0,10);
  selectedDateISO=dateStr;
  const[y,m]=dateStr.split('-').map(Number); calViewYear=y; calViewMonth=m-1;
  document.getElementById('dateFieldText').textContent=fmtDateLong(dateStr);
  document.getElementById('calendarPanel').style.display='none'; renderCalendar();
  overlay.classList.add('show');
}
function closeModal(){ overlay.classList.remove('show'); editingId=null; }
document.getElementById('openModalBtn').addEventListener('click', ()=>openModal(null));
document.getElementById('cancelBtn').addEventListener('click', closeModal);
overlay.addEventListener('click', e=>{ if(e.target===overlay) closeModal(); });
document.getElementById('typeToggle').addEventListener('click', e=>{ const btn=e.target.closest('button'); if(!btn)return; const prevCat = catSelect.value!=='__add__' ? catSelect.value : null; setType(btn.dataset.type); fillCatSelect(prevCat); });

function formatRupiahInput(raw){ const digits=raw.replace(/\D/g,''); if(!digits)return''; return'Rp '+parseInt(digits,10).toLocaleString('id-ID'); }
amtInput.addEventListener('input', ()=>{ amtInput.value=formatRupiahInput(amtInput.value); amtInput.setSelectionRange(amtInput.value.length,amtInput.value.length); });

document.getElementById('saveBtn').addEventListener('click', async ()=>{
  if(catSelect.value==='__add__'){showToast('Selesaikan menambah kategori dulu');return;}
  const amount=parseInt(amtInput.value.replace(/\D/g,''),10), note=noteInput.value.trim(), category=catSelect.value;
  if(!amount||amount<=0){showToast('Masukkan jumlah yang valid');return;}
  if(!selectedDateISO){showToast('Pilih tanggal');return;}
  if(!category){showToast('Pilih kategori dulu');return;}
  if(editingId){
    const tx=transactions.find(t=>t.id===editingId);
    if(tx){tx.type=currentType;tx.category=category;tx.amount=amount;tx.date=selectedDateISO;tx.note=note;}
    await saveTransactions(); closeModal(); render(); showToast('Transaksi diperbarui');
  } else {
    transactions.push({id:uid(),type:currentType,category,amount,date:selectedDateISO,note});
    await saveTransactions(); closeModal(); render(); showToast('Transaksi tersimpan ✓');
  }
});

/* ---- Calendar ---- */
document.getElementById('dateFieldBtn').addEventListener('click', ()=>{ const p=document.getElementById('calendarPanel'); p.style.display=p.style.display==='none'?'block':'none'; });
document.getElementById('calPrev').addEventListener('click', ()=>{ calViewMonth--; if(calViewMonth<0){calViewMonth=11;calViewYear--;} renderCalendar(); });
document.getElementById('calNext').addEventListener('click', ()=>{ calViewMonth++; if(calViewMonth>11){calViewMonth=0;calViewYear++;} renderCalendar(); });
function renderCalendar(){
  document.getElementById('calMonthYear').textContent=`${MONTHS_ID[calViewMonth]} ${calViewYear}`;
  const grid=document.getElementById('calendarGrid');
  const firstDay=new Date(calViewYear,calViewMonth,1).getDay(), daysInMonth=new Date(calViewYear,calViewMonth+1,0).getDate(), todayISO=new Date().toISOString().slice(0,10);
  let cells='';
  for(let i=0;i<firstDay;i++) cells+=`<button class="cal-day disabled-empty" tabindex="-1"></button>`;
  for(let d=1;d<=daysInMonth;d++){
    const iso=toISO(calViewYear,calViewMonth,d), cls=['cal-day'];
    if(iso===todayISO) cls.push('today'); if(iso===selectedDateISO) cls.push('selected');
    cells+=`<button type="button" class="${cls.join(' ')}" data-iso="${iso}">${d}</button>`;
  }
  grid.innerHTML=cells;
}
document.getElementById('calendarGrid').addEventListener('click', e=>{ const btn=e.target.closest('[data-iso]'); if(!btn)return; selectedDateISO=btn.dataset.iso; document.getElementById('dateFieldText').textContent=fmtDateLong(selectedDateISO); document.getElementById('calendarPanel').style.display='none'; renderCalendar(); });

/* ---- Scroll buttons binding ---- */
bindScroll('catScrollUp',    'catScrollDown',    'catBreakdown',    SCROLL_STEP);
bindScroll('txScrollUp',     'txScrollDown',     'txList',          SCROLL_STEP);
bindScroll('periodScrollUp', 'periodScrollDown', 'periodList',      SCROLL_STEP);
bindScroll('investScrollUp', 'investScrollDown', 'investPeriodList',SCROLL_STEP);
bindScroll('goalScrollUp',   'goalScrollDown',   'goalList',        SCROLL_STEP);
bindScroll('bizItemScrollUp','bizItemScrollDown','bizItemList',     SCROLL_STEP);
bindScroll('bizGoodsScrollUp','bizGoodsScrollDown','bizGoodsList',  SCROLL_STEP);
bindScroll('bizGoodsSaleScrollUp','bizGoodsSaleScrollDown','bizGoodsSaleList', SCROLL_STEP);
bindScroll('bizTxScrollUp',  'bizTxScrollDown',  'bizTxList',       SCROLL_STEP);

/* ---- Tab Pengelolaan Bisnis (Bahan / Barang / Transaksi) ---- */
document.getElementById('bizTabs').addEventListener('click', e => {
  const btn = e.target.closest('.biz-tab'); if (!btn) return;
  const target = btn.dataset.biztab;
  document.querySelectorAll('#bizTabs .biz-tab').forEach(b => b.classList.toggle('active', b === btn));
  document.querySelectorAll('#bizCard .biz-panel').forEach(p => { p.hidden = p.dataset.biztabPanel !== target; });
});

/* ============================================================
   EXPORT EXCEL — setiap fitur bisa diunduh sebagai file .xlsx
   Memakai SheetJS (window.XLSX, dimuat lewat CDN di index.html).
   ============================================================ */
function todayStamp() { return new Date().toISOString().slice(0,10); }
function downloadWorkbook(wb, filename) {
  if (!window.XLSX) { showToast('Modul Excel belum siap, coba lagi sebentar'); return; }
  XLSX.writeFile(wb, filename);
}
function sheetFromRows(rows) { return XLSX.utils.json_to_sheet(rows); }

document.getElementById('exportKeuanganBtn')?.addEventListener('click', () => {
  if (!transactions.length) { showToast('Belum ada transaksi untuk diekspor'); return; }
  const rows = [...transactions].sort((a,b)=>new Date(b.date)-new Date(a.date)).map(t => ({
    Tanggal: t.date,
    Jenis: t.type === 'masuk' ? 'Masuk' : 'Keluar',
    Kategori: (categories.find(c=>c.id===t.category)||{}).name || 'Lainnya',
    Jumlah: t.amount,
    Catatan: t.note || ''
  }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, sheetFromRows(rows), 'Keuangan');
  downloadWorkbook(wb, `Keuangan_${todayStamp()}.xlsx`);
  showToast('Excel Keuangan diunduh ✓');
});

document.getElementById('exportPortofolioBtn')?.addEventListener('click', () => {
  if (!investTx.length) { showToast('Belum ada data investasi untuk diekspor'); return; }
  const rows = [...investTx].sort((a,b)=>new Date(b.date)-new Date(a.date)).map(t => ({
    Tanggal: t.date,
    Aset: (categories.find(c=>c.id===t.assetId)||{}).name || 'Aset',
    Jenis: (INVEST_TYPE_META[t.type]||{}).label || t.type,
    Jumlah: t.amount,
    'Harga Rata-rata': t.avgPrice || '',
    Catatan: t.note || ''
  }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, sheetFromRows(rows), 'Portofolio');
  downloadWorkbook(wb, `Portofolio_${todayStamp()}.xlsx`);
  showToast('Excel Portofolio diunduh ✓');
});

document.getElementById('exportGoalsBtn')?.addEventListener('click', () => {
  if (!goals.length && !goalTx.length) { showToast('Belum ada data tujuan keuangan untuk diekspor'); return; }
  const wb = XLSX.utils.book_new();
  const goalRows = goals.map(g => ({ Nama: g.name, Target: g.target, Terkumpul: goalTx.filter(t=>t.goalId===g.id).reduce((s,t)=> s + (t.type==='tambah'?t.amount:-t.amount), 0) }));
  const txRows = [...goalTx].sort((a,b)=>new Date(b.date)-new Date(a.date)).map(t => ({
    Tanggal: t.date,
    Tujuan: (goals.find(g=>g.id===t.goalId)||{}).name || 'Tujuan',
    Jenis: t.type === 'tambah' ? 'Tambah Dana' : 'Ambil Dana',
    Jumlah: t.amount,
    Catatan: t.note || ''
  }));
  XLSX.utils.book_append_sheet(wb, sheetFromRows(goalRows), 'Tujuan');
  XLSX.utils.book_append_sheet(wb, sheetFromRows(txRows), 'Riwayat Dana');
  downloadWorkbook(wb, `TujuanKeuangan_${todayStamp()}.xlsx`);
  showToast('Excel Tujuan Keuangan diunduh ✓');
});

document.getElementById('bizExportBtn')?.addEventListener('click', () => {
  const bizName = (businesses.find(b => b.id === currentBizId) || {}).name || 'Bisnis';
  if (!bizItems.length && !bizGoods.length && !bizTx.length) { showToast('Belum ada data bisnis untuk diekspor'); return; }
  const wb = XLSX.utils.book_new();
  const bahanRows = bizItems.map(i => ({
    Nama: i.name, Kategori: (bizCategories.find(c=>c.id===i.categoryId)||{}).name || '',
    Harga: i.harga || 0, Stok: i.stok || 0, Satuan: i.satuan || '', 'Total Nilai': (i.harga||0)*(i.stok||0)
  }));
  const barangRows = bizGoods.map(i => ({
    Nama: i.name, Kategori: (bizCategories.find(c=>c.id===i.categoryId)||{}).name || '',
    'Harga Modal': i.hargaModal || 0, 'Harga Jual': i.hargaJual || 0, Stok: i.stok || 0, Satuan: i.satuan || '',
    Terjual: bizGoodsSoldQty(i.id), 'Untung Bersih': bizGoodsBersihTotal(i.id)
  }));
  const penjualanRows = [...bizGoodsSales].sort((a,b)=>new Date(b.date)-new Date(a.date)).map(s => ({
    Tanggal: s.date, Barang: (bizGoods.find(g=>g.id===s.goodsId)||{}).name || 'Barang', Qty: s.qty,
    Kotor: s.kotor, Bersih: s.bersih, Catatan: s.note || ''
  }));
  const txRows = [...bizTx].sort((a,b)=>new Date(b.date)-new Date(a.date)).map(t => ({
    Tanggal: t.date, Jenis: (BIZ_TYPE_META[t.type]||{}).label || t.type, Jumlah: t.amount, Catatan: t.note || ''
  }));
  const { modal, saldo, bersih } = computeBizFinance();
  const ringkasan = [{ Bisnis: bizName, 'Modal Awal': modal, 'Saldo Bisnis': saldo, 'Untung Bersih': bersih }];
  XLSX.utils.book_append_sheet(wb, sheetFromRows(ringkasan),  'Ringkasan');
  XLSX.utils.book_append_sheet(wb, sheetFromRows(bahanRows),  'Bahan');
  XLSX.utils.book_append_sheet(wb, sheetFromRows(barangRows), 'Barang');
  XLSX.utils.book_append_sheet(wb, sheetFromRows(penjualanRows), 'Penjualan Barang');
  XLSX.utils.book_append_sheet(wb, sheetFromRows(txRows),     'Transaksi Bisnis');
  downloadWorkbook(wb, `Bisnis_${bizName.replace(/[^a-z0-9]+/gi,'_')}_${todayStamp()}.xlsx`);
  showToast(`Excel "${bizName}" diunduh ✓`);
});

/* ---- Init ---- */
loadData();