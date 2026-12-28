const SET = ['ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnpqrstuvwxyz', '23456789', '!@#$%^&*-_=+?'];
const acak = n => { const a = new Uint32Array(1), batas = 2 ** 32 - (2 ** 32 % n); do crypto.getRandomValues(a); while (a[0] >= batas); return a[0] % n; };
export function rekomendasi(panjang = 16) {
  const semua = SET.join(''), c = SET.map(s => s[acak(s.length)]);
  while (c.length < panjang) c.push(semua[acak(semua.length)]);
  for (let i = c.length - 1; i > 0; i--) { const j = acak(i + 1); [c[i], c[j]] = [c[j], c[i]]; }
  return c.join('');
}
export const syarat = p => [p.length >= 12, /[A-Z]/.test(p), /[a-z]/.test(p), /\d/.test(p), /[^A-Za-z0-9]/.test(p)];
export function kodePemulihan() {
  const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return [0, 1, 2, 3].map(() => [...Array(5)].map(() => a[acak(a.length)]).join('')).join('-');
}
