# PITCHCOMMAND — MASTER IMPROVEMENT & EXPANSION ROADMAP

**Dokumen:** Daftar perbaikan, penambahan fitur, dan spesifikasi arah pengembangan  
**Produk:** PitchCommand — Web Football Management Simulation  
**Status:** Draft spesifikasi produk dan teknis  
**Acuan:** PRD PitchCommand yang tersedia dan keputusan pemilik produk  
**Prioritas platform saat ini:** Desktop browser  
**Platform sasaran:** Web responsif untuk desktop dan mobile browser  
**Model pertandingan:** Match engine 2D real-time + Instant Result  
**Arah produk:** Kedalaman gabungan Football Manager PC, Football Manager Mobile, dan LigaFoot Manager, tanpa menghapus fitur yang sudah ada di PRD.

---

## 1. Visi produk

PitchCommand harus berkembang menjadi simulasi manajemen sepak bola single-player yang mendalam, konsisten, dan memiliki dunia sepak bola yang terus berjalan. Pengguna berperan sebagai manajer yang mengelola klub, skuad, taktik, latihan, transfer, staf, keuangan, fasilitas, dan hubungan dengan dewan direksi.

Game tidak boleh hanya berupa kumpulan menu. Semua sistem harus saling terhubung dan menghasilkan konsekuensi yang terlihat dalam gameplay. Contohnya, keputusan latihan memengaruhi kebugaran dan perkembangan pemain; taktik memengaruhi perilaku pemain di lapangan; hasil pertandingan memengaruhi moral, reputasi, keuangan, dan kepercayaan dewan.

### Keputusan produk yang sudah ditetapkan

- Kedalaman manajemen: semaksimal mungkin, gabungan pengalaman PC, Mobile, dan LigaFoot Manager.
- Pertandingan: visual 2D real-time, dengan opsi Instant Result.
- Platform: web browser responsif; pengerjaan dan optimasi desktop didahulukan.
- Cakupan: seluruh fitur dalam PRD yang ada harus dipertahankan, lalu diperluas.
- Arsitektur: pertahankan prinsip offline-first dan client-side selama layak, serta jangan mengganti stack tanpa alasan teknis terukur.

## 2. Prinsip wajib pengembangan

1. **Tidak menghapus fitur PRD lama.** Fitur lama dipertahankan dan ditingkatkan. Jika ada perubahan desain atau skema, sediakan migrasi data.
2. **Simulation-first.** Kebenaran dan konsistensi simulasi lebih penting daripada animasi kosmetik.
3. **Satu sumber kebenaran.** Match engine 2D, highlight, commentary, dan Instant Result harus menggunakan hasil dari engine simulasi yang sama.
4. **Dunia sepak bola persisten.** Klub AI, pemain, staf, liga, transfer, dan kompetisi berkembang dari musim ke musim.
5. **Deterministik dan dapat diuji.** Simulasi menggunakan seed dan input yang tercatat agar bug dapat direproduksi.
6. **Desktop-first, responsive-by-design.** Desktop menjadi target UX pertama, tetapi struktur UI dan interaksi tidak boleh menghambat mobile.
7. **Offline-first.** Fitur inti tetap dapat dimainkan tanpa koneksi setelah aplikasi dan database tersedia.
8. **Modding aman.** Option File dan Asset Pack divalidasi; file mod tidak boleh mengeksekusi kode arbitrer.
9. **Tidak pay-to-win.** Tidak ada mekanisme yang memberi keunggulan kompetitif melalui pembayaran.
10. **Hak penggunaan konten.** Nama, logo, foto, kit, dan aset berlisensi harus berasal dari sumber yang sah atau disediakan pengguna melalui mod.

## 3. Peta prioritas

| Prioritas | Makna | Contoh |
|---|---|---|
| P0 — Fondasi | Wajib sebelum fitur lanjutan dapat dipercaya | model data, save system, kalender, engine simulasi |
| P1 — Core gameplay | Siklus manajer harus utuh | skuad, taktik, pertandingan, liga, transfer |
| P2 — Kedalaman | Menambah keputusan dan konsekuensi | staf, latihan, keuangan, dinamika pemain |
| P3 — Dunia hidup | Dunia sepak bola berkembang lintas musim | AI klub, regenerasi, manajer AI, tim nasional |
| P4 — Polish | Kualitas presentasi dan kenyamanan | animasi, audio, tema, shortcut, optimasi |

Prioritas bukan berarti fitur berprioritas rendah dihapus. Ini adalah urutan implementasi dan validasi.

---

# BAGIAN A — FITUR PRODUK DAN GAMEPLAY

## 4. Dashboard / Command Center

- [ ] Dashboard personal yang berubah sesuai kondisi klub dan kalender.
- [ ] Laga berikutnya, hasil terakhir, posisi liga, dan target dewan.
- [ ] Ringkasan kondisi skuad: moral, kebugaran, cedera, suspensi, dan kebugaran pertandingan.
- [ ] Ringkasan keuangan: saldo, anggaran transfer, anggaran gaji, arus kas, dan proyeksi.
- [ ] Berita klub, liga, transfer, dan sepak bola dunia.
- [ ] Inbox terpusat untuk pesan dari pemain, staf, agen, dewan, dan media.
- [ ] Daftar tindakan yang membutuhkan keputusan manajer.
- [ ] Kalender latihan, pertandingan, rapat, dan tenggat transfer.
- [ ] Widget dapat disusun atau disembunyikan oleh pengguna.
- [ ] Pencarian global pemain, klub, staf, liga, dan kompetisi.
- [ ] Riwayat aktivitas dan keputusan terbaru.
- [ ] Notifikasi penting dengan tingkat urgensi.
- [ ] Shortcut untuk squad, tactics, transfers, scouting, training, dan inbox.

## 5. Karier dan pengaturan dunia

