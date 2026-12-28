# PRD — Project Requirements Document

## 1. Overview
Aplikasi ini adalah game simulasi manajer sepak bola berbasis web (nama produk: TBD) yang **single-player** dan **offline-first**, tanpa pertandingan online. Masalah utama yang ingin diselesaikan adalah pilihan yang timpang bagi penggemar game manajer: game PC menuntut instalasi besar dan spesifikasi tinggi, sedangkan game web/mobile ringan kerap dangkal, penuh iklan, atau *pay-to-win*.

Tujuan utama aplikasi adalah menyediakan platform yang ringan namun mendalam bagi **Manajer (pemain tunggal)** untuk mengelola taktik, transfer, keuangan, fasilitas, dan akademi klub dalam ekosistem liga global berskala 30.000–60.000+ pemain, dengan biaya operasional **$0/bulan**.

Aplikasi memakai pendekatan **Clean Core + Option File**: bawaan aplikasi hanya memuat struktur dan aturan liga dengan nama generik, sedangkan data pemain/klub asli, *patch* transfer, dan aset visual diimpor secara opsional oleh pengguna.

Target keberhasilan awal (asumsi):
- Minimal 70% sesi karier baru menyelesaikan laga resmi pertama.
- Minimal 25% pemain yang memulai karier menyelesaikan 1 musim penuh dalam 14 hari pertama.
- Stabil dimainkan minimal 5 musim berturut-turut.

## 2. Requirements
Berikut adalah persyaratan tingkat tinggi untuk pengembangan sistem:
- **Aksesibilitas:** Aplikasi harus dapat diakses melalui Web Browser desktop dan mobile (layar mulai 360px), dapat dipasang sebagai PWA, dan berjalan penuh tanpa internet setelah kunjungan pertama serta pemuatan database.
- **Pengguna:** Sistem dirancang untuk satu pemain per perangkat, tanpa login dan tanpa akun. Persona utama adalah pemain usia 18–35 tahun dengan laptop RAM 8 GB, dan persona sekunder adalah kreator *Option File* komunitas.
- **Data Input:** Database pemain/klub diimpor lewat file JSON (*Base Database*, *Delta Patch*, *Asset Pack*) dan dapat diubah lewat editor internal.
- **Spesifisitas Data:** Setiap liga, klub, stadion, staf, dan pemain wajib memiliki ID permanen (*canonical ID*) agar pembaruan data tidak merusak riwayat karier.
- **Penyimpanan:** Seluruh data disimpan lokal di browser (maksimal 5 slot karier) dan dapat diekspor/diimpor sebagai file `.json.gz`.
- **Notifikasi:** Peringatan risiko kebangkrutan, penyimpanan penuh, dan pengingat *backup* tiap akhir musim cukup ditampilkan secara visual di dalam aplikasi.
- **Di Luar Cakupan:** Multiplayer/online, backend server dan *cloud save*, data atau logo berhak cipta bawaan, mesin 3D, iklan, pembayaran, dan narasi berbasis LLM.

## 3. Core Features
Fitur-fitur kunci yang harus ada dalam versi pertama (MVP):

1.  **Dasbor Utama (Command Center)**
    - Laga berikutnya, posisi klasemen, target dewan, ringkasan keuangan, dan moral skuad.
    - **Panel Berita & Aksi Mendesak:** Kotak masuk berita berbasis template dan hal yang perlu segera diputuskan.
2.  **Manajemen Karier & Database**
    - Buat, muat, ganti nama, dan hapus slot karier.
    - Pilih mode *Single-Club* atau *Journeyman*, lalu tentukan liga **Playable** (1–15) dan **View-Only** (total hingga 50–100+ liga).
    - Impor *Option File*, *Delta Patch* transfer, dan *Visual Asset Pack*, termasuk mode ringan **Text/SVG Crest Only**.
3.  **Taktik & Pertandingan**
    - Susun 11 pemain inti, cadangan, formasi, instruksi tim, peran pemain, dan maksimal 3 *preset* taktik.
    - Simulasi 2D atau komentar teks dengan kecepatan `1x`, `2x`, `4x`, dan *Instant*, serta jeda untuk pergantian pemain.
    - Hasil deterministik berdasarkan *random seed*.
4.  **Transfer & Scouting**
    - Pencarian global 30.000–60.000+ pemain.
    - Atribut tampil sebagai rentang estimasi sebelum laporan *scout* selesai.
    - Negosiasi dua tahap (klub pemilik, lalu agen), peminjaman, dan jendela transfer per federasi.
5.  **Keuangan & Fasilitas**
    - Arus kas, plafon gaji/transfer, sponsor, harga tiket, dan *merchandising*.
    - Peningkatan bertahap 5 infrastruktur: Stadion, Pusat Latihan, Akademi, Pusat Medis, dan Jaringan Scouting.
