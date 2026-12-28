// Aturan event anomali per UID dari kolom PENYEBAB PADAM (detail gangguan APKT dan sheet Detil Kode laporan harian).
// Teks dibandingkan tanpa beda huruf besar/kecil dan spasi ganda. Dipakai tab Evaluasi Anomali Gangguan (menu Siaga).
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
  // jenis event anomali dari isi teks Penyebab Padam (aturan pertama yang cocok dipakai)
  const JENIS = [
    { id: 'tiket', nm: 'Tiket / kode P ganda', rx: /DOUBLE|DOBBLE|DOBEL|GANDA|SUDAH (ADA|TERDAPAT) KODE P/ },
    { id: 'scada', nm: 'SCADA / portal / status atau notif palsu', rx: /SCADA|PORTAL|STATUS PALSU|NOTIF PALSU|NOTIF SUSULAN|ONLINE|STATUS PROTEKSI/ },
    { id: 'manuver', nm: 'Manuver / penormalan jaringan', rx: /MANUVER|PENORMALAN|LOOPING|PENGEMBALIAN|KONFIGURASI/ },
    { id: 'input', nm: 'Input ULP (EMG / HAR)', rx: /PENGINPUTAN|INPUT|\bEMG\b|\bHAR\b|\bULP\b/ },
    { id: 'invalid', nm: 'Data invalid / cleansing', rx: /INVALID|CLEANSING|LINE SECTION|PENAMAAN/ },
    { id: 'investigasi', nm: 'Dalam investigasi', rx: /INVESTIGASI/ },
    { id: 'nihil', nm: 'Tidak ada padam / event trip', rx: /TIDAK ADA|TIDAK A DA|TANPA (EVENT|PADAM)|TAMPA EVENT|NIHIL|UJI TC/ },
    { id: 'lain', nm: 'Anomali tanpa rincian / lainnya', rx: null },
  ];
  const jenis = (teks) => { const t = norm(teks); const j = JENIS.find((x) => x.rx && x.rx.test(t)); return j ? j.id : 'lain'; };
  // jenis bila event dianggap anomali, selain itu ''
  const jenisAnom = (uid, teks) => (isAnom(uid, teks) ? jenis(teks) : '');
  return { isAnom, kata, RULE, DEF, JENIS, jenis, jenisAnom };
})();
if (typeof window !== 'undefined') window.SSAnomali = SSAnomali;
if (typeof module !== 'undefined') module.exports = { SSAnomali };