- [ ] Pertahankan Career Slots, create/load/rename/delete, import/export save.
- [ ] Mode Single-Club dan Journeyman.
- [ ] Profil manajer: nama, kebangsaan, usia opsional, reputasi, pengalaman, lisensi, dan filosofi.
- [ ] Pemilihan database, patch, dan asset pack sebelum karier.
- [ ] Pemilihan liga playable dan view-only.
- [ ] Pilihan tingkat detail simulasi dan performa.
- [ ] Pengaturan mata uang, tanggal mulai, aturan kompetisi, dan kalender.
- [ ] Opsi tingkat kesulitan dan perilaku AI.
- [ ] Opsi pensiun atau akhir karier manajer.
- [ ] Wizard setup karier yang menjelaskan dampak pilihan.
- [ ] Pemeriksaan kompatibilitas database dan patch sebelum memulai.
- [ ] Ringkasan dunia dan klub sebelum konfirmasi karier.

## 6. Manajemen klub dan identitas

- [ ] Profil klub lengkap, sejarah, reputasi, rival, prestasi, dan identitas.
- [ ] Status profesional, semi-profesional, dan amatir.
- [ ] Filosofi dan visi klub.
- [ ] Target jangka pendek dan jangka panjang.
- [ ] Struktur kepemilikan, pemilik, presiden, direksi, dan direktur olahraga.
- [ ] Board confidence, evaluasi, ultimatum, pemecatan, dan kompensasi.
- [ ] Investasi pemilik dan perubahan kepemilikan.
- [ ] Hubungan dengan suporter dan ekspektasi suporter.
- [ ] Rivalitas dan pertandingan derby.
- [ ] Reputasi nasional dan internasional.
- [ ] Status finansial: sehat, tertekan, utang, insolvensi, atau bangkrut.
- [ ] Hubungan klub dengan komunitas dan akademi.
- [ ] Identitas visual melalui asset pack yang sah.

## 7. Database pemain dan profil mendalam

### 7.1 Identitas dan kontrak

- [ ] Nama, tanggal lahir, usia, kebangsaan, tinggi, berat, dan foto opsional.
- [ ] Posisi utama, posisi alternatif, kaki dominan.
- [ ] Klub, tim nasional, status registrasi, dan status pinjaman.
- [ ] Kontrak, gaji, durasi, bonus, klausul, dan agen.
- [ ] Nilai pasar, harga yang diminta, dan ekspektasi gaji.
- [ ] Riwayat klub, transfer, kontrak, dan penghargaan.

### 7.2 Atribut dan kemampuan

- [ ] Atribut teknis, mental, fisik, dan penjaga gawang.
- [ ] Current Ability dan Potential Ability internal.
- [ ] Role suitability dan familiarity posisi.
- [ ] Konsistensi, big-match temperament, versatility, dan adaptasi.
- [ ] Atribut tersembunyi hanya diketahui melalui scouting atau observasi.
- [ ] Rentang atribut berdasarkan kualitas pengetahuan scout.
- [ ] Perubahan atribut berdasarkan usia, latihan, menit bermain, cedera, dan lingkungan.

### 7.3 Kepribadian dan kondisi

- [ ] Profesionalisme, ambisi, loyalitas, kepemimpinan, temperamen.
- [ ] Moral, kepercayaan diri, kebugaran, sharpness, dan kelelahan.
- [ ] Kepuasan terhadap menit bermain, gaji, peran, dan janji.
- [ ] Hubungan pemain dengan manajer dan rekan setim.
- [ ] Cedera, riwayat medis, risiko cedera, dan pemulihan.
- [ ] Suspensi, kartu, dan catatan disiplin.
- [ ] Performa terkini dan tren performa.
- [ ] Status homegrown dan kelayakan registrasi.

### 7.4 Statistik pemain

- [ ] Statistik per pertandingan, musim, kompetisi, klub, dan tim nasional.
- [ ] Gol, assist, penampilan, menit, kartu, clean sheet.
- [ ] xG, xA, shots, key passes, tackles, interceptions, saves.
- [ ] Rating pertandingan dan player of the match.
- [ ] Grafik perkembangan atribut dan performa.
- [ ] Perbandingan pemain.
- [ ] Rekor dan penghargaan individu.

## 8. Squad management

- [ ] Squad overview dan depth chart per posisi.
- [ ] Starting XI, substitutes, reserves, youth, dan unavailable.
- [ ] Drag-and-drop lineup.
- [ ] Status pemain: fit, injured, suspended, unavailable, unhappy, loan.
- [ ] Squad registration dan eligibility checker.
- [ ] Nomor punggung.
- [ ] Captain, vice-captain, dan hierarchy.
- [ ] Team leaders dan social groups.
- [ ] Player promises dan playing-time pathway.
- [ ] Pemain dapat meminta dijual atau dipinjamkan.
- [ ] Perbandingan pemain dan rekomendasi pengganti.
- [ ] Rotasi skuad dan fatigue management.
- [ ] Daftar pemain yang kontraknya hampir habis.

## 9. Taktik dan strategi

### 9.1 Formasi dan shape

- [ ] Formasi standar dan custom.
- [ ] Posisi berbeda saat in-possession dan out-of-possession.
- [ ] Formasi menyerang, bertahan, dan transisi.
- [ ] Tiga atau lebih tactical presets.
- [ ] Simpan, duplikasi, impor, dan ekspor taktik.
- [ ] Role dan duty per posisi.
- [ ] Role suitability dan familiarity.

### 9.2 Instruksi tim

- [ ] Mentality dari sangat defensif sampai sangat menyerang.
- [ ] Gaya: possession, gegenpress, counter, direct, wing play, dan variasi.
- [ ] Tempo, width, passing directness, dan time wasting.
- [ ] Pressing intensity, trigger press, defensive line, line of engagement.
- [ ] Offside trap, counter-press, regroup.
- [ ] Build-up, goalkeeper distribution, crossing, overlap, underlap.
- [ ] Transisi menyerang dan bertahan.
- [ ] Instruksi sesuai game state dan skor.

### 9.3 Instruksi individu

- [ ] Role, duty, player instructions, marking, pressing.
- [ ] Risiko passing, dribbling, shooting, crossing, dan positioning.
- [ ] Pergerakan tanpa bola dan kebebasan bergerak.
- [ ] Tugas menyerang dan bertahan.
- [ ] Instruksi khusus penjaga gawang.
- [ ] Set-piece taker dan assignment.

