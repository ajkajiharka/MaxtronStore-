import { SUPABASE_URL, SUPABASE_ANON_KEY, AKUN_DOMAIN } from './config.js';
import { LT, bindLT } from './liquid.js';
import { rekomendasi, syarat, kodePemulihan } from './password.js';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let jam;
const toast = t => { $('#toast').textContent = t; $('#toast').classList.add('show'); clearTimeout(jam); jam = setTimeout(() => $('#toast').classList.remove('show'), 3000); };
const rp = n => 'Rp' + Number(n || 0).toLocaleString('id-ID');
let db = null, user = null;

/* ---------- Halaman ---------- */
function buka(id) {
  document.querySelectorAll('.page').forEach(p => p.hidden = p.id !== id);
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.p === id));
  if (id === 'toko') muatToko();
  if (id === 'profil') muatProfil();
}
document.querySelectorAll('[data-p]').forEach(b => b.onclick = () => buka(b.dataset.p));

/* ---------- Toko (angka hanya dari database) ---------- */
async function muatToko() {
  const wadah = $('#daftar');
  if (!db) return wadah.innerHTML = '<div class="glass"><p>Belum terhubung ke Supabase. Isi js/config.js (lihat BACA-DULU.md).</p></div>';
  const { data, error } = await db.from('product_cards').select('*').order('published_at', { ascending: false }).limit(50);
  if (error) return wadah.innerHTML = '<div class="glass"><p>Gagal memuat produk.</p></div>';
  const q = $('#cari').value.toLowerCase();
  const list = data.filter(p => p.title.toLowerCase().includes(q));
  wadah.innerHTML = list.map(p => {
    const baru = Date.now() - new Date(p.published_at) < 7 * 864e5;
    const akhir = p.min_price - Math.floor(p.min_price * p.discount_percent / 100);
    return `<div class="glass card">${/^https:\/\//.test(p.icon_url) ? `<img src="${esc(p.icon_url)}" alt="">` : ''}<div>
      <b>${esc(p.title)}</b> ${baru ? '<span class="tag">BARU</span>' : ''}<p>${esc(p.description.slice(0, 80))}</p>
      <small>★ ${p.review_count ? Number(p.avg_rating).toFixed(1) : '-'} (${p.review_count} ulasan) · ${(p.size_bytes / 1048576).toFixed(1)} MB · ${p.buyer_count} pembeli</small>
      <p class="price">${p.discount_percent ? `<s>${rp(p.min_price)}</s>` : ''}<b>${rp(akhir)}</b> ${p.discount_percent ? `-${p.discount_percent}%` : ''}</p></div></div>`;
  }).join('') || '<div class="glass"><p>Belum ada produk.</p></div>';
}
$('#cari').oninput = muatToko;

/* ---------- Login & daftar ---------- */
const emailDari = u => `${u}@${AKUN_DOMAIN}`;
const sha256 = async t => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map(b => b.toString(16).padStart(2, '0')).join('');
function cekKuat() {
  const s = syarat($('#pass').value), n = s.filter(Boolean).length;
  $('#meter').style.width = n * 20 + '%';
  $('#meter').style.background = n < 3 ? '#ef4444' : n < 5 ? '#f59e0b' : '#22c55e';
  const nama = ['12 karakter', 'huruf besar', 'huruf kecil', 'angka', 'simbol'];
  $('#kurang').textContent = n === 5 ? 'Syarat password terpenuhi' : 'Kurang: ' + nama.filter((_, i) => !s[i]).join(', ');
}
$('#pass').oninput = cekKuat;
$('#saran').onclick = () => { $('#pass').value = rekomendasi(); $('#pass').type = 'text'; cekKuat(); };
$('#lihat').onclick = () => $('#pass').type = $('#pass').type === 'password' ? 'text' : 'password';
$('#salinPass').onclick = () => $('#pass').value && navigator.clipboard.writeText($('#pass').value).then(() => toast('Password disalin'));
const butuhDb = () => db ? true : (toast('Isi js/config.js dulu'), false);
const isian = () => {
  const u = $('#user').value.trim().toLowerCase(), p = $('#pass').value;
  if (!/^[a-z0-9_]{3,20}$/.test(u)) { toast('Username 3-20 karakter: huruf, angka, _'); return null; }
  return { u, p };
};
$('#masuk').onclick = async () => {
  const x = butuhDb() && isian(); if (!x) return;
  const { error } = await db.auth.signInWithPassword({ email: emailDari(x.u), password: x.p });
  toast(error ? 'Username atau password salah, atau terlalu banyak percobaan' : 'Berhasil masuk');
};
$('#daftarBtn').onclick = async () => {
  const x = butuhDb() && isian(); if (!x) return;
  if (!syarat(x.p).every(Boolean)) return toast('Password belum memenuhi syarat');
  const { data, error } = await db.auth.signUp({ email: emailDari(x.u), password: x.p });
  if (error || !data.session) return toast(error?.message || 'Matikan "Confirm email" di Supabase');
  const kode = kodePemulihan();
  const { error: e2 } = await db.rpc('set_recovery_code', { code_hash: await sha256(kode) });
  if (e2) return toast('Akun dibuat, tapi kode pemulihan gagal disimpan');
  $('#kode').textContent = kode; $('#kotakKode').hidden = false; toast('Akun dibuat');
};
$('#salinKode').onclick = () => navigator.clipboard.writeText($('#kode').textContent).then(() => toast('Kode disalin'));
$('#tutupKode').onclick = () => { $('#kotakKode').hidden = true; $('#kode').textContent = ''; };
// Google menolak login dari dalam WebView, jadi tombolnya disembunyikan di APK
if (location.hostname === 'appassets.androidplatform.net') $('#google').closest('.button-wrap').hidden = true;
$('#google').onclick = async () => {
  if (!butuhDb()) return;
  const { error } = await db.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname } });
  if (error) toast(error.message);
};
$('#pulih').onclick = async () => {
  const x = butuhDb() && isian(); if (!x) return;
  if (!syarat(x.p).every(Boolean)) return toast('Tulis password BARU yang memenuhi syarat');
  const code = $('#kodeLama').value.trim().toUpperCase(); if (!code) return toast('Isi kode pemulihan');
  const { error } = await db.functions.invoke('recover', { body: { username: x.u, code, password: x.p } });
  toast(error ? 'Gagal: kode salah atau terlalu banyak percobaan' : 'Password diganti, silakan masuk');
};

