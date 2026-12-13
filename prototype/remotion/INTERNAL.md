# R1.2 — pengujian internal

Dari root repo dengan dependency Remotion terpasang, pilih salah satu perintah PowerShell:

```powershell
npm.cmd run dev
npm.cmd run desktop:dev
```

Remotion internal aktif secara default pada development melalui loopback. Untuk memakai renderer lama saja selama sesi development, set `$env:ALCO_INTERNAL_REMOTION = '0'` sebelum startup.

Buka alamat loopback yang dicetak server dan gunakan project aktual yang sudah dianalisis bersama video sumber H.264 dengan audio. Jika perlu, set `REMOTION_BROWSER_EXECUTABLE` ke Chromium yang kompatibel. Konfigurasi FFmpeg/FFprobe yang dipakai adalah resource repo Windows atau `FFMPEG_PATH`/`FFPROBE_PATH`.

1. Pada Edit/Preview, pilih **Preview Remotion internal**. Cocokkan caption aktual, aktifnya kata, posisi layer, seek timeline, cut, dan audio. Pilih **Kembali ke preview lama** untuk membandingkan.
2. Pada ExportModal, pilih **Render dengan Remotion**. Perhatikan jumlah frame visual/encoding dan waktu bundle, browser (termasuk pemilihan komposisi), frame, encoding/mux, dan validasi. Coba render ulang tanpa perubahan source untuk memeriksa reuse bundle.
3. Pastikan unduh hanya tersedia setelah bukti teknis lulus. Dengarkan narasi dan cue SFX pada preview serta MP4. Uji proyek dengan treatment di luar cakupan dan cocokkan peringatannya dengan renderer lama.
4. Uji batal saat render dan buka ulang modal. Attempt lama tidak boleh menyediakan link untuk attempt baru. Uji file rusak atau tanpa audio dan pastikan ditolak.

Scene dipetakan ke frame 24 FPS dari interval kontrak, dengan audio dan picture memakai trim yang sama. Playback source yang bersebelahan digabung agar tidak membuka ulang audio setiap scene. Durasi output mengikuti jumlah frame pada peta scene. Input yang tidak cocok, interval overlap, dan scene tanpa frame ditolak. Output yang valid secara teknis dapat diunduh meskipun project punya catatan kreatif.

R1.3 memetakan seluruh template registry visual, internal typography/motion_graphic/data_card, B-roll, evidence, dan enam preset kamera. Asset dipilih dari referensi yang disetujui kontrak. File dari project atau byte yang diambil browser dipakai bersama oleh preview dan export. Server menahan salinan asset selama attempt dan memeriksa signature serta metadata. Blob yang sudah kedaluwarsa, file lokal tanpa File terasosiasi, URL yang diblokir CORS, dan format di luar PNG/JPEG/GIF/WebP atau MP4/WebM/MOV ber-header ftyp tampil sebagai MISSING_ASSET jika layer memerlukannya.

Untuk verifikasi R1.3, pilih proyek yang memuat programmatic graphics, asset-backed treatment, B-roll gambar/video, internal layer, dan scene dengan motion berbeda. Cocokkan frame masuk/keluar, crop, kata aktif, suppression, dan narasi di Player serta MP4. Uji scene berjarak agar asset dan overlay tetap mengikuti source time setelah cutting. Muat ulang project dengan asset offline atau dicabut untuk menguji INCOMPLETE. Hasil yang lulus FFprobe tetap bisa diunduh. SCHEDULED belum membuktikan piksel terlihat di MP4.

Transisi whip_pan dan zoom_cut masih ditandai unsupported bila berlaku pada proyek. Rute hanya tersedia saat server development diaktifkan untuk loopback. Packaging, distribusi, paritas audio/piksel, dan performa runtime R1.3 belum diverifikasi.
