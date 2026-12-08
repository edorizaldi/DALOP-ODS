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

Usulan posko baru dipilih bertahap dari lokasi dengan bobot kali gangguan × pelanggan terbesar (minimal 10 gardu),
memakai `posko_gangguan.js` (gangguan per penyulang dan pelanggan per gardu UID). Untuk setiap radius, berkas keluaran juga
menyimpan jarak tempuh gardu belum terjangkau ke lokasi usulan terdekat (`g.<UID>.u`) untuk menghitung Response Time Yantek.

Proyeksi lisdes: `python3 ../posko/build_lisdes.py DATA_LOKASI_LISDES_S.D_2029.xlsx /path/ke/repo` -> `posko_lisdes.js`.

## Waktu tempuh per ruas (menit)
1. `python3 ext_hc.py kal|sum` → `hc_<reg>.npy` (kelas jalan OSM per way, urutan sama dengan `ways_<reg>.npz`).
2. `REPO=<repo> python3 tbuild.py kal|sum` → `gtime_<reg>.npy` (menit per ruas graf): kota padat 20 km/jam, lintas antar kota (arteri) 50,
   perbukitan (arteri berkelok, kolektor/tertiary) 30, jalan rusak/desa (lokal di luar kota, track) 15; air = km setara × 1,5.
3. `REPO=<repo> python3 jarak.py kal|sum` menulis `t` (menit × 10, rute tercepat) untuk 5 posko terdekat tiap gardu dan untuk lokasi usulan.