### 9.4 Analisis taktik

- [ ] Tactical familiarity.
- [ ] Heatmap dan average position.
- [ ] Passing network dan passing map.
- [ ] Shot map dan xG.
- [ ] Pressing map dan duel.
- [ ] Analisis ruang dan channel.
- [ ] Analisis kelemahan lawan.
- [ ] Rekomendasi assistant manager.
- [ ] Analisis performa taktik dari beberapa pertandingan.

## 10. Match Engine — prioritas gameplay utama

### 10.1 Prinsip simulasi

- [ ] Bangun engine berbasis event dan state pertandingan.
- [ ] Semua mode presentasi mengambil hasil dari simulasi yang sama.
- [ ] Input simulasi mencakup atribut, role, instruksi, taktik lawan, stamina, moral, cuaca, kondisi lapangan, dan konteks pertandingan.
- [ ] Gunakan seeded randomness untuk reproducibility.
- [ ] Pisahkan simulation tick dari rendering tick.
- [ ] Simpan event penting agar pertandingan dapat direplay.
- [ ] Hindari skor yang hanya ditentukan oleh perbandingan rating tim.
- [ ] Pastikan peluang dan hasil aksi mempunyai sebab yang dapat dianalisis.
- [ ] Uji distribusi hasil dan perilaku taktik melalui batch simulation.

### 10.2 Visual 2D real-time

- [ ] Lapangan 2D proporsional.
- [ ] Representasi posisi 22 pemain dan bola.
- [ ] Gerak pemain berdasarkan tujuan taktis dan keadaan permainan.
- [ ] Animasi lari, jalan, sprint, passing, shooting, dribbling, tackling, heading, crossing, dan goalkeeper.
- [ ] Gerak bola dengan lintasan, kecepatan, dan kontrol.
- [ ] Kamera mengikuti bola dengan opsi zoom.
- [ ] Transisi kamera dan replay highlight.
- [ ] Scoreboard, waktu, kartu, pergantian, dan statistik live.
- [ ] Visualisasi formasi dan shape tim.
- [ ] Animasi gol, selebrasi, injury, dan pergantian pemain.
- [ ] Dukungan reduced motion dan pengaturan kualitas visual.
- [ ] Tampilan lapangan dan pemain harus tetap jelas pada resolusi desktop berbeda.

### 10.3 Logika kejadian pertandingan

- [ ] Kick-off, passing, through ball, crossing, dribbling, shooting.
- [ ] Interception, tackle, duel udara, duel fisik, dan clearance.
- [ ] Save, rebound, goalkeeper distribution.
- [ ] Corner, free kick, penalty, throw-in, goal kick.
- [ ] Offside, foul, advantage, kartu kuning, kartu merah.
- [ ] Cedera, pergantian, dan tambahan waktu.
- [ ] Counter attack, build-up, pressing trap, dan turnover.
- [ ] Extra time dan adu penalti jika format kompetisi memerlukan.
- [ ] VAR hanya jika diaktifkan oleh konfigurasi kompetisi.

### 10.4 Kontrol dan mode tontonan

- [ ] Pause dan resume.
- [ ] Kecepatan 1x, 2x, dan 4x.
- [ ] Instant Result.
- [ ] Full Match.
- [ ] Extended Highlights.
- [ ] Key Highlights.
- [ ] Commentary mode.
- [ ] Tactical camera.
- [ ] Kamera dan zoom yang dapat diatur.
- [ ] Pergantian pemain dan perubahan taktik saat pertandingan.
- [ ] Team talk saat jeda dan setelah pertandingan.
- [ ] Kontrol keyboard dan mouse untuk desktop.

### 10.5 AI dan kualitas pertandingan

- [ ] AI positioning dan movement off the ball.
- [ ] AI decision untuk passing, shooting, dribbling, dan pressing.
- [ ] AI defensive shape dan marking.
- [ ] AI goalkeeper.
- [ ] AI adaptasi terhadap ruang, lawan, skor, waktu, dan stamina.
- [ ] Pengaruh atribut dan role pada kualitas keputusan.
- [ ] Pengaruh familiarity dan tactical cohesion.
- [ ] Pengaruh cuaca dan kondisi lapangan.
- [ ] Pengaruh home advantage secara terukur.
- [ ] Tidak ada pola gol atau hasil yang terlalu mudah dieksploitasi.

### 10.6 Laporan pascapertandingan

- [ ] Skor dan timeline kejadian.
- [ ] Statistik tim dan pemain.
- [ ] Player ratings.
- [ ] xG dan shot map.
- [ ] Possession, shots, passes, tackles, saves, fouls, cards.
- [ ] Heatmap dan passing map.
- [ ] Ringkasan taktik.
- [ ] Cedera dan suspensi.
- [ ] Dampak moral, kebugaran, dan kepercayaan dewan.
- [ ] Komentar staf dan media.
- [ ] Simpan replay/event log sesuai kebijakan kapasitas.

## 11. Transfer market dan kontrak

- [ ] Transfer permanen dan free transfer.
- [ ] Loan, loan with option, loan with obligation.
- [ ] Player exchange.
- [ ] Pre-contract dan bosman.
- [ ] Transfer window per negara dan federasi.
- [ ] Deadline day.
- [ ] Negosiasi klub dan agen secara terpisah.
- [ ] Tawaran, counter-offer, penolakan, dan penarikan tawaran.
- [ ] Installments, add-ons, sell-on, buy-back, release clause.
- [ ] Bonus penampilan, gol, clean sheet, trofi, dan loyalitas.
- [ ] Gaji, signing-on fee, agent fee, dan durasi kontrak.
- [ ] Minat pemain dan preferensi klub.
- [ ] Persaingan tawaran dari klub lain.
- [ ] Pemain menolak karena gaji, reputasi, menit bermain, atau lokasi.
- [ ] Pemain dapat meminta transfer.
- [ ] Kontrak hampir habis dan negosiasi perpanjangan.
- [ ] Status transfer-listed dan loan-listed.
- [ ] Riwayat negosiasi dan transfer.

