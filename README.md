# Dashboard Keandalan Sumkal 2026 (versi web mandiri)

Versi web dari artifact "SAIDI SAIFI Sumkal 2026" untuk GitHub Pages. Pembaca cukup membuka link, tanpa akun Claude atau GitHub.

## Isi folder
- `index.html`: halaman dashboard
- `*.js`: script tiap tab (sama dengan versi artifact)
- `shim.js`: pengganti layanan Claude (baca data, unduhan PNG, simpan unggahan ke GitHub)
- `config.js`: nama akun dan repo GitHub
- `data/*.js`: dataset dashboard (per 26 Oktober 2026)
- `vendor/d3.min.js`: library grafik

## Memasang di GitHub Pages
1. Masuk ke github.com sebagai **edorizaldi**, lalu buat repo baru bernama **saidi-saifi-sumkal**.
   Akun GitHub gratis mewajibkan repo **Public** untuk GitHub Pages. Isi data ikut terbuka untuk publik.
   Repo Private dengan Pages butuh GitHub Pro.
2. Di repo tersebut, pilih **Add file → Upload files**. Seret seluruh isi folder ini, termasuk folder `data` dan `vendor`, lalu klik **Commit changes**.
3. Buka **Settings → Pages**. Pada **Build and deployment**, pilih **Deploy from a branch**, branch `main`, folder `/ (root)`, lalu klik **Save**.
4. Setelah 1–2 menit, dashboard bisa dibuka di **https://edorizaldi.github.io/saidi-saifi-sumkal/**

Jika nama repo berbeda, ubah `repo` di `config.js`.

## Peran: admin dan pembaca (hanya bila dibuka lewat Cloudflare Access)
Di GitHub Pages tidak ada login email, jadi `role.js` tidak aktif: semua pengunjung adalah pembaca dan tombol Login admin tetap tampil (penyimpanan tetap butuh password admin).

- Admin hanya email di `admins` pada `config.js` (sekarang `edo.rizaldi@pln.co.id`). Email lain yang lolos Cloudflare Access adalah pembaca.
- `role.js` membaca email login Access (`/cdn-cgi/access/get-identity`). Pembaca tidak melihat Login admin, menu Update Data Bulanan, dan tombol Update laporan harian; sesi admin yang tersisa di tab pembaca dihapus. Menu akun menampilkan email dan tombol Keluar (logout Access).
- Penegakan di Cloudflare: aplikasi Access kedua khusus path `admin-keys.js`, `admin-setup.html` dan `admin-setup` (untuk `dalop-ods.pages.dev` dan `*.dalop-ods.pages.dev`) dengan policy Allow hanya email admin. Pembaca tidak bisa mengunduh token terenkripsi maupun membuka halaman setup.
- Admin tetap memasukkan password admin untuk membuka token GitHub (dua lapis: OTP email + password).

## Tab Kondisi Sistem
Peta Sumatera dan Kalimantan berisi status sistem grid dan isolated SUMKAL per tanggal (normal, siaga, defisit, atau abu-abu bila datanya kosong), penyebab defisit, tabel monitoring defisit, dan daftar sistem.

- `kondisi_data.js`: data harian per sistem (sheet NERDA HARIAN), laporan defisit (sheet Monit Defisit) dan bentuk peta. Sumber: `Database_Sistem_SUMKAL.xlsx`, data 1–25 Oktober 2026.
- `kondisi_update.js`: isian form **Update data** di tab ini. Hanya admin yang sudah login yang bisa menyimpan; setiap simpan menulis ulang file ini di repo.
- `kondisi-tab.js` dan `kondisi-tab.css`: tampilan dan logika tab.

Isian form menimpa data file untuk sistem dan tanggal yang sama.

Untuk memperbarui laporan harian, klik **Update laporan harian** di tab Kondisi Sistem, lalu unggah file Excel seperti `Database_Sistem_SUMKAL.xlsx` (sheet **NERDA HARIAN** dan **Monit Defisit**). File dibaca di browser; periksa ringkasannya lalu klik **Terapkan ke dashboard**. Bila admin sudah login, `kondisi_data.js` dan tanggal update di `info_update.js` ikut tersimpan ke repo. Tanpa login, data baru hanya tampil di layar sendiri.

## Tab Hirarki Aset
Menu **Database → Hirarki Aset**: pilih GI, lalu feeder, untuk melihat Zona, Section, Segment, Lateral, Gardu dan Trafo di bawahnya (pohon hirarki dan tabel per level), plus ringkasan dan daftar aset bermasalah.

