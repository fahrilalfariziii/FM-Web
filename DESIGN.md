# PitchCommand Design Direction

Design Read: Reading this as a football manager command desk for a single-player career, in a "matchday scorebook / dugout board" language, dial ENERGY 2 / RHYTHM 2 / MOTION 2.

## Identity

PitchCommand adalah ruang manajer: papan taktik di ruang ganti dan buku skor hari pertandingan.
Sidebar selalu gelap pine (dugout), kanvas kerja selalu kertas hangat (buku skor), dan aksen tunggal hijau rumput menandai aksi utama serta status hidup.

Motif identitas: garis lapangan tipis (setengah lapangan dan lingkaran tengah) di kaki sidebar, dan pita skor bergaya papan pertandingan pada kartu laga berikutnya.
Motif ini muncul di shell dan kartu laga, tidak diulang di semua komponen.

## Palette

| Token | Light | Dark | Reason |
|---|---|---|---|
| Canvas | `#f4f1e8` | `#0d1512` | Kertas hangat dan malam stadion, bukan abu-abu netral default |
| Surface | `#fffdf8` | `#13201b` | Kartu terpisah jelas dari kanvas tanpa bayangan di semua elemen |
| Elevated | `#ece7da` | `#1a2c25` | Panel sekunder, tab, input |
| Border | `#d8d2c2` | `#263b32` | Garis tipis yang terbaca di kedua tema |
| Text | `#17211d` | `#e8f1ec` | Kontras tinggi di kedua tema |
| Text muted | `#4d5d55` | `#a9bdb3` | Lolos WCAG AA (>= 4.5:1) pada surface dan canvas |
| Accent (turf) | `#0b6d47` | `#34d399` | Satu aksen untuk aksi utama, tautan, dan fokus |
| Sidebar | `#10261f` | `#0a1813` | Dugout gelap di kedua tema, memperkuat identitas |
| Danger | `#b42318` | `#fb7185` | Hanya untuk validasi dan aksi merusak |
| Warning | `#8a5a00` | `#fbbf24` | Hanya untuk status peringatan nyata |

Core: paper/pine neutral, turf green accent. Danger dan warning adalah warna status fungsional, bukan dekorasi.

## Typography

- Plus Jakarta Sans untuk UI: sans humanis buatan desainer Indonesia, bentuknya ramah namun rapat dan terbaca di tabel padat.
- JetBrains Mono hanya untuk angka tabular (skor, jam, uang, persentase): alasan fungsinya menyamakan lebar digit, bukan estetika terminal.
- Kedua font di-host lokal di `public/fonts` agar aplikasi tetap offline-first dan tidak ada stylesheet pihak ketiga yang memblokir render.

## Layout and Rhythm (RHYTHM 2)

- Setiap layar punya satu titik fokus, sisanya menurun secara hierarki.
- Header halaman disatukan lewat komponen `PageHeader` (judul, konteks singkat, satu tombol aksi pop-up).
- Kartu memakai satu radius panel (14px), kontrol 10px, dan sudut pill hanya untuk penghitung notifikasi.
- Tidak ada statistik hiasan: setiap angka berasal dari state karier.

## Motion (MOTION 2)

- Hanya transisi fungsional: masuk halaman (190ms), panel modal (180ms), tekan tombol (110ms), dan perubahan warna/border saat hover.
- Semua gerak mati di bawah `prefers-reduced-motion` dan tidak ada animasi berulang tanpa status nyata (kecuali indikator loading saat menyimpan).

## Pop-up per halaman

Setiap halaman utama memiliki satu tombol yang membuka dialog fungsional berisi data nyata halaman itu:
- Dashboard: atur widget beranda.
- Skuad: pemeriksaan registrasi & kuota.
- Taktik: ringkasan kesiapan taktik dan pemilihan starting XI.
- Match Center: brief laga / status pertandingan.
- Transfer: ringkasan bursa dan target.
- Latihan & Akademi: status fasilitas dan pemain cedera.
- Keuangan: konfirmasi upgrade fasilitas / kebijakan tiket.
- Kompetisi: aturan kompetisi dan status liga terpilih.
- Inbox & Media: ringkasan pesan belum dibaca dan aksi tandai baca.
- Editor Data: konfirmasi impor/ekspor dan ringkasan save.

Semua dialog memakai `Dialog` bersama: `role="dialog"`, `aria-modal`, tutup dengan Escape dan klik latar, serta tombol tutup berlabel.

## Asset Confirmation (R-23)

Logo memakai teks merek yang ada (PitchCommand); tidak membuat logo/avatar/foto baru tanpa diminta.
Foto dan crest memakai data karier yang sudah ada di aplikasi.