## 12. Scouting dan recruitment

- [ ] Scouting berdasarkan negara, liga, klub, posisi, usia, harga, atribut, dan potensi.
- [ ] Recruitment focus dan shortlist.
- [ ] Scout assignment, durasi, biaya, dan jangkauan.
- [ ] Laporan bertahap dengan tingkat keyakinan.
- [ ] Pengetahuan scout dan fog of war.
- [ ] Scout menilai kemampuan, potensi, karakter, dan kecocokan taktik.
- [ ] Jaringan scouting meningkat melalui staf dan fasilitas.
- [ ] Analisis data pemain dan rekomendasi shortlist.
- [ ] Deteksi pemain undervalued.
- [ ] Scout reports disimpan dalam riwayat.

## 13. Training dan player development

- [ ] Kalender latihan mingguan.
- [ ] Sesi fisik, teknis, taktik, mental, attacking, defending, goalkeeper, dan set pieces.
- [ ] Intensitas dan beban latihan.
- [ ] Individual training focus.
- [ ] Posisi dan role training.
- [ ] Match preparation.
- [ ] Recovery dan rest.
- [ ] Pelatih dan kualitas staf memengaruhi hasil.
- [ ] Latihan memengaruhi atribut, sharpness, cohesion, dan fatigue.
- [ ] Risiko cedera berdasarkan beban dan kondisi.
- [ ] Evaluasi latihan dan laporan perkembangan.
- [ ] Mentoring dan hubungan senior-junior.
- [ ] Perkembangan tidak linear dan dibatasi potensi, usia, waktu bermain, serta lingkungan.

## 14. Youth academy dan regenerasi

- [ ] Youth intake tahunan.
- [ ] Pemain muda dengan usia dan kelayakan sesuai aturan.
- [ ] Youth recruitment, coaching, dan facilities.
- [ ] Potensi dan atribut yang belum diketahui.
- [ ] Kepribadian dan latar belakang pemain muda.
- [ ] Youth contract dan scholarship jika relevan.
- [ ] Jalur promosi ke tim utama.
- [ ] Development plan.
- [ ] Pinjaman pemain muda.
- [ ] Pemain muda dapat berkembang menjadi bintang atau gagal berkembang.
- [ ] Regenerasi pemain baru menjaga dunia tetap hidup.
- [ ] Pensiun pemain dan transisi ke peran staf jika memenuhi syarat.

## 15. Staff management dan delegasi

- [ ] Assistant Manager.
- [ ] Director of Football dan Technical Director.
- [ ] Head of Youth Development.
- [ ] Chief Scout dan Scout.
- [ ] Head Coach dan pelatih spesialis.
- [ ] Fitness Coach, Goalkeeping Coach, Tactical Coach.
- [ ] Medical Staff dan Sports Scientist.
- [ ] Data Analyst.
- [ ] Atribut, reputasi, gaji, kontrak, dan kepribadian staf.
- [ ] Perekrutan, negosiasi, pemecatan, dan kompensasi staf.
- [ ] Struktur staf dan batas jumlah staf.
- [ ] Delegasi transfer, latihan, konferensi pers, dan pengembangan pemain.
- [ ] Rekomendasi staf berdasarkan kompetensi.
- [ ] Interaksi dan konflik staf.

## 16. Keuangan dan bisnis klub

- [ ] Saldo dan cash flow.
- [ ] Transfer budget dan wage budget.
- [ ] Pendapatan tiket dan harga tiket.
- [ ] Merchandise dan komersial.
- [ ] Sponsor utama dan sponsor tambahan.
- [ ] Hak siar dan hadiah kompetisi.
- [ ] Matchday revenue.
- [ ] Gaji pemain dan staf.
- [ ] Biaya transfer, cicilan, bonus, dan agent fees.
- [ ] Pajak atau biaya regulasi jika dikonfigurasi.
- [ ] Pinjaman, bunga, utang, dan kewajiban.
- [ ] Proyeksi arus kas dan financial forecast.
- [ ] Anggaran yang ditetapkan direksi.
- [ ] Financial Fair Play atau regulasi keberlanjutan finansial.
- [ ] Krisis keuangan, penjualan paksa, embargo, dan kebangkrutan.
- [ ] Laporan bulanan, tahunan, dan ledger transaksi.
- [ ] Semua perubahan keuangan tercatat sebagai transaksi audit.

## 17. Stadion dan fasilitas

- [ ] Kapasitas dan kondisi stadion.
- [ ] Kondisi lapangan dan kualitas rumput.
- [ ] Penerangan, atap, tempat duduk, VIP, dan fasilitas penonton.
- [ ] Pusat latihan.
- [ ] Akademi.
- [ ] Pusat medis.
- [ ] Jaringan scouting.
- [ ] Pembangunan dan peningkatan fasilitas.
- [ ] Renovasi dan ekspansi stadion.
- [ ] Stadion baru.
- [ ] Sewa stadion alternatif saat pembangunan.
- [ ] Attendance dipengaruhi performa, reputasi, harga tiket, cuaca, dan rivalitas.
- [ ] Atmosfer dan keuntungan kandang.
- [ ] Dampak fasilitas terhadap pendapatan dan perkembangan pemain.

## 18. Kompetisi, liga, dan kalender

- [ ] Pertahankan konfigurasi rules berbasis JSON.
- [ ] Liga domestik dan divisi bertingkat.
- [ ] Promosi, degradasi, dan play-off.
- [ ] Piala domestik dan super cup.
- [ ] Kompetisi kontinental.
- [ ] Kompetisi internasional dan tim nasional.
- [ ] Format round-robin, grup, knockout, dan dua leg.
- [ ] Agregat, extra time, dan adu penalti.
- [ ] Aturan gol tandang bila berlaku.
- [ ] Registrasi skuad, pemain asing, homegrown, U-21/U-23.
- [ ] Kalender per federasi dan musim.
- [ ] Penjadwalan ulang dan benturan jadwal.
- [ ] Koefisien liga dan ranking klub.
- [ ] Hadiah uang dan distribusi pendapatan.
- [ ] Tie-breaker klasemen yang dapat dikonfigurasi.
- [ ] Validasi konfigurasi kompetisi sebelum karier dimulai.

## 19. Tim nasional dan sepak bola internasional

- [ ] Tim nasional senior dan kelompok umur.
- [ ] Pemanggilan dan pemilihan skuad.
- [ ] Kualifikasi Piala Dunia dan turnamen regional.
- [ ] Pertandingan persahabatan.
- [ ] Kalender internasional.
- [ ] Ranking tim nasional.
- [ ] Statistik pemain internasional.
- [ ] Cedera saat tugas internasional.
- [ ] Manajer tim nasional dan staf.
- [ ] Penunjukan, kontrak, dan pemecatan manajer nasional.
- [ ] Pemain dapat memiliki pilihan atau kelayakan kewarganegaraan sesuai aturan data.

## 20. Media, berita, dan interaksi

- [ ] Berita klub, liga, transfer, cedera, dan kompetisi.
- [ ] Rumor transfer dengan tingkat kredibilitas.
- [ ] Inbox dan notifikasi terfilter.
- [ ] Konferensi pers sebelum dan sesudah pertandingan.
- [ ] Wawancara dan pertanyaan wartawan.
- [ ] Jawaban manajer dengan dampak yang konsisten.
- [ ] Hubungan media.
- [ ] Pengaruh berita dan komentar terhadap moral atau tekanan.
- [ ] Berita rival dan perkembangan dunia.
- [ ] Template narasi yang bervariasi dan tidak repetitif.
- [ ] Semua berita harus didasarkan pada kejadian simulasi, bukan dibuat tanpa sebab.

## 21. Manajer dan perjalanan karier

- [ ] Profil, reputasi, pengalaman, lisensi, dan filosofi manajer.
- [ ] Melamar pekerjaan dan wawancara.
- [ ] Tawaran pekerjaan dan negosiasi kontrak.
- [ ] Pindah klub, mengundurkan diri, dan dipecat.
- [ ] Kompensasi dan masa menganggur.
- [ ] Reputasi berkembang berdasarkan hasil dan prestasi.
- [ ] Target dan evaluasi karier.
- [ ] Riwayat klub dan trofi.
- [ ] Hall of Fame.
- [ ] Pensiun manajer.
- [ ] Mode Journeyman dengan lowongan pekerjaan dan AI manager.

## 22. AI dunia sepak bola

- [ ] Setiap klub AI memiliki tujuan, reputasi, kondisi finansial, filosofi, dan kebutuhan skuad.
- [ ] AI melakukan transfer, kontrak, scouting, loan, dan penjualan.
- [ ] AI mengatur taktik, lineup, rotasi, dan latihan.
- [ ] AI merekrut dan memecat staf serta manajer.
- [ ] AI mengembangkan pemain muda.
- [ ] AI merespons performa, cedera, jadwal, dan target.
- [ ] AI dapat mengalami krisis, kebangkitan, degradasi, dan kebangkrutan.
- [ ] AI mempertimbangkan anggaran dan aturan registrasi.
- [ ] Pemain AI memiliki preferensi, ambisi, dan kepuasan.
- [ ] Transfer AI harus masuk akal dan dapat diaudit.
- [ ] AI tidak boleh mengakses informasi tersembunyi yang tidak tersedia secara logis.
- [ ] Tingkat kecerdasan dan biaya komputasi dapat disesuaikan.

## 23. Dinamika dan kejadian dunia

- [ ] Derby dan rivalitas.
- [ ] Tekanan suporter dan media.
- [ ] Konflik ruang ganti.
- [ ] Perubahan performa dan momentum.
- [ ] Cuaca dan kondisi lapangan.
- [ ] Jadwal padat dan kelelahan perjalanan.
- [ ] Cedera jangka pendek dan panjang.
- [ ] Suspensi dan larangan transfer.
- [ ] Kejutan klub promosi.
- [ ] Perubahan reputasi klub dan liga.
- [ ] Manajer berpindah klub.
- [ ] Pemain menjadi bintang, menurun, dan pensiun.
- [ ] Perubahan generasi dan keseimbangan kekuatan sepak bola.
- [ ] Kejadian dinamis harus memiliki aturan dan peluang yang dapat diuji.

## 24. Statistik, sejarah, dan penghargaan

- [ ] Klasemen musim berjalan dan arsip musim.
- [ ] Top scorer, assist, clean sheet, dan player ratings.
- [ ] Team of the Season.
- [ ] Golden Boot, Player of the Year, Manager of the Year.
- [ ] Rekor klub, liga, dan kompetisi.
- [ ] Head-to-head.
- [ ] Statistik pertandingan dan pemain.
- [ ] Sejarah transfer dan kontrak.
- [ ] Sejarah juara dan manajer.
- [ ] Ranking klub dan manajer.
- [ ] Hall of Fame.
- [ ] Career timeline.
- [ ] Arsip berita dan event penting.

## 25. Option File, MOD Manager, dan editor

- [ ] Pertahankan Base Database, Delta Patch, dan Visual Asset Pack.
- [ ] Import/export database.
- [ ] Editor pemain, klub, liga, kompetisi, staf, dan stadion.
- [ ] Editor aturan kompetisi.
- [ ] Player face, club crest, kit, flag, dan competition assets.
- [ ] Validasi schema dan ukuran file.
- [ ] Canonical ID permanen.
- [ ] Deteksi duplikasi dan konflik ID.
- [ ] Urutan prioritas patch.
- [ ] Compatibility report.
- [ ] Rollback dan disable patch.
- [ ] Preview perubahan sebelum diterapkan.
- [ ] Versioning dan changelog.
- [ ] Tidak menjalankan JavaScript atau kode executable dari mod.
- [ ] Asset hanya menggunakan format yang diizinkan dan divalidasi.

---

# BAGIAN B — UI/UX DAN PRESENTASI