- Sumber: `ALL_DATA_ASET_JARINGAN.xlsx` (sheet GI, FEEDER, ZONA, SECTION, SEGMENT, LATERAL, GARDU, TRAFO). Tiap aset ditelusuri ke atas lewat PARENT_ASSET, termasuk rantai selevel (LT→LT, SG→SG, SE→SE, ZO→ZO). Gardu dipasang lewat PARENT_ASSET-nya (kode aset atau SSOTNUMBER). Trafo dipasang lewat KODE_GARDU; bila kodenya tidak ada di sheet GARDU, dicocokkan lewat nama gardu di ULP yang sama. Kapasitas (kVA) diambil dari kolom KVA sheet GARDU; bila kolom KVA sheet TRAFO berbeda, angkanya disimpan di kolom kva_trafo.
- `hx_*.js`: dataset hirarki. File ini besar (±33 MB total), jadi **tidak** dimuat di `<head>`; `hirarki-tab.js` baru memuatnya saat tab Hirarki Aset dibuka, dan data gardu hanya untuk kelompok wilayah GI yang dipilih (`hx_gardu_1` Sumut+Aceh, `hx_gardu_2` S2JB+Lampung+Babel, `hx_gardu_3` Kalimantan+Riau+Sumbar).
- `hirarki-tab.js`, `hirarki-tab.css`: tampilan dan logika tab.
- Memperbarui data: tab **Update Data Bulanan**, cluster **Database** → kartu **Database Aset Jaringan**. Unggah `ALL_DATA_ASET_JARINGAN.xlsx`; file dibaca di browser dan disusun ulang oleh `hx-build.js` (rantai parent, gardu, pencocokan trafo, kVA dari sheet GARDU, aset bermasalah, ringkasan per unit). Bila admin sudah login, semua `hx_*.js` dan `info_update.js` disimpan ke repo dalam satu commit.

## Update data dari dashboard (admin)
Pembaca biasa hanya bisa melihat dan mengunduh PNG. Untuk menyimpan unggahan (tab Update Data Bulanan dan tombol Update laporan harian), admin login dengan nama dan password.

### Membuat akun admin (sekali, oleh pemilik repo)
1. Buat token GitHub: **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**. Pada **Repository access** pilih repo ini saja, lalu pada **Permissions → Contents** pilih **Read and write**.
2. Buka `admin-setup.html` di situs dashboard (mis. `https://edorizaldi.github.io/DALOP-ODS/admin-setup.html`).
3. Tempel token, isi nama admin dan password (minimal 10 karakter), lalu klik **Simpan admin**. Ulangi untuk admin lain bila perlu, dengan token yang sama.

Token disimpan di `admin-keys.js` dalam bentuk terenkripsi (PBKDF2-SHA256 + AES-GCM) dan hanya bisa dibuka dengan password admin. Karena file ini ada di repo public, gunakan password yang panjang dan unik.

### Password pembaca (gerbang dashboard)
Atur di `admin-setup.html` bagian **3. Password pembaca dashboard** (perlu token GitHub dari langkah 1). Setelah aktif, dashboard baru tampil setelah pembaca memasukkan password pembaca (bisa diingat 30 hari di perangkat itu); admin bisa langsung **Masuk sebagai admin** dari layar yang sama. Hanya hash PBKDF2 password yang disimpan di `viewer-key.js`. Gerbang ini membatasi tampilan saja: karena repo public, file data tetap bisa diunduh langsung oleh yang tahu alamatnya.

### Keluar
Menu akun di ujung kanan bilah menu (ikon orang, label **Pembaca**, **Tamu**, atau nama admin) berisi **Masuk sebagai admin**, **Keluar dari mode admin** (khusus admin), dan **Keluar**. **Keluar** menghapus akses pembaca dan login admin di perangkat itu, lalu kembali ke layar masuk.

### Login dan unggah
1. Di dashboard, klik **Login admin** (kanan bawah), pilih nama, lalu isi password.
2. Unggah file seperti biasa. Dashboard menyimpan dataset baru ke repo. Pembaca lain melihat data baru setelah GitHub Pages diperbarui (sekitar 1–2 menit, bisa sampai 10 menit karena cache browser).
3. Login berlaku sampai tab browser ditutup atau klik **Keluar**.

Untuk mencabut semua akses admin, hapus token di pengaturan GitHub. Untuk mencabut satu admin, hapus namanya di `admin-setup.html`.

## Tab Workplan Keandalan
Menu **Bulanan → Workplan Keandalan**: target dan realisasi action plan keandalan (PDKB, Program Tebang, Program Pangkas, Sistem Proteksi, Penghalang Binatang) per UID Sumkal, dibanding Jamali, Sulmapana dan Nasional. Tombol **Unduh gambar (PNG)** membuat paparan Realisasi Action Plan; versi PowerPoint ada di **Desain Paparan** (slide data no. 7).

- Sumber: workpaper reliability (.xlsx), sheet **Action Plan** (kolom Unit Induk, lalu Target/Realisasi/% per program, baris subtotal SUMKAL, JAMALI, SULMAPANA, DIT DIST). Periode dibaca dari judul "Realisasi Action Plan s.d &lt;bulan&gt; - &lt;tahun&gt;".
- `workplan.js`: dataset workplan. Memperbarui data: tab **Update Data Bulanan**, cluster **Data Bulanan** → kartu **Workplan Keandalan** (`upd-workplan.js`). Bila admin sudah login, `workplan.js` dan `info_update.js` disimpan ke repo dalam satu commit.
