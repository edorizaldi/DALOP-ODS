# Aturan kerja repo DALOP-ODS

Situs live: https://dalop-ods.pages.dev/ (Cloudflare Pages dari branch `main`, dilindungi Cloudflare Access). Repo private; GitHub Pages dan link raw/githack tidak dipakai lagi.

## Perubahan tampilan atau kode: selalu lewat PR
1. Jangan push langsung ke `main`.
2. Buat branch baru dari `main` terbaru, commit perubahan di sana, lalu buka Pull Request ke `main`.
3. Sertakan link pratinjau branch di deskripsi PR:
   `https://<nama-branch>.dalop-ods.pages.dev/` (alamat pratinjau Cloudflare; nama branch huruf kecil, karakter selain huruf/angka jadi `-`). Pratinjau ini juga butuh login Access.
4. Merge ke `main` hanya setelah pemilik repo (edorizaldi) menyatakan oke.
5. Setelah merge, cek bahwa check "Cloudflare Pages" pada commit terbaru `main` selesai hijau (`gh api repos/edorizaldi/DALOP-ODS/commits/<sha>/check-runs`).

## Pengecualian
Unggahan data oleh admin dari dashboard live (tombol Login admin) tetap langsung menulis ke `main`.

## Sinkron dengan artifact Claude
Dashboard juga ada sebagai artifact Claude "SAIDI SAIFI Sumkal 2026". Perubahan tampilan di repo perlu disamakan ke artifact bila diminta, dan sebaliknya.
