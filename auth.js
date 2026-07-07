/* ============================================================
   TABUNGAN — auth.js
   Sistem autentikasi & storage, kini TERHUBUNG ke MySQL lewat
   backend PHP di folder api/ (bukan window.storage/localStorage
   lagi). Login/register/reset password divalidasi oleh server
   (PHP session + password_hash), dan seluruh data aplikasi
   (kategori, transaksi, portofolio, tujuan, bisnis, dll) dibaca
   & disimpan lewat tabel `kv_store` di database tabungan_db.

   app.js TIDAK PERLU diubah sama sekali — ia tetap memanggil
   window.storage.get/set/delete/list seperti biasa; di sinilah
   fungsi-fungsi itu sekarang benar-benar bicara ke MySQL.
   ============================================================ */
'use strict';

const API_BASE = 'api';

/* ---- Helper: POST JSON ke endpoint PHP ---- */
async function apiPost(path, body) {
  let res;
  try {
    res = await fetch(`${API_BASE}/${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify(body || {})
    });
  } catch (_) {
    return { ok: false, error: 'Tidak bisa terhubung ke server. Pastikan Laragon (Apache & MySQL) sedang berjalan.' };
  }

  if (res.status === 401) {
    /* Sesi server sudah habis/tidak valid -> paksa login ulang */
    clearSessionLocal();
    if (!location.pathname.endsWith('login.html')) {
      window.location.href = 'login.html';
    }
    return { ok: false, error: 'Sesi berakhir, silakan login kembali.' };
  }

  try {
    return await res.json();
  } catch (_) {
    return { ok: false, error: 'Respons server tidak valid.' };
  }
}

/* ---- window.storage sekarang backed oleh MySQL (tabel kv_store) ----
   Kontrak return-nya sengaja disamakan persis dengan window.storage
   platform sebelumnya, supaya app.js tidak perlu perubahan apa pun:
   get()    -> {key, value} | null
   set()    -> {key, value} | null
   delete() -> {key, deleted} | null
   list()   -> {keys} | null                                            */
window.storage = {
  get: async (key) => {
    const r = await apiPost('storage.php', { action: 'get', key });
    return r.ok ? r.result : null;
  },
  set: async (key, value) => {
    const r = await apiPost('storage.php', { action: 'set', key, value });
    return r.ok ? r.result : null;
  },
  delete: async (key) => {
    const r = await apiPost('storage.php', { action: 'delete', key });
    return r.ok ? r.result : null;
  },
  list: async (prefix) => {
    const r = await apiPost('storage.php', { action: 'list', prefix });
    return r.ok ? r.result : null;
  }
};

/* ---- Cache sesi lokal (hanya untuk requireAuth() yang sinkron) ----
   Validasi sesungguhnya tetap terjadi di server lewat PHP session
   cookie setiap kali storage.php / endpoint lain dipanggil. */
const SESSION_KEY = 'auth_session';

function saveSessionLocal(user) {
  const session = {
    id: user.id,
    username: user.username,
    email: user.email,
    formLogo: user.form_logo ?? null,
    displayName: user.display_name ?? null
  };
  try { localStorage.setItem(SESSION_KEY, JSON.stringify(session)); } catch (_) {}
  return session;
}

function getSession() {
  try {
    const s = localStorage.getItem(SESSION_KEY);
    return s ? JSON.parse(s) : null;
  } catch (_) { return null; }
}

function clearSessionLocal() {
  try { localStorage.removeItem(SESSION_KEY); } catch (_) {}
}

/* ---- Public API (dipakai oleh app.js & login.html, TIDAK BERUBAH) ---- */
window.AuthSystem = {
  requireAuth() {
    const session = getSession();
    if (!session) {
      window.location.href = 'login.html';
      return null;
    }
    return session;
  },

  getSession,

  clearSession() {
    clearSessionLocal();
    apiPost('logout.php', {}); /* hapus sesi di server juga (tidak perlu ditunggu) */
  },

  async register({ username, email, password }) {
    const r = await apiPost('register.php', { username, email, password });
    if (r.ok) saveSessionLocal(r.user);
    return r;
  },

  async login({ emailOrUsername, password }) {
    const r = await apiPost('login.php', { emailOrUsername, password });
    if (r.ok) saveSessionLocal(r.session);
    return r;
  },

  async requestReset(email) {
    return apiPost('request_reset.php', { email });
  },

  async verifyOTP(email, otp) {
    return apiPost('verify_otp.php', { email, otp });
  },

  async resetPassword(email, otp, newPassword) {
    return apiPost('reset_password.php', { email, otp, newPassword });
  },

  /* ---- Foto pas akun (users.logo di server), dipakai halaman login ----
     getPhoto: publik, cari profil (foto pas, logo kecil, nama brand) akun
     berdasarkan email/username (belum login). Nama fungsi dipertahankan
     "getPhoto" untuk kompatibilitas, tapi hasilnya kini berisi
     { logo, form_logo, display_name }.
     updateProfile: wajib sudah login, simpan salah satu/lebih dari
     { photo, form_logo, display_name } milik akun sendiri.
     updatePhoto: alias lama, hanya menyimpan foto pas kiri. */
  async getPhoto(identifier) {
    return apiPost('get_photo.php', { identifier });
  },

  async updateProfile(fields) {
    const r = await apiPost('update_photo.php', fields || {});
    if (r.ok) {
      const s = getSession();
      if (s) {
        if ('form_logo' in r)    s.formLogo    = r.form_logo;
        if ('display_name' in r) s.displayName = r.display_name;
        try { localStorage.setItem(SESSION_KEY, JSON.stringify(s)); } catch (_) {}
      }
    }
    return r;
  },

  async updatePhoto(photo) {
    return this.updateProfile({ photo });
  }
};