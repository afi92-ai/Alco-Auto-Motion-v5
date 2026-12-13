# R1.1 — Remotion prototype

Prototype lokal yang berjalan terpisah dari editor, route produksi, dan Final Export Approval. Baseline ALCO `3d05d20`.

## Persiapan

Kandidat empat paket Remotion dipin ke `4.0.549` di manifest prototype. React, React DOM, Express, Vite dan tsx menggunakan lingkungan repository yang sudah ada. Instalasi hanya setelah lisensi yang menyertai rilis tersebut dikonfirmasi dan owner menyetujui. Lisensi resmi di branch main menyebut evaluasi nonkomersial. Hak distribusi dan pemakaian komersial perlu ditinjau terpisah.

Perlu video talking-head lokal berisi H.264 dan AAC, dengan narasi dan durasi setidaknya 24 detik. Jika menggunakan snapshot aktual, gunakan media sumber yang sama dan snapshot JSON dengan array `scenes` atau array scene langsung. Kontrak scene harus valid, menutup 0–24 detik, serta memiliki caption, headline, ICON_NETWORK dan PROCESS_STEPS aktif. Tanpa snapshot, fixture pengujian berlabel memakai rentang 0–8, 8–16 dan 16–24 detik. Caption fixture adalah contoh dan tidak ditranskripsi dari suara Anda.

## Pengujian manual setelah persetujuan dan instalasi

1. Dari root repository, mulai server prototype.

   ```powershell
   node --import tsx prototype/remotion/server.ts "D:\media\talking-head.mp4"
   node --import tsx prototype/remotion/server.ts "D:\media\talking-head.mp4" "D:\media\project-snapshot.json"
   ```

   Jalankan salah satu contoh. Windows memakai `resources/ffmpeg/ffprobe.exe` secara default. Gunakan `FFPROBE_PATH` bila perlu. Bila Chromium belum tersedia, Remotion dapat mencoba mengunduh browser saat export. Untuk pengujian offline, sediakan executable yang kompatibel terlebih dahulu dan set `REMOTION_BROWSER_EXECUTABLE` ke path absolutnya.
2. Buka URL loopback dari terminal. Pada fixture contoh, headline aktif di 0–2,8 detik, ICON_NETWORK di 9–13 detik, dan PROCESS_STEPS di 17–21 detik. Periksa batas masuk dan keluar layer, caption, dan audio di Player dan MP4 yang diunduh. Untuk headline, frame 67 masih aktif dan frame 68 sudah berhenti pada 24 FPS. Periksa juga frame 215/216 dan 311/312 untuk ilustrasi, serta 407/408 dan 503/504 untuk motion graphic.
3. Klik **Export prototype MP4**. Link unduh baru muncul ketika probe membuktikan H.264, 720×1280, 24 FPS, 576 frame, durasi mendekati 24 detik, dan stream audio dengan selisih start/durasi A/V maksimal 80 ms. Output dan durasi render dicatat di halaman. Dengarkan narasi serta momen cut secara manual. Probe memeriksa stream dan timing. Pemeriksaan isi suara serta paritas piksel dilakukan manual.
4. Ulangi dengan file rusak atau tanpa audio dan pastikan preflight menolak input. Pada snapshot aktual, kontrak dengan layer yang ditolak tidak mengaktifkan layer tersebut. Jika empat jenis layer yang diperlukan tidak tersedia, fixture ditolak. Simpan MP4 yang diperlukan sebelum menutup server dengan Ctrl+C.

## Batas lingkup

Prototype memakai satu video A-roll kontinu dan original audio. Scene timing mengatur overlay. Mix SFX, reframe produksi, B-roll, treatment lain, packaging Electron, dan validasi kreatif berada di luar R1.1. Efek teks dan visual adalah presentasi prototype. Timing headline mengikuti jendela 2,8 detik yang digunakan renderer MP4 ketika kontrak belum memuat interval headline terpisah. Penempatan berasal dari anchor kontrak. Hasil membutuhkan verifikasi runtime sebelum dipakai untuk keputusan migrasi.
