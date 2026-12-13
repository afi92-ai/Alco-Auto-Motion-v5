# R1.2 — pengujian internal

Dari root repo dengan dependency R1.1 terpasang, jalankan dari PowerShell:

```powershell
$env:ALCO_INTERNAL_REMOTION = '1'
$env:NODE_ENV = 'development'
$env:HOST = '127.0.0.1'
node --import tsx .\server.ts
```

Buka alamat loopback yang dicetak server dan gunakan project aktual yang sudah dianalisis bersama video sumber H.264 dengan audio. Jika perlu, set `REMOTION_BROWSER_EXECUTABLE` ke Chromium yang kompatibel. Konfigurasi FFmpeg/FFprobe yang dipakai adalah resource repo Windows atau `FFMPEG_PATH`/`FFPROBE_PATH`.

1. Pada Edit/Preview, pilih **Preview Remotion internal**. Cocokkan caption aktual, aktifnya kata, posisi layer, seek timeline, cut, dan audio. Pilih **Kembali ke preview lama** untuk membandingkan.
2. Pada ExportModal, pilih **Render dengan Remotion**. Perhatikan jumlah frame visual/encoding dan waktu bundle, browser (termasuk pemilihan komposisi), frame, encoding/mux, dan validasi. Coba render ulang tanpa perubahan source untuk memeriksa reuse bundle.
3. Pastikan unduh hanya tersedia setelah bukti teknis lulus. Dengarkan narasi dan cue SFX pada preview serta MP4. Uji proyek dengan treatment di luar cakupan dan cocokkan peringatannya dengan renderer lama.
4. Uji batal saat render dan buka ulang modal. Attempt lama tidak boleh menyediakan link untuk attempt baru. Uji file rusak atau tanpa audio dan pastikan ditolak.

Scene dipetakan ke frame 24 FPS dari interval kontrak, dengan audio dan picture memakai trim yang sama. Playback source yang bersebelahan digabung agar tidak membuka ulang audio setiap scene. Durasi output mengikuti jumlah frame pada peta scene. Input yang tidak cocok, interval overlap, dan scene tanpa frame ditolak. Output yang valid secara teknis dapat diunduh meskipun project punya catatan kreatif.

Cakupan visual mencakup caption, headline, ICON_NETWORK dan PROCESS_STEPS, serta skala statis dari kontrak. B-roll/evidence eksternal, internal layer lain, dan camera motion dinamis masih memakai renderer lama. Rute hanya tersedia saat server development diaktifkan untuk loopback. Packaging, distribusi, paritas audio, dan performa runtime R1.2 belum diverifikasi.
