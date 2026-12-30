# Product Requirements Document (PRD): RuangOSIS (Single-School Dynamic Edition)

**Versi:** 2.0 — MVP Pilot **SMAN 1 Sagaranten**
**Tanggal:** 29 Desember 2026
**Target Deployment Saat Ini:** 1 Instansi Sekolah — **SMAN 1 Sagaranten** (Kab. Sukabumi, Jawa Barat)
**Prinsip Arsitektur:** *Single-School, Dynamic Configuration* (bukan SaaS multi-tenant; namun seluruh struktur divisi, prosedur persetujuan, penomoran surat, dan formulir bersifat dinamis & umum agar mudah diadaptasi/dideploy ulang oleh OSIS SLTA mana pun di Indonesia).
**Platform:** Web App & Mobile-First Progressive Web App (PWA)

## 1. Ringkasan Produk & Perubahan Arah (v2.0)

### 1.1 Tujuan MVP

Menyelesaikan miskomunikasi lintas Sekbid dan merapikan tata kelola organisasi di **SMAN 1 Sagaranten** melalui satu sumber kebenaran (*single source of truth*):
`Visi & Misi → Program Kerja & PIC → Tugas Sekbid → Rapat & Notulensi → Review & Persetujuan → Keuangan & LPJ → Arsip Regenerasi`.

### 1.2 Kenapa Single-School Dinamis (Bukan SaaS)?

* **Lebih cepat dibangun & dirawat:** Menghapus kompleksitas *multi-tenancy*, registrasi NPSN publik, *Super Admin* lintas sekolah, dan *Row-Level Security* (`tenant_id`) yang belum dibutuhkan pada fase MVP.

* **Tetap siap untuk seluruh SLTA se-Indonesia:** Nama sekolah, logo, jumlah & nama Sekbid (bisa 6, 8, 10 standar Permendiknas 39/2008, atau custom), format penomoran surat, tahapan *approval*, hingga *field* formulir Proposal/LPJ/Aspirasi disimpan di tabel konfigurasi dinamis (`school_settings` & `form_templates`), bukan di-*hardcode* di dalam kode.

## 2. Ruang Lingkup (Scope)

### 2.1 Termasuk dalam MVP (SMAN 1 Sagaranten)

* **Setup Awal Sekolah (`school_settings`):** Nama sekolah (default: SMAN 1 Sagaranten), logo, periode aktif (`2026/2027`), konfigurasi Sekbid dinamis (default 10 Sekbid Permendiknas 39/2008, bisa diubah/tambah/kurang).

* **Autentikasi & RBAC:** 5 peran (`PEMBINA`, `BPH`, `SEKBID_LEAD`, `MEMBER`, `MPK`).

* **Visi, Misi & Goal Alignment Tree:** Progres ketercapaian misi dihitung otomatis dari tugas selesai.

* **Program Kerja (Proker) & Papan Kanban Lintas Sekbid:** Penanda PIC tunggal, ketergantungan antar divisi (`depends_on_task_id`), dan deteksi bentrok jadwal/ruang kalender sekolah.

* **Rapat, Absensi QR Dinamis & Notulensi Markdown:** Konversi 1-klik poin rapat menjadi kartu tugas.

* **Pengumuman Satu Pintu & *Read Receipt*:** Tombol "Saya Mengerti" mencatat siapa yang sudah membaca.

### 2.2 Tahap Ekspansi (Setelah Pilot Berjalan)

* Buku Kas Digital per proker (RAB vs Realisasi, upload foto struk terkompresi WebP).

* Generator Nomor Surat otomatis & *Approval Workflow* dinamis (alur BPH → MPK → Pembina dapat diatur).

* Formulir dinamis (*JSON-schema*) untuk Proposal, LPJ, dan Portal Aspirasi Siswa.

* Generator draf LPJ PDF otomatis & Arsip Periode (*Read-Only Vault*) + Kloning Proker untuk regenerasi tahunan.

* Inventaris sederhana barang OSIS.

### 2.3 Di Luar Ruang Lingkup (*Non-Goals*)

* Sistem SaaS *multi-tenant*, penagihan/langganan, atau portal pendaftaran sekolah publik berbasis NPSN.

* Aplikasi native iOS/Android terpisah (cukup PWA).

* Fitur chat *real-time* penuh (hanya komentar kontekstual di dalam kartu tugas/proker).

## 3. Peran & Hak Akses (RBAC)

| Role | Deskripsi | Hak Akses Utama | 
| ----- | ----- | ----- | 
| `PEMBINA` | Pembina OSIS / Waka Kesiswaan SMAN 1 Sagaranten | Konfigurasi `school_settings`, atur Sekbid & alur *approval*, setujui final proposal/LPJ, jalankan regenerasi periode | 
| `BPH` | Ketua, Wakil, Sekretaris, Bendahara OSIS | Kelola visi-misi, terbitkan proker, nomor surat, buku kas, rapat pleno, kirim pengumuman wajib baca | 
| `SEKBID_LEAD` | Ketua Seksi Bidang | Buat & delegasi tugas di divisinya, ajukan proker & belanja, lihat kalender/proker divisi lain (*read-only*) | 
| `MEMBER` | Anggota Seksi Bidang | Update status tugas sendiri, komentar tugas, absen QR, unggah bukti struk | 
| `MPK` | Majelis Permusyawaratan Kelas | Akses baca lintas Sekbid & kas, beri catatan evaluasi resmi, kelola aspirasi siswa | 

