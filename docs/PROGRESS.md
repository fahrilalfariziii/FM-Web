# Progres Implementasi PitchCommand

Dokumen ini mencatat progres perbaikan PitchCommand berdasarkan:

- `public/assets/aistudio/prd_football_manager_web_385b0aa3.md`
- `public/assets/aistudio/PitchCommand_Master_Improvement_Roadmap_c35c39fb.md`

Aturan kerja: setiap fase dikerjakan berurutan, wajib meninggalkan build yang bisa dimainkan, lolos `npm run test`, `npm run lint`, dan `npm run build`, tanpa fitur/tombol palsu, serta mempertahankan fitur lama.

## Ringkasan Status Fase

| Fase | Cakupan | Status |
| --- | --- | --- |
| Fase 0 | Quick wins & fondasi (schema, dependensi, font lokal, setelan, autosave, validasi transfer, AI transfer dasar) | Selesai & terverifikasi |
| Fase 1 | Kompetisi, timnas, keuangan AI, regenerasi pemain, validasi rules, UI kompetisi | Selesai & terverifikasi |
| Fase 2 | Match engine event-based / 2D real-time | Selesai & terverifikasi |
| Fase 3 | Transfer, scouting, dan training mendalam | Selesai & terverifikasi |
| Fase 4 | Staf, dewan, media | Selesai & terverifikasi |
| Fase 5 | PWA, mobile, optimasi | Selesai & terverifikasi |
| Fase 6 | Testing & dokumentasi | Selesai & terverifikasi |

Status verifikasi terakhir: `npm run test` 39/39 lulus, `npm run lint` bersih, `npm run build` sukses. PWA, mobile 375px/768px, reload offline, Match Center, worker advance-week, knockout dua leg, kualifikasi tim nasional, dan konsekuensi dewan/pemilik terverifikasi. Laporan akhir tersedia di `docs/QA-FINAL.md`.

## Fase 0 — Quick Wins & Fondasi (Selesai)

- [x] `schemaVersion` dunia dinaikkan ke `3` dan migrasi v2→v3 idempoten (backfill `assistBonus`, `negotiationStatus`).
- [x] Backup otomatis sebelum migrasi di `loadCareerFromDb`, lalu state hasil migrasi ditulis ulang ke IndexedDB.
- [x] Bersihkan dependensi server tidak terpakai: `@google/genai`, `dotenv`, `express`, `@types/express`, `esbuild`.
- [x] Tambah script `test`, `typecheck`, `lint` di `package.json`.
- [x] Hapus Google Fonts remote; gunakan system font stack di CSS, `ClubCrest`, dan `MatchCanvas2D`.
- [x] Setelan `visualQuality` memengaruhi render 2D (DPR cap, jumlah stripe, shadow); `simDetail` mengatur default kecepatan & mode tampilan laga; `crestMode` dihapus dari `AppSettings`.
- [x] Autosave terpusat via `persistCareer` di store (memperbarui `updatedAt`, `saveStatus`, `lastSavedAt`).
- [x] Validasi transfer dipusatkan di `finalizeTransfer`: saldo cukup tanpa toleransi minus, jendela transfer liga tujuan, embargo, kuota skuad (25/asing/homegrown/U21), release clause memaksa tahap agen, ledger simetris klub user & AI.
- [x] AI transfer memilih klub dan target berbasis kebutuhan posisi, anggaran, dan ability (maksimal satu transfer per pekan).
- [x] Test Fase 0 ditambahkan (schema v3, validasi transfer & release clause, AI transfer + ledger).

## Fase 1 — Kompetisi, AI Dunia, Keuangan, Timnas (Selesai)

### Kompetisi & Kalender
- [x] Rollover musim menunggu seluruh liga dan playoff selesai (bukan hanya liga user), lalu melakukan pertukaran promosi/degradasi `lg-nus-1` ↔ `lg-nus-2`.
- [x] `club.leagueId`, `league.clubIds`, dan `userLeagueId` diperbarui saat promosi/degradasi.
- [x] `SeasonArchive.promoted` dan `relegated` terisi.
- [x] Playoff promosi dijadwalkan otomatis setelah liga tier 2 selesai; pemenang final playoff dipakai untuk tiket promosi terakhir.
- [x] Bracket knockout digeneralisasi untuk `domestic_cup`, `super_cup`, `continental`, dan `promotion_playoff`.
- [x] Piala Super dijadwalkan tiap musim (juara liga vs juara piala domestik).
- [x] Kompetisi kontinental: fase grup → 8 besar knockout → final, dengan hadiah uang dan trofi.
- [x] Kejuaraan internasional round-robin dijadwalkan tiap musim untuk tim nasional.
- [x] Hadiah uang kompetisi dan peringkat liga memakai rules liga.
- [x] `knockout: isKnockoutFixture(...)` diterapkan di `advanceWeek`, `playInstantMatch`, dan `MatchCenterView`.

### Keuangan
- [x] `processWeeklyClubFinances` memakai pipeline transaksi yang sama untuk klub AI (pemasukan, gaji, bunga pinjaman, cicilan).
- [x] Transaksi rutin mingguan AI tidak ditulis ke ledger global agar ledger klub user tidak tersapu (ledger tetap mencatat transfer, hadiah, dan transaksi signifikan AI).
- [x] `processWeeklyFinancialSanctions`: pelanggaran FFP dan krisis likuiditas memicu embargo transfer; kebangkrutan menurunkan kepercayaan dewan dan memicu berita/peringatan.

### Dunia & Pemain
- [x] Perkembangan dan penurunan ability pemain AI berjalan mingguan (ringan, dibatasi potensi dan usia).
- [x] `regenerateWorldPlayers`: mengisi skuad klub di bawah 20 pemain dan menjaga pool free agent minimal 36 pemain dengan ID unik.

### Tim Nasional
- [x] Simulasi pertandingan internasional: caps & gol pemain, poin Elo, ranking FIFA, forma 5 laga terakhir, dan penghargaan juara internasional.
- [x] Skuad tim nasional disegarkan tiap musim berdasarkan pemain terbaik.

### Rules & UI
- [x] `OptionFileLeagueRulePatchSchema` diperluas: `playoffSlots`, `continentalSlots`, `minHomegrown`, `u21SlotsRequired`, `prizeMoneyChampion`, `prizeMoneyPerPlace`, `ffpMaxWageToRevenueRatio`, `transferWindowMonths`, `tieBreakers`, `awayGoalsRule`.
- [x] `applyOptionFilePatch` menerapkan seluruh field rules baru.
- [x] Jendela transfer di `TransfersScoutingView` membaca `league.rules.transferWindowMonths` (tidak lagi hardcode).
- [x] `CompetitionsView`: tab Piala dikelompokkan per kompetisi (domestik, super cup, kontinental, playoff promosi); tab Tim Nasional menampilkan klasemen, jadwal/hasil, dan ranking; arsip menampilkan promosi/degradasi.
- [x] `schemaVersion` tetap `3` karena tidak ada field state baru.

### Test Fase 1
- [x] Bracket piala domestik & kontinental sampai juara.
- [x] Rollover promosi/degradasi + arsip + jadwal super cup/kontinental/internasional.
- [x] Pemenang playoff dipakai untuk promosi.
- [x] Keuangan AI + bunga pinjaman + sanksi embargo.
- [x] Simulasi internasional + ranking.
- [x] Regenerasi skuad & free agent.
- [x] Validasi rules JSON & penerapan patch.

## Fase 2 — Match Engine Event-Based / 2D Real-Time (Selesai)

### Engine & State Pertandingan
- [x] State pertandingan eksplisit: starter + bench (slot 11–17 / sisa pemain), `onPitch`, `sentOff`, menit bermain, stamina/kondisi, `subsUsed`, kartu merah, dan rating.
- [x] Simulasi per menit berbasis aksi: build-up (`pass`, `through_ball`, `dribble`, `cross`), turnover (`interception`, `tackle`, `duel`, `clearance`, `foul`, `advantage`, `throw_in`, `goal_kick`), peluang (`shot_saved`, `shot_blocked`, `shot_missed`, `rebound`, `corner`, `offside`, `penalty`, `goal`, `own_goal`), kartu, cedera + pergantian otomatis, `stoppage_time`, `halftime`, `fulltime`, `extratime` (91–120), dan `shootout` untuk knockout imbang.
- [x] Event log penuh menjadi sumber kebenaran; `computeTeamStatsFromEvents` menghitung statistik tim langsung dari event (shots, on target, xG, big chances, passes, tackles, interceptions, fouls, corners, offsides, saves, kartu, distanceKm).
- [x] Laporan pasca-laga diturunkan dari event: `shotMap`, `passingNetwork`, `xgTimeline`, `possessionTimeline` per 5 menit, `playerRatings` (hanya pemain yang bermain), MOTM, wasit, cuaca, cedera, dan suspensi.
- [x] Pengaruh taktik terukur: formasi/role/duty, instruksi tim (mentality, pressing, counter-press, tempo, passingDirectness, build-up, overlap/underlap, early crosses, defensive line, offside trap, time wasting, style), familiarity, kondisi/stamina, moral, fitness, home advantage, cuaca, `pitchCondition`, team talk, pengurangan pemain (kartu merah), dan set-piece taker.

### Determinisme & VAR
- [x] Seeded RNG (`fixture.seed`) untuk seluruh simulasi; keyframe dibuat dari snapshot setelah event dengan RNG terpisah (`kfRng`), sehingga `generateKeyframes: true/false` menghasilkan event, skor, dan laporan identik.
- [x] VAR hanya muncul jika `fixture.varEnabled`; gol dapat dianulir menjadi `shot_missed` + `offside` atau disahkan.
- [x] Batch 60 laga liga tetap realistis: avg gol ~2.3, shots ~16.7, pass ~82% akurat, kartu kuning ~3.5, tanpa NaN.

### UI 2D & Replay
- [x] `MatchCenterView`: statistik live dihitung dari event hingga menit berjalan (`computeTeamStatsFromEvents`) dan possession dari `possessionTimeline` (bukan interpolasi linear); kontrol Jeda/1x/2x/4x, mode Full/Extended/Key/Commentary, Shape, Zoom, dan Selesai dipertahankan.
- [x] Mode replay highlight untuk laga selesai yang memiliki keyframe + event, dengan kontrol speed/pause dan pemilihan mode highlight; tombol "Tonton Replay" hanya tampil jika data tersedia.
- [x] `MatchCanvas2D`: interpolasi keyframe aman terhadap pemain keluar/masuk (map berdasarkan ID), shape tim, overlay aksi sesuai `eventType`/`actorId`/`targetId` (garis passing/cross/through, lintasan tembakan, dribble, ring aktor/target, pulse gol), dan trail sprint; menghormati `reducedMotion` dan `visualQuality`.
- [x] Timeline kejadian ditampilkan di laporan pasca-laga; feed komentar live/replay mengikuti `viewMode`.
- [x] `applyMatchResultToCareer`: laga user menyimpan event penuh; laga AI/internasional menyimpan event signifikan + lifecycle saja untuk menekan ukuran save.

### Test Fase 2
- [x] Statistik laporan, timeline, rating, MOTM, dan skor konsisten dengan event log.
- [x] Instant Result vs Live identik (events, report, skor) dan keyframe > 50 dengan metadata `eventType`/`actorId`.
- [x] Pengaruh taktik terukur (pressing tinggi → lebih banyak aksi defensif & pelanggaran; direct → lebih sedikit pass) dan keragaman tipe event.
- [x] VAR mati saat `varEnabled: false`.
- [x] Test regresi Fase 0–1 tetap lulus (29/29).

## Fase 3 — Transfer, Scouting, Training (Selesai)

- [x] Negosiasi transfer mendukung cicilan, add-on, sell-on, buy-back, dan tukar pemain pada UI serta evaluasi engine.
- [x] Pinjaman mendukung opsi beli manual, wajib beli mingguan, pengembalian ke klub induk, dan pencatatan keuangan transfer.
- [x] Scouting assignments menghasilkan laporan bertahap, keyakinan, perkiraan ability/potensi, kecocokan taktik, dan knowledge pemain.
- [x] Training individu mendukung target peran, mentor senior, fokus atribut, dan peningkatan mingguan berbasis fasilitas serta staf.
- [x] Youth academy menjalankan intake tahunan/manual dan memvalidasi jalur promosi pemain muda ke tim utama.

## Fase 4 — Staf, Dewan, Media (Selesai)

- [x] Rekrutmen, perbaruan kontrak, pemecatan, pesangon, dan masa berlaku kontrak staf dijalankan lewat UI dan engine mingguan.
- [x] Delegasi transfer, latihan, konferensi pers, akademi, dan scouting aktif dalam loop mingguan.
- [x] Dewan dievaluasi mingguan berdasarkan tujuan liga dan mood suporter; kepercayaan tersedia dalam riwayat visual.
- [x] Konferensi pers dan rumor transfer memiliki pilihan, kredibilitas, serta dampak terhadap media, moral, suporter, dan taktik.
- [x] Suporter dapat terlibat lewat acara akademi terbuka, amal, dan temu penggemar dengan dampak mood/fans serta ledger.

## Fase 5 — PWA, Mobile, Optimasi (Selesai)