/* ---------- Profil ---------- */
async function muatProfil() {
  $('#tamu').hidden = !!user; $('#akun').hidden = !user;
  if (!user) return;
  const [{ data: p }, { data: w }] = await Promise.all([
    db.from('profiles').select('username,role').eq('id', user.id).single(),
    db.from('wallets').select('balance,held').eq('user_id', user.id).single()]);
  $('#nama').textContent = p?.username ?? '-'; $('#role').textContent = p?.role ?? '-';
  $('#saldo').textContent = w ? rp(w.balance) : '-'; $('#tahan').textContent = w ? rp(w.held) : '-';
}
$('#keluar').onclick = async () => { await db.auth.signOut(); toast('Kamu sudah keluar'); };

/* ---------- Pengaturan (hanya preferensi tampilan) ---------- */
const set = { suara: false, getar: true, animasi: true, hemat: false, sembunyi: false, aksen: '#a78bfa', ...JSON.parse(localStorage.getItem('cdg_set') || '{}') };
const daftarSakelar = [['animasi', 'Animasi'], ['suara', 'Suara'], ['getar', 'Getar'], ['hemat', 'Mode hemat (tanpa blur)'], ['sembunyi', 'Sembunyikan saldo']];
function terapkan() {
  document.body.classList.toggle('no-anim', !set.animasi);
  document.body.classList.toggle('hemat', set.hemat);
  document.body.classList.toggle('hide-saldo', set.sembunyi);
  const s = document.documentElement.style;
  s.setProperty('--acc', set.aksen); s.setProperty('--acc-rgb', [1, 3, 5].map(i => parseInt(set.aksen.slice(i, i + 2), 16)).join(','));
  localStorage.setItem('cdg_set', JSON.stringify(set));
}
function bunyi() {
  const c = new AudioContext(), o = c.createOscillator(), g = c.createGain();
  g.gain.value = .07; o.frequency.value = 880; o.connect(g).connect(c.destination); o.start(); o.stop(c.currentTime + .12); o.onended = () => c.close();
}
$('#sakelar').innerHTML = daftarSakelar.map(([k, n]) => `<div class="row"><label>${n}</label>${LT(set[k], `data-k="${k}"`)}</div>`).join('');
document.querySelectorAll('[data-k]').forEach(b => bindLT(b, v => {
  set[b.dataset.k] = v; terapkan();
  if (set.getar) navigator.vibrate?.(40);
  if (set.suara) bunyi();
}));
$('#aksen').value = set.aksen; $('#aksen').oninput = e => { set.aksen = e.target.value; terapkan(); };
terapkan();

/* ---------- Mulai ---------- */
(async () => {
  if (SUPABASE_URL && SUPABASE_ANON_KEY) {
    try {
      const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
      db = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
      db.auth.onAuthStateChange((_, sesi) => { user = sesi?.user ?? null; setTimeout(muatProfil); });
    } catch { toast('Tidak bisa menghubungi server'); }
  }
  buka('toko');
})();