6.  **Latihan, Akademi & Staf**
    - Fokus latihan tim/individu, perkembangan atribut, kelelahan, cedera, dan suspensi.
    - *Youth intake* tahunan (usia 15–17) dan pensiun pemain.
    - Perekrutan staf serta delegasi tugas rutin.
7.  **Aturan Kompetisi Dunia Nyata**
    - Aturan liga dibaca dari konfigurasi JSON: promosi/degradasi, *play-off*, piala, turnamen kontinental, dan koefisien.
    - Aturan pendaftaran skuad: batas pemain asing, *homegrown*, slot U-21/U-23, dan regulasi finansial.
8.  **Dewan & Riwayat Karier**
    - Nilai *Board Confidence* (0–100) dengan risiko pemecatan.
    - Evaluasi akhir musim, klasemen, dan riwayat transaksi.

## 4. User Flow
Alur kerja sederhana bagi Manajer saat menggunakan aplikasi:

1.  **Layar Awal:** Manajer memilih "Lanjutkan Karier", "Karier Baru", atau "Option File & MOD Manager" tanpa login.
2.  **Setup Dunia & Klub:** Untuk karier baru, Manajer memilih database, menentukan liga *Playable*/*View-Only*, mengisi identitas, dan memilih klub.
3.  **Monitoring:** Manajer melihat Dasbor untuk mengecek laga berikutnya, target dewan, keuangan, dan berita.
4.  **Siklus Mingguan:**
    - Mengatur taktik dan latihan.
    - Melakukan scouting atau transfer.
    - Mengelola sponsor dan fasilitas.
    - Menekan tombol "Lanjut" untuk memajukan pekan.
5.  **Hari Pertandingan:** Manajer menonton simulasi 2D atau memilih *Instant*, lalu membaca laporan pasca-laga.
6.  **Tutup Musim:** Sistem memproses evaluasi dewan, promosi/degradasi, hadiah, *youth intake*, pensiun, dan sponsor baru, lalu mengingatkan untuk ekspor *backup*.
7.  **Verifikasi:** Sistem otomatis menyimpan status karier ke penyimpanan lokal.

## 5. Architecture
Berikut adalah gambaran arsitektur sistem dan aliran data secara teknis namun sederhana. Seluruh proses berjalan di browser tanpa server.

```mermaid
sequenceDiagram
    participant User as Manajer (Browser)
    participant UI as Frontend (React)
    participant Worker as Simulation Engine (Web Worker)
    participant DB as Database (IndexedDB)

    Note over User, DB: Proses Memajukan Pekan (Tombol Lanjut)

    User->>UI: Klik "Lanjut"
    UI->>Worker: Kirim perintah Advance Week
    Worker->>DB: Ambil data karier yang dibutuhkan
    DB-->>Worker: Data liga, klub, pemain
    Worker->>Worker: Simulasi laga, transfer AI, latihan, keuangan
    Worker->>DB: Simpan hasil pekan
    DB-->>Worker: Konfirmasi sukses
    Worker-->>UI: Kirim ringkasan hasil (terpaginasi)
    UI-->>User: Tampilkan hasil dan perbarui Dasbor
```

## 6. Database Schema

Berikut adalah Entity Relationship Diagram (ERD) yang menggambarkan struktur database utama:

```mermaid
erDiagram
    careers {
        int id PK
        string name
        string manager_name
        string mode
        date current_date
        string database_version
        int schema_version
        datetime created_at
        datetime updated_at
    }

    leagues {
        int id PK
        int career_id FK
        string canonical_id
        string name
        string country
        string sim_mode
        json rules
    }

    clubs {
        int id PK
        int career_id FK
        int league_id FK
        string canonical_id
        string name
        int balance
        int transfer_budget
        int wage_budget
        int board_confidence
        int stadium_capacity
    }

    players {
        int id PK
        int career_id FK
        int club_id FK
        string canonical_id
        string name
        string position
        date birth_date
        json attributes
        int potential
        int fitness
        int morale
        int market_value
    }

    contracts {
        int id PK
        int player_id FK
        int club_id FK
        int wage
        date start_date
        date end_date
        int release_clause
    }

    staff {
        int id PK
        int club_id FK
        string canonical_id
        string name
        string role
        int rating
    }

    facilities {
        int id PK
        int club_id FK
        string type
        int level
        date upgrade_finish_date
    }

    tactics {
        int id PK
        int club_id FK
        string name
        string formation
        json lineup
        json instructions
    }

    matches {
        int id PK
        int league_id FK
        int home_club_id FK
        int away_club_id FK
        date match_date
        int seed
        int home_score
        int away_score
        json events
    }

    transfers {
        int id PK
        int player_id FK
        int from_club_id FK
        int to_club_id FK
        string type
        int fee
        date transfer_date
    }

    finance_ledger {
        int id PK
        int club_id FK
        string category
        int amount
        date entry_date
        string description
    }

    careers ||--o{ leagues : "has many"
    careers ||--o{ clubs : "has many"
    careers ||--o{ players : "has many"
    leagues ||--o{ clubs : "contains"
    leagues ||--o{ matches : "schedules"
    clubs ||--o{ players : "has many"
    clubs ||--o{ staff : "employs"
    clubs ||--o{ facilities : "owns"
    clubs ||--o{ tactics : "uses"
    clubs ||--o{ contracts : "signs"
    clubs ||--o{ finance_ledger : "records"
    clubs ||--o{ matches : "plays"
    clubs ||--o{ transfers : "buys or sells"
    players ||--o{ contracts : "has"
    players ||--o{ transfers : "moves in"
```

| Tabel | Deskripsi |
|-------|-----------|
| **careers** | Slot *save* karier beserta versi database dan versi skema |
| **leagues** | Liga, mode simulasi (*Playable*/*View-Only*), dan aturan kompetisi |
| **clubs** | Data klub, keuangan ringkas, kepercayaan dewan, dan kapasitas stadion |
| **players** | Atribut, potensi, kebugaran, moral, dan nilai pasar pemain |
| **contracts** | Gaji, durasi, dan klausul rilis pemain |
| **staff** | Staf klub beserta peran dan kualitasnya |
| **facilities** | Level dan antrean peningkatan infrastruktur |
| **tactics** | *Preset* formasi, susunan pemain, dan instruksi |
| **matches** | Jadwal, *seed*, skor, dan kejadian pertandingan |
| **transfers** | Log transfer dan peminjaman |
| **finance_ledger** | Buku besar pemasukan dan pengeluaran klub |

## 7. Design & Technical Constraints
Bagian ini mengatur batasan teknis dan panduan desain yang harus dipatuhi.

1.  **High-Level Technology:**
    Sistem harus 100% *client-side* dengan teknologi gratis dan *open-source*, serta memprioritaskan performa dan kemudahan pemeliharaan. Stack yang dipilih:
    - **Frontend:** React 19, TypeScript, Vite, Tailwind CSS, Lucide Icons, Radix UI/shadcn/ui, Zustand.
    - **Data & Visualisasi:** TanStack Table, TanStack Virtual, Recharts, HTML5 Canvas 2D.
    - **Penyimpanan & Komputasi:** IndexedDB (Dexie.js), OPFS (opsional), Web Workers (Comlink), Zod, fflate.
    - **Offline, Testing & Hosting:** `vite-plugin-pwa`, Vitest, Playwright, GitHub Pages atau Cloudflare Pages.
    - **AI Lawan:** Berbasis aturan dan bobot heuristik, tanpa LLM.

2.  **Performance Targets** (skenario 10 liga *Playable* + 40 liga *View-Only*, laptop kelas i3 RAM 8 GB):
    - Memajukan 1 pekan: di bawah 500 ms (P95).
    - Pencarian 50.000+ pemain: di bawah 200 ms.
    - Inisialisasi karier baru: di bawah 4 detik.
    - Memori tab setelah 3 musim: di bawah 350–400 MB.
    - Bundel JavaScript awal: di bawah 500 KB (gzipped).
    - *First Contentful Paint*: di bawah 1,5 detik (simulasi 4G).
    - Pertandingan 2D: minimal 30 FPS (target 60 FPS).
    - Ukuran *Base Database* (asumsi): di bawah 15 MB terkompresi.
    - Kegagalan ekspor/impor file: di bawah 0,5%.

3.  **Security Rules:**
    - Semua file impor wajib divalidasi skema (Zod) sebelum dimuat, tanpa menimpa data aktif jika gagal.
    - *Asset Pack* hanya menerima WebP, AVIF, atau PNG yang tervalidasi.
    - *Content Security Policy* ketat tanpa `eval()` atau eksekusi skrip dari file MOD.
    - Setiap *save* memiliki `schema_version`, dengan *auto-backup* sebelum migrasi.

4.  **UI Rules:**
    - *Dark mode* sebagai bawaan dengan opsi *light mode*, sesuai WCAG 2.1 AA.
    - *Sidebar* di desktop dan navigasi laci/bawah di mobile, dengan modul utama terjangkau maksimal 2 klik.
    - Angka statistik memakai *tabular numerals*.
    - Pintasan papan ketik: `Space` untuk lanjut/jeda dan `/` untuk pencarian.

5.  **Typography Rules:**
    Sistem antarmuka (UI) wajib menggunakan konfigurasi font variable sebagai berikut untuk menjaga konsistensi visual:
    -   **Sans:** `Geist Mono, ui-monospace, monospace`
    -   **Serif:** `serif`
    -   **Mono:** `JetBrains Mono, monospace`