- [x] Manifest PWA, service worker Workbox, precache app shell/aset, dan pembaruan otomatis.
- [x] Layout mobile memakai bottom navigation, safe-area inset, target sentuh, overflow guard, dan focus states.
- [x] React secondary views tetap lazy-loaded; vendor React, chart, storage, dan match engine dipisahkan.
- [x] Penyimpanan karier tetap offline-first melalui IndexedDB/Dexie; migrasi save dan ekspor tetap kompatibel.

## Fase 6 — Testing & Dokumentasi (Selesai)

- [x] Cakupan test engine ditambah untuk round-trip save gzip dan pelestarian state delegasi/dewan/suporter lintas simpan-muat.
- [x] Alur browser utama, breakpoint mobile, bottom navigation, dan reload offline diverifikasi.
- [x] Dokumentasi pengguna, arsitektur nyata, dan panduan modding ditambahkan.
- [x] Audit akhir menghapus klaim server/capability palsu serta klaim persentase tak terukur.

## Paket Rencana Berikutnya

### Paket 1 — Kontrol Pertandingan Live (Selesai)

- [x] Pergantian pemain manual.
- [x] Perubahan taktik live untuk sisa pertandingan.
- [x] Team talk live.
- [x] Shortcut Space, S, T, dan Escape.

### Paket 2 — Web Worker Advance Week (Selesai)

- [x] Worker native memproses advance week di luar thread utama.
- [x] Store menerima state dan result pekan dari worker.
- [x] Timeout dan error memiliki fallback sinkron ke advanceWeek.
- [x] Worker dipisahkan sebagai chunk build dan dapat diprecache PWA.

### Paket 3 — Knockout Dua Leg (Selesai)

- [x] Fixture kontinental dan playoff promosi memakai tie dua leg.
- [x] Leg 2 dibalik home/away.
- [x] Pemenang dihitung dari agregat, gol tandang, dan adu penalti.
- [x] UI kompetisi menampilkan label leg dan agregat ketika kedua leg dimainkan.

### Paket 4 — Kualifikasi dan Kompetisi Internasional (Selesai)

- [x] Jadwal kualifikasi regional dijadwalkan tiap musim.
- [x] Caps, gol, cedera tugas internasional, Elo, dan ranking tetap diperbarui.
- [x] Standings kejuaraan internasional tidak tercampur dengan fixture kualifikasi.

### Paket 5 — Manajemen Tim Nasional User (Selesai)

- [x] Tim nasional klub negara manajer ditandai sebagai managed team.
- [x] UI tim nasional menampilkan pemain eligible dan status pemanggilan.
- [x] Pemanggilan atau pelepasan pemain dibatasi maksimal 23 dan disimpan ke state karier.

### Paket 6 — Konsekuensi Dewan dan Pemilik (Selesai)

- [x] Dewan dapat memaksa penjualan pemain ke klub lain dengan ledger dan penurunan kepercayaan.
- [x] Ultimatum aktif setelah kegagalan target berulang, dengan tenggat pemecatan manajer.
- [x] Pemilik menambah atau mengurangi investasi berdasarkan kepercayaan dewan.
- [x] Kepercayaan dewan pulih setelah target kembali tercapai.

## Keterbatasan Diketahui Saat Ini

- Kontinental: 7 grup × 3 tim → 8 besar knockout (juara grup + runner-up terbaik); format dapat disesuaikan dengan jumlah liga.
- Internasional: kualifikasi regional dan round-robin kejuaraan tersedia; format Piala Dunia/turnamen regional yang lebih kompleks masih dapat diperluas.
- Piala domestik dan Piala Super tetap menggunakan knockout satu leg; kontinental dan playoff promosi menggunakan dua leg.
- Timnas belum memiliki staf khusus dan manajemen taktik nasional terpisah; pemanggilan skuad, cedera tugas internasional, kualifikasi, dan ranking sudah tersedia.
- Krisis keuangan memicu embargo, penurunan kepercayaan dewan, penjualan paksa oleh dewan, ultimatum, dan investasi pemilik; pengurangan poin otomatis masih belum tersedia.
- Browser desktop/mobile telah diuji untuk Quick Start, manajemen staf/suporter, transfer, akademi, dan navigasi utama.
- Fase 2: pergantian pemain otomatis tetap tersedia, dengan pergantian manual, perubahan taktik live, team talk live, dan kontrol keyboard (Space, S, T, Escape) di Match Center.
- Fase 2: visual 2D digerakkan keyframe hasil simulasi (bukan engine fisika terpisah); replay tersedia untuk laga yang menyimpan keyframe (terutama laga user).
- Fase 2: advance-week berjalan melalui Web Worker; match live tunggal tetap sinkron dan dapat dipindahkan pada paket optimasi lanjutan.
