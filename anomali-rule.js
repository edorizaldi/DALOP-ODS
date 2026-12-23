// Aturan event anomali per UID dari kolom PENYEBAB PADAM (detail gangguan APKT dan sheet Detil Kode laporan harian).
// Teks dibandingkan tanpa beda huruf besar/kecil dan spasi ganda. Dipakai tab Health Index Penyulang (filter Evaluasi Anomali).
const SSAnomali = (() => {
  const RULE = {
    S2JB: ['TIDAK ADA PADAM'],
    KALSELTENG: ['ANOMALI', 'MANUVER', 'STATUS PALSU'],
    KSKT: ['ANOMALI', 'MANUVER', 'STATUS PALSU'],
    KALTIMRA: ['ANOMALI', 'MANUVER', 'NOTIF PALSU'],
  };
  const DEF = ['ANOMALI'];
  const norm = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().toUpperCase();
  const kata = (uid) => RULE[norm(uid)] || DEF;
  const isAnom = (uid, teks) => { const t = norm(teks); if (!t) return false; return kata(uid).some((k) => t.includes(k)); };
  return { isAnom, kata, RULE, DEF };
})();
if (typeof window !== 'undefined') window.SSAnomali = SSAnomali;
if (typeof module !== 'undefined') module.exports = { SSAnomali };
