# Arsitektur PitchCommand

## Prinsip

PitchCommand adalah aplikasi React + TypeScript yang sepenuhnya dijalankan di browser. Tidak ada backend, akun pengguna, cloud save, atau server match engine yang diperlukan untuk gameplay.

## Lapisan Utama

- `src/App.tsx`: bootstrap aplikasi dan pemuatan view.
- `src/store/useGameStore.ts`: state karier, navigasi, settings, autosave, dan aksi UI.
- `src/engine/`: engine kompetisi, pertandingan, keuangan, transfer, kontrak, training, dan dunia.
- `src/db/database.ts`: database IndexedDB melalui Dexie dan migrasi save.
- `src/db/saveManager.ts`: ekspor dan impor save `.json.gz` beserta checksum.
- `src/components/`: tampilan React untuk setiap area manajemen.
- `src/navigation/navConfig.ts`: routing hash dan struktur navigasi desktop/mobile.

## Siklus Mingguan

Tombol `Lanjut` memanggil loop di `advanceWeek`. Urutan utamanya:

1. Memproses laga yang jatuh tempo.
2. Memperbarui pelatih dan pemulihan pemain.
3. Memproses keuangan klub.
4. Memproses kontrak, staff, delegasi, dan fasilitas.
5. Memproses scouting serta transfer AI.
6. Menjalankan youth intake tahunan bila waktunya tiba.
7. Memeriksa target dewan dan akhir musim.

Loop saat ini berjalan sinkron di thread utama browser. Match engine belum dipindahkan ke Web Worker.

## Penyimpanan

Kantong database utama bernama `PitchCommandDB` berisi tabel `careers` dan `settings`.

- Maksimal lima slot karier ditampilkan oleh metadata slot.
- Autosave memakai Dexie dan memperbarui status penyimpanan.
- Backup migrasi disimpan sebelum migrasi schema yang mengubah save lama.
- Ekspor memakai envelope JSON, gzip, dan checksum.

## PWA

`vite-plugin-pwa` membentuk manifest dan service worker Workbox. App shell serta aset build diprecache. Navigasi dilayani lewat fallback `index.html`.

## Determinisme

Match engine memakai seeded RNG. Laga Instant dan Live memakai sumber hasil yang sama. Laporan dan keyframe diturunkan dari event match.