## 26. Desktop-first interface

- [ ] Sidebar desktop yang konsisten.
- [ ] Navigation hierarchy yang jelas.
- [ ] Dashboard multi-panel.
- [ ] Squad table dengan sorting, filter, grouping, dan column selection.
- [ ] Player profile dengan tab Overview, Attributes, Stats, Contract, History, Development.
- [ ] Tactical board dengan drag-and-drop.
- [ ] Match center dan live match view.
- [ ] Transfer center dan scouting center.
- [ ] Finance dashboard dan grafik.
- [ ] Inbox dengan filter dan kategori.
- [ ] Global search dengan keyboard shortcut.
- [ ] Breadcrumb dan quick navigation.
- [ ] Panel detail yang dapat dibuka tanpa kehilangan konteks.
- [ ] Konfirmasi untuk tindakan destruktif.
- [ ] Empty, loading, error, dan success states yang konsisten.

## 27. Responsif untuk mobile

- [ ] Layout berubah berdasarkan breakpoint.
- [ ] Sidebar berubah menjadi drawer atau bottom navigation.
- [ ] Tabel berubah menjadi daftar/card tanpa kehilangan informasi penting.
- [ ] Tactical board mendukung touch.
- [ ] Match controls nyaman untuk layar sentuh.
- [ ] Tidak ada overflow horizontal yang tidak disengaja.
- [ ] Dialog dan popover cocok untuk viewport kecil.
- [ ] Navigasi inti maksimal beberapa interaksi.
- [ ] Uji resolusi mulai 360px.
- [ ] Optimasi performa untuk perangkat mobile kelas menengah.

## 28. Visual, audio, dan aksesibilitas

- [ ] Dark mode dan light mode.
- [ ] Design tokens dan komponen UI konsisten.
- [ ] Tipografi dan angka statistik mudah dibaca.
- [ ] Grafik, badge, bendera, logo, dan foto dari asset pack.
- [ ] Animasi transisi seperlunya.
- [ ] Sound effects opsional dan dapat dimatikan.
- [ ] Reduced motion.
- [ ] Kontras dan aksesibilitas WCAG 2.1 AA.
- [ ] Navigasi keyboard.
- [ ] Tooltip untuk istilah taktik dan statistik.
- [ ] Bahasa antarmuka dapat diperluas, dengan Bahasa Indonesia sebagai bahasa awal jika dipilih.

---

# BAGIAN C — ARSITEKTUR DAN DATA

## 29. Arsitektur teknis

Pertahankan stack PRD selama evaluasi membuktikan stack masih memadai:

- Frontend: React, TypeScript, Vite.
- UI: Tailwind CSS, Radix/shadcn atau komponen setara.
- State: Zustand.
- Database lokal: IndexedDB/Dexie.
- Komputasi: Web Workers dan Comlink.
- Validasi: Zod.
- Visual pertandingan: Canvas 2D atau renderer yang terukur.
- PWA/offline: service worker dan cache strategy.
- Testing: Vitest dan Playwright.

### Batas tanggung jawab modul

- [ ] UI hanya mengelola presentasi dan input.
- [ ] Domain layer mengelola aturan bisnis.
- [ ] Simulation engine mengelola waktu dan hasil simulasi.
- [ ] Match engine mengelola state dan event pertandingan.
- [ ] AI engine mengelola keputusan klub, pemain, dan staf.
- [ ] Persistence layer mengelola transaksi dan penyimpanan.
- [ ] Data import layer mengelola Option File dan validasi.
- [ ] Rendering layer menampilkan simulasi tanpa mengubah hasilnya.

### Modul engine yang disarankan

1. Career Engine.
2. World Calendar Engine.
3. Competition Engine.
4. Match Engine.
5. Tactical Engine.
6. Player Development Engine.
7. Training Engine.
8. Transfer Engine.
9. Scouting Engine.
10. Contract Engine.
11. Finance Engine.
12. Club AI Engine.
13. Manager AI Engine.
14. News and Event Engine.
15. Save and Migration Engine.

## 30. Pengembangan skema database

Pertahankan seluruh entitas PRD yang sudah ada: careers, leagues, clubs, players, contracts, staff, facilities, tactics, matches, transfers, dan finance_ledger.

Tambahkan atau pecah entitas secara terstruktur untuk mendukung:

- [ ] Player attributes, traits, hidden attributes, and development history.
- [ ] Player injuries, suspensions, appearances, and statistics.
- [ ] Player relationships, promises, happiness, and social groups.
- [ ] Staff attributes, contracts, and assignments.
- [ ] Competition seasons, stages, groups, fixtures, standings, and rules.
- [ ] Match events, match statistics, lineups, substitutions, and replay data.
- [ ] Tactical presets, roles, instructions, and familiarity.
- [ ] Training schedules, sessions, workloads, and reports.
- [ ] Scouting assignments, reports, and knowledge.
- [ ] Transfer offers, negotiations, clauses, and agent records.
- [ ] Sponsors, revenue streams, debt, loans, and financial forecasts.
- [ ] Stadiums, attendance, and facility upgrades.
- [ ] Board objectives, confidence history, and manager jobs.
- [ ] News, inbox messages, and world events.
- [ ] National teams, call-ups, and international records.
- [ ] Awards, records, rankings, and season archives.
- [ ] AI decision logs where useful for debugging.

Gunakan canonical ID yang stabil untuk entitas database dasar. Gunakan foreign key atau referensi yang tervalidasi, indeks untuk query penting, dan histori untuk data yang berubah sepanjang waktu.

## 31. Save system dan integritas data

- [ ] Pertahankan save `.json.gz` dan career slots dari PRD.
- [ ] Schema version dan database version.
- [ ] Migrasi berurutan dan dapat diuji.
- [ ] Backup sebelum migrasi.
- [ ] Auto-save pada checkpoint yang aman.
- [ ] Ekspor manual dan impor manual.
- [ ] Validasi checksum atau integritas file.
- [ ] Pemulihan setelah save gagal.
- [ ] Transaksi atomik untuk operasi penting.
- [ ] Deteksi save korup dan pesan pemulihan.
- [ ] Optimasi histori agar ukuran save terkendali.
- [ ] Jangan menyimpan data turunan yang dapat dihitung ulang kecuali ada alasan performa.
- [ ] Pengguna dapat menghapus slot karier dengan konfirmasi jelas.

## 32. Performa dan skalabilitas

Target awal PRD dipertahankan sebagai target pengujian, bukan jaminan sebelum benchmark:

- [ ] Advance week P95 di bawah 500 ms pada skenario benchmark PRD.
- [ ] Pencarian 50.000+ pemain di bawah 200 ms.
- [ ] Inisialisasi karier di bawah 4 detik.
- [ ] Memori tab setelah 3 musim ditargetkan di bawah 350–400 MB.
- [ ] Bundle awal di bawah 500 KB gzip bila realistis.
- [ ] FCP di bawah 1,5 detik pada skenario uji PRD.
- [ ] Match rendering minimal 30 FPS, target 60 FPS.
- [ ] Database terkompresi ditargetkan di bawah 15 MB jika konten memungkinkan.
- [ ] Import/export failure di bawah 0,5%.
- [ ] Virtualized tables untuk daftar besar.
- [ ] Lazy loading modul dan asset.
- [ ] Worker untuk simulasi berat.
- [ ] Profiling memori dan CPU.
- [ ] Simulasi liga view-only menggunakan tingkat detail yang lebih hemat.
- [ ] Pengaturan kualitas visual untuk perangkat berbeda.

## 33. Keamanan dan privasi

- [ ] Validasi semua file impor.
- [ ] Batasi ukuran file dan dimensi asset.
- [ ] Tolak format yang tidak didukung.
- [ ] Tidak mengeksekusi kode dari mod.
- [ ] CSP ketat tanpa eval.
- [ ] Sanitasi teks dari file impor.
- [ ] Isolasi data antar-career.
- [ ] Tidak mengirim data karier ke server tanpa persetujuan eksplisit.
- [ ] Jelaskan batasan penyimpanan browser dan risiko penghapusan data situs.
- [ ] Sediakan export backup yang mudah ditemukan.

---

# BAGIAN D — IMPLEMENTASI DAN QUALITY GATES

## 34. Fase implementasi

### Fase 0 — Audit dan stabilisasi fondasi

- [ ] Audit repository dan implementasi aktual.
- [ ] Cocokkan fitur aktual dengan PRD.
- [ ] Buat inventory halaman, komponen, store, worker, schema, dan engine.
- [ ] Identifikasi fitur yang hanya berupa UI/mock dan fitur yang benar-benar bekerja.
- [ ] Catat bug, duplikasi logika, dan debt arsitektur.
- [ ] Pastikan semua fitur lama tetap terdaftar.
- [ ] Buat baseline benchmark dan test suite.
- [ ] Tetapkan definisi selesai untuk setiap modul.

**Hasil wajib:** audit gap, peta dependensi, backlog, dan rencana migrasi.

### Fase 1 — Core career dan football world

- [ ] Career setup dan save system.
- [ ] Model pemain, klub, liga, dan kompetisi.
- [ ] Kalender dunia.
- [ ] Fixture generation dan standings.
- [ ] Squad management.
- [ ] Taktik dan lineup.
- [ ] Dashboard dan inbox dasar.
- [ ] Kompetisi dapat menyelesaikan musim secara konsisten.

**Gate:** satu karier dapat berjalan satu musim penuh tanpa korupsi data atau inkonsistensi klasemen.

### Fase 2 — Match engine

- [ ] Model state pertandingan.
- [ ] Event model.
- [ ] Simulasi aksi dan keputusan pemain.
- [ ] Tactical influence.
- [ ] 2D real-time renderer.
- [ ] Pause/speed controls.
- [ ] Instant Result.
- [ ] Match report dan statistik.
- [ ] Replay/event log.
- [ ] Batch simulation dan balance testing.

**Gate:** hasil Instant Result dan pertandingan visual berasal dari engine yang sama; hasil dan statistik konsisten.

### Fase 3 — Transfer, scouting, kontrak, dan latihan

- [ ] Transfer negotiation.
- [ ] Contract negotiation.
- [ ] Scouting.
- [ ] Training.
- [ ] Player development.
- [ ] Injury dan fatigue.
- [ ] Youth academy.

**Gate:** perpindahan pemain, kontrak, perkembangan, dan keuangan tercatat konsisten.

### Fase 4 — Klub, staf, dan ekonomi

- [ ] Staff management.
- [ ] Delegation.
- [ ] Finance ledger.
- [ ] Sponsor dan pendapatan.
- [ ] Stadium dan facilities.
- [ ] Board confidence dan objectives.
- [ ] Media dan player dynamics.

**Gate:** keputusan manajer menghasilkan dampak ekonomi dan organisasi yang dapat dijelaskan.

### Fase 5 — Dunia AI dan internasional

- [ ] AI club recruitment.
- [ ] AI manager jobs.
- [ ] AI tactics dan squad management.
- [ ] National teams.
- [ ] International competitions.
- [ ] Dynamic world events.
- [ ] Regenerasi pemain dan pensiun.
- [ ] Multi-season balancing.

**Gate:** dunia tetap berkembang secara masuk akal dalam simulasi minimal 10 musim.

### Fase 6 — Polish dan platform

- [ ] Desktop UX final.
- [ ] Mobile responsive.
- [ ] Accessibility.
- [ ] Audio dan visual polish.
- [ ] PWA/offline.
- [ ] Optimasi bundle, CPU, dan memori.
- [ ] Regression testing.
- [ ] Import/export compatibility.
- [ ] Documentation dan release checklist.

**Gate:** aplikasi stabil di browser desktop sasaran dan tetap usable pada mobile browser.

## 35. Test plan dan acceptance criteria

### Simulation tests

