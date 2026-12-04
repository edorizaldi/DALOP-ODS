# Jarak tempuh gardu–posko (jalan + sungai + penyeberangan)

Menghasilkan `posko_jalan_kal.js` (Kalbar, Kalselteng, Kaltimra, Babel) dan `posko_jalan_sum.js`
(Aceh, Sumut, Sumbar, Riau & Kepri, S2JB, Lampung) dari peta OpenStreetMap Geofabrik:
`asia/indonesia/kalimantan-latest.osm.pbf` (simpan sebagai `kal.pbf`; ekstrak ini juga memuat Bangka-Belitung)
dan `asia/indonesia/sumatra-latest.osm.pbf` (simpan sebagai `sum.pbf`).

    pip install osmium scipy numpy
    python3 ext.py kal && python3 build.py kal      # graf jalan + sungai + penyeberangan
    REPO=/path/ke/repo python3 jarak.py kal         # Dijkstra dari tiap posko, usulan posko baru -> posko_jalan_kal.js
    (sama untuk sum)

Jalankan ulang jarak.py bila data posko (posko_yantek.js) atau gardu (hx_geo_*.js) berubah.
Asumsi kecepatan: build.py (SPD, PEN_*), daftar sungai utama: ext.py (MAJOR). File antara (npz) jangan di-commit.
Memori: Sumatera butuh sekitar 5 GB RAM dan 15 menit.
