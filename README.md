# PitchCommand

PitchCommand adalah aplikasi manajemen sepak bola single-player berbasis browser. Aplikasi ini berjalan secara lokal dengan penyimpanan IndexedDB/Dexie, tanpa backend dan tanpa akun.

## Jalankan

```bash
npm install
npm run dev
```

Server pengembangan memakai port `3000`.

## Verifikasi

```bash
npm run test
npm run lint
npm run build
```

## Dokumentasi

- [Progres implementasi](docs/PROGRESS.md)
- [Arsitektur](docs/ARCHITECTURE.md)
- [Panduan modding](docs/MODDING.md)

## Fitur Utama

- Match engine 2D dan Instant Result deterministik.
- Liga, piala, kompetisi kontinental, tim nasional, promosi, dan degradasi.
- Transfer permanen, pinjaman, scouting, negosiasi kontrak, dan youth intake.
- Staf, delegasi mingguan, dinamika dewan, media, rumor, dan suporter.
- PWA dengan cache app shell, dukungan offline, dan penyimpanan karier lokal.