- [ ] Hasil pertandingan valid dan tidak menghasilkan skor/kejadian mustahil.
- [ ] Distribusi gol, hasil, kartu, cedera, dan statistik diuji dalam ribuan simulasi.
- [ ] Formasi dan instruksi menghasilkan perbedaan perilaku yang terukur.
- [ ] Tidak ada taktik dominan yang tidak realistis akibat exploit.
- [ ] Jadwal, klasemen, promosi, degradasi, dan tie-breaker sesuai aturan.
- [ ] Transfer tidak melanggar aturan registrasi dan kontrak.
- [ ] Keuangan seimbang dengan ledger.
- [ ] Player aging, development, dan retirement berjalan konsisten.
- [ ] AI tidak membuat keputusan di luar anggaran atau aturan tanpa alasan yang ditentukan.

### Data tests

- [ ] Canonical ID unik.
- [ ] Relasi pemain-klub-kontrak valid.
- [ ] Import patch tidak merusak career aktif.
- [ ] Migrasi save lama berhasil.
- [ ] Ekspor lalu impor menghasilkan state yang sama.
- [ ] Data historis tidak hilang setelah pergantian musim.

### UI tests

- [ ] Alur create career.
- [ ] Load, save, export, import.
- [ ] Squad dan tactics.
- [ ] Match controls.
- [ ] Transfer negotiation.
- [ ] Search, filter, dan sorting.
- [ ] Desktop viewport utama.
- [ ] Mobile viewport 360px dan lebih besar.
- [ ] Keyboard navigation dan accessibility.

### Performance tests

- [ ] Benchmark database 30.000–60.000+ pemain.
- [ ] Benchmark 1–15 playable leagues dan 50–100+ total leagues sesuai skenario PRD.
- [ ] Simulasi advance week dan full season.
- [ ] Memory leak test lintas musim.
- [ ] Render FPS pada match engine.
- [ ] Save/load pada career besar.
- [ ] Stress test AI clubs.

## 36. Definisi produk dianggap matang

PitchCommand tidak dianggap selesai hanya karena semua halaman sudah tersedia. Modul dinyatakan selesai jika:

1. UI terhubung ke data persisten.
2. Aksi pengguna benar-benar mengubah state game.
3. Dampaknya tercermin pada modul terkait.
4. AI dapat menggunakan sistem yang sama.
5. Ada test untuk alur normal dan edge case.
6. Data tetap valid setelah save/load.
7. Performa memenuhi target benchmark yang disepakati.
8. Tidak merusak fitur PRD atau career lama.

---

# BAGIAN E — ATURAN PENGEMBANGAN UNTUK AI CODING AGENT / DEVELOPER

## 37. Instruksi implementasi

- Jangan membangun ulang aplikasi dari nol sebelum audit repository.
- Jangan menghapus fitur lama atau mengganti nama field/ID tanpa migrasi.
- Jangan membuat tombol atau menu palsu yang tidak memiliki fungsi.
- Jangan menggunakan data hardcoded sebagai pengganti sistem simulasi permanen.
- Jangan membuat skor pertandingan dengan random sederhana atau rating-only formula.
- Jangan membuat Instant Result menggunakan logika berbeda dari match engine.
- Jangan mengembangkan UI sebelum kontrak data dan alur domain terkait jelas.
- Jangan menggabungkan seluruh simulasi dalam komponen React.
- Jangan menjalankan simulasi berat pada main thread.
- Jangan menambah kompleksitas database tanpa indeks dan strategi query.
- Setiap fitur baru harus memiliki acceptance criteria dan test.
- Setiap fase harus menghasilkan build yang bisa dimainkan.
- Gunakan feature flags untuk fitur besar yang belum stabil.
- Dokumentasikan perubahan schema, balancing, dan perilaku AI.
- Pertahankan offline-first dan privasi lokal sebagai prinsip utama.
- Prioritaskan konsistensi gameplay di atas kuantitas menu.

## 38. Hal yang tidak boleh dianggap sebagai implementasi selesai

- Halaman statis tanpa data persisten.
- Tombol yang hanya menampilkan toast.
- Transfer yang tidak mengubah kepemilikan pemain dan keuangan.
- Training yang tidak memengaruhi atribut atau kondisi.
- Taktik yang tidak memengaruhi perilaku match engine.
- Statistik yang tidak dihitung dari event pertandingan.
- AI klub yang hanya memilih pemain secara acak.
- Kompetisi yang tidak mematuhi rules.
- Save yang tidak menyimpan seluruh state penting.
- Animasi pemain yang tidak merepresentasikan event simulasi.

---

## 39. Ringkasan target akhir

| Area | Target |
|---|---|
| Platform | Desktop-first web, responsive mobile |
| Mode karier | Single-Club dan Journeyman |
| Database | 30.000–60.000+ pemain |
| Dunia liga | 50–100+ liga, 1–15 playable sesuai konfigurasi |
| Match engine | 2D real-time + Instant Result |
| Taktik | Formasi, role, duty, instruksi tim dan individu |
| Transfer | Negosiasi multi-tahap dan klausul |
| Scouting | Fog of war dan laporan bertahap |
| Development | Training, aging, potential, youth intake |
| AI | Klub, manajer, pemain, dan staf |
| Kompetisi | Domestik, kontinental, internasional |
| Klub | Direksi, keuangan, stadion, fasilitas, suporter |
| Karier | Multi-season dan riwayat jangka panjang |
| Modding | Database, patch, asset pack, editor |
| Penyimpanan | IndexedDB dan `.json.gz` |
| Offline | Offline-first |
| Kualitas | Automated tests, simulation balance, performance tests |

## 40. Catatan akhir

Dokumen ini adalah master backlog dan target produk, bukan klaim bahwa seluruh fitur sudah tersedia. Implementasi harus dimulai dengan audit kode dan pemetaan kondisi aktual PitchCommand terhadap PRD. Setelah gap diketahui, pekerjaan dilakukan bertahap tanpa menghilangkan kemampuan yang sudah berjalan.

**Prinsip paling penting:** bangun simulasi sepak bola yang benar-benar saling terhubung. Tampilan premium harus menjadi representasi dari sistem gameplay yang nyata, bukan pengganti sistem tersebut.
