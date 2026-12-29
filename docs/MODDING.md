# Panduan Modding PitchCommand

PitchCommand memakai model Clean Core dan Option File. File mod hanya data; mod tidak dieksekusi sebagai kode aplikasi.

## Format yang Didukung

`OptionFileSchema` menerima format:

- `pitchcommand_option_file`
- Tipe `base_db`
- Tipe `delta_patch`
- Tipe `asset_pack`

Asset yang didukung adalah data URL PNG, WebP, atau AVIF untuk crest, kit, face, flag, dan competition.

## Validasi

Semua patch divalidasi menggunakan Zod. File harus memenuhi batas teks, angka, ID canonical, dan format gambar. HTML dan protokol JavaScript dibersihkan dari field teks.

## ID Canonical

Klub dan pemain memakai canonical ID agar import patch tidak merusak riwayat karier. Patch hanya mengubah entitas yang telah diketahui aplikasinya.

## Aturan Liga

League patch dapat mengubah:

- Slot promosi dan degradasi.
- Slot playoff dan kontinental.
- Batas pemain asing.
- Minimal pemain homegrown dan slot U-21.
- Hadiah kompetisi.
- Rasio gaji terhadap pendapatan untuk FFP.
- Bulan jendela transfer.
- Tie-breaker.
- Away goals dan VAR.

## Save Ekspor dan Impor

Save diekspor sebagai `.json.gz` dengan metadata format, schema, waktu ekspor, checksum, dan state karier. Impor memvalidasi envelope dan checksum sebelum migrasi serta diterapkan ke IndexedDB.

