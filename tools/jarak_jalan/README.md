# Jarak tempuh gardu–posko (Kalimantan)

Menghasilkan `posko_jalan.js` dari peta OpenStreetMap (Geofabrik `kalimantan-latest.osm.pbf`).
Jalankan dari root repo setelah menyalin file pbf sebagai `kal.pbf`:

    pip install osmium scipy numpy
    python3 tools/jarak_jalan/ext.py    # ambil jalan, sungai, penyeberangan -> ways.pkl
    python3 tools/jarak_jalan/build.py  # graf + titik pindah dermaga -> graph.npz
    python3 tools/jarak_jalan/pts.py    # gardu (hx_geo_KAL*) dan posko (posko_yantek.js) -> pts.npz
    python3 tools/jarak_jalan/run.py    # Dijkstra dari tiap posko (batas 50 km setara jalan)
    python3 tools/jarak_jalan/out.py    # 5 posko terdekat per gardu, jumlah posko per radius, usulan posko baru -> posko_jalan.js

Ulangi pts.py sampai out.py bila data posko atau gardu berubah. File antara (pkl, npz, npy) jangan di-commit.
Asumsi kecepatan ada di build.py (SPD, PEN_*) dan dicatat di posko_jalan.js (`asumsi`).