## 4. Konfigurasi Dinamis & General (Agar Siap Dipakai SLTA Lain)

Agar aplikasi ini dapat dengan mudah diadopsi oleh OSIS SMA/SMK/MA lain hanya dengan mengganti konfigurasi:

1. **`school_settings`:** Menyimpan `school_name`, `school_type`, `logo_url`, `letter_format` (mis. `"{no}/OSIS/{sekbid}/{bulan_romawi}/{tahun}"`), serta `approval_steps_json` (mis. `["BPH", "MPK", "PEMBINA"]` atau `["BPH", "PEMBINA"]`).

2. **`divisions`:** Tidak di-*hardcode* 10 Sekbid; sekolah bebas menambah, mengganti nama, menggabungkan, atau menonaktifkan Sekbid sesuai AD/ART masing-masing.

3. **`form_templates`:** Definisi *field* tambahan dinamis (disimpan sebagai JSONB) untuk formulir pengajuan Proker, LPJ, dan Aspirasi Siswa tanpa perlu mengubah skema database.

## 5. Persyaratan Fungsional Ringkas (FR-01 s.d. FR-08)

* **FR-01 Setup & Auth Sekolah:** Login email/password atau *magic link* + gabung via **Kode Undangan Divisi** (dibuat oleh `BPH`/`PEMBINA`). Pengaturan awal sekolah langsung memuat profil SMAN 1 Sagaranten dan templat 10 Sekbid.

* **FR-02 Visi-Misi & Goal Alignment:** Setiap proker wajib menautkan minimal 1 `mission_idx`. Beranda menghitung % progres misi otomatis.

* **FR-03 Proker & Kanban Lintas Sekbid:** 4 kolom (`TODO`, `IN_PROGRESS`, `REVIEW`, `DONE`), dependensi tugas lintas Sekbid, dan pengecekan bentrok tanggal/ruangan pada kalender sekolah.

* **FR-04 Rapat, QR & Notulensi:** QR kode dinamis berputar tiap 60 detik; editor notulensi Markdown dengan tombol "+ Jadikan Tugas" (otomatis mengisi `source_meeting_id`).

* **FR-05 Pengumuman & *Read Receipt*:** BPH mengirim pengumuman bertarget; anggota klik *"Saya Mengerti"* untuk mencatat `read_at`.

* **FR-06 Buku Kas & Struk WebP:** Transaksi `IN`/`OUT` per proker; transaksi `OUT` wajib foto struk yang dikompresi ke WebP (\~150–250 KB) di sisi browser sebelum diunggah.

* **FR-07 Persuratan, Approval Dinamis & LPJ:** Penomoran surat mengikuti `school_settings.letter_format`; persetujuan mengikuti `approval_steps_json`; ekspor draf LPJ PDF otomatis.

* **FR-08 Arsip & Regenerasi:** `PEMBINA` mengunci periode aktif menjadi `ARCHIVED` (*Read-Only Vault*) dan mengkloning proker pilihan ke periode baru.

## 6. Model Data PostgreSQL (Sederhana & Bersih Tanpa RLS Multi-Tenant)

```
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TYPE period_status AS ENUM ('DRAFT', 'ACTIVE', 'ARCHIVED');
CREATE TYPE org_role AS ENUM ('PEMBINA', 'BPH', 'SEKBID_LEAD', 'MEMBER', 'MPK');
CREATE TYPE program_status AS ENUM ('DRAFT', 'SUBMITTED', 'REVISION', 'APPROVED', 'ACTIVE', 'DONE', 'CANCELLED');
CREATE TYPE task_status AS ENUM ('TODO', 'IN_PROGRESS', 'REVIEW', 'DONE');
CREATE TYPE task_priority AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'URGENT');
CREATE TYPE ledger_type AS ENUM ('IN', 'OUT');
CREATE TYPE doc_type AS ENUM ('PROPOSAL', 'LPJ', 'SURAT_MASUK', 'SURAT_KELUAR', 'LAINNYA');

-- 1. Pengaturan Dinamis Sekolah (1 baris utama per deployment)
CREATE TABLE school_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_name VARCHAR(160) NOT NULL DEFAULT 'SMAN 1 Sagaranten',
  npsn VARCHAR(8),
  school_type VARCHAR(10) NOT NULL DEFAULT 'SMA',
  logo_url TEXT,
  letter_format VARCHAR(120) NOT NULL DEFAULT '{no}/OSIS/{sekbid}/{bulan_romawi}/{tahun}',
  approval_steps_json JSONB NOT NULL DEFAULT '["BPH","MPK","PEMBINA"]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Templat Formulir Dinamis (Proposal, LPJ, Aspirasi)
CREATE TABLE form_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  form_key VARCHAR(40) NOT NULL UNIQUE, -- e.g. 'PROGRAM_PROPOSAL', 'ASPIRASI'
  title VARCHAR(120) NOT NULL,
  fields_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Periode Kepengurusan
CREATE TABLE periods (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  label VARCHAR(20) NOT NULL UNIQUE, -- e.g. '2026/2027'
  vision TEXT,
  missions_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  status period_status NOT NULL DEFAULT 'ACTIVE',
  start_date DATE,
  end_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Divisi / Seksi Bidang (Konfigurabel)
CREATE TABLE divisions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  period_id UUID NOT NULL REFERENCES periods(id) ON DELETE CASCADE,
  code VARCHAR(20) NOT NULL,
  name VARCHAR(120) NOT NULL,
  description TEXT,
  sort_order SMALLINT NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);

-- 5. Users & Memberships
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(160) NOT NULL UNIQUE,
  password_hash TEXT,
  phone_wa VARCHAR(24),
  avatar_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE memberships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  period_id UUID NOT NULL REFERENCES periods(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  division_id UUID REFERENCES divisions(id) ON DELETE SET NULL,
  role org_role NOT NULL DEFAULT 'MEMBER',
  position_title VARCHAR(80),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  UNIQUE (period_id, user_id)
);

-- 6. Programs (Program Kerja)
CREATE TABLE programs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  period_id UUID NOT NULL REFERENCES periods(id) ON DELETE CASCADE,
  division_id UUID NOT NULL REFERENCES divisions(id) ON DELETE RESTRICT,
  lead_user_id UUID NOT NULL REFERENCES users(id),
  mission_idx SMALLINT NOT NULL,
  title VARCHAR(160) NOT NULL,
  summary TEXT,
  location_room VARCHAR(100),
  rab_amount BIGINT NOT NULL DEFAULT 0,
  custom_fields_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  status program_status NOT NULL DEFAULT 'DRAFT',
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  cloned_from_id UUID REFERENCES programs(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 7. Tasks (Kanban & Dependensi)
CREATE TABLE tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  program_id UUID NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
  assignee_id UUID REFERENCES users(id) ON DELETE SET NULL,
  depends_on_task_id UUID REFERENCES tasks(id) ON DELETE SET NULL,
  source_meeting_id UUID,
  title VARCHAR(180) NOT NULL,
  description TEXT,
  status task_status NOT NULL DEFAULT 'TODO',
  priority task_priority NOT NULL DEFAULT 'MEDIUM',
  due_date DATE,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 8. Meetings & Attendance
CREATE TABLE meetings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  period_id UUID NOT NULL REFERENCES periods(id) ON DELETE CASCADE,
  division_id UUID REFERENCES divisions(id),
  title VARCHAR(160) NOT NULL,
  scheduled_at TIMESTAMPTZ NOT NULL,
  location VARCHAR(100),
  minutes_md TEXT,
  qr_secret VARCHAR(64),
  attendance_closed_at TIMESTAMPTZ,
  created_by UUID NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE meeting_attendances (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  meeting_id UUID NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  checked_in_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (meeting_id, user_id)
);

-- 9. Announcements & Read Receipts
CREATE TABLE announcements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  period_id UUID NOT NULL REFERENCES periods(id) ON DELETE CASCADE,
  title VARCHAR(160) NOT NULL,
  body TEXT NOT NULL,
  target_division_id UUID REFERENCES divisions(id),
  created_by UUID NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE announcement_reads (
  announcement_id UUID NOT NULL REFERENCES announcements(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  read_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (announcement_id, user_id)
);

-- 10. Finance Ledger
CREATE TABLE finance_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  program_id UUID NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
  type ledger_type NOT NULL,
  amount BIGINT NOT NULL CHECK (amount > 0),
  note VARCHAR(255) NOT NULL,
  receipt_key TEXT,
  created_by UUID NOT NULL REFERENCES users(id),
  verified_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 11. Documents & Audit Logs
CREATE TABLE documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  period_id UUID NOT NULL REFERENCES periods(id) ON DELETE CASCADE,
  program_id UUID REFERENCES programs(id) ON DELETE SET NULL,
  doc_type doc_type NOT NULL,
  letter_no VARCHAR(80),
  title VARCHAR(180) NOT NULL,
  file_key TEXT NOT NULL,
  version SMALLINT NOT NULL DEFAULT 1,
  approval_state program_status NOT NULL DEFAULT 'DRAFT',
  created_by UUID NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES users(id),
  entity_type VARCHAR(50) NOT NULL,
  entity_id UUID NOT NULL,
  action VARCHAR(40) NOT NULL,
  payload_diff JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

```