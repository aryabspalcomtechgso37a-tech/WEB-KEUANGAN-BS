-- ============================================================
--  TABUNGAN — Database Schema (versi lengkap dengan auth)
--  Import file ini di phpMyAdmin: Database > Import > pilih file ini
--
--  CATATAN PENTING (UPDATE — sudah terhubung ke backend PHP):
--  Aplikasi kini benar-benar tersambung ke database MySQL ini lewat
--  backend PHP di folder api/ (lihat api/config.php, api/storage.php,
--  api/login.php, dst).
--
--  - Tabel `users` dipakai sungguhan untuk login/register/reset
--    password (password di-hash dengan password_hash() PHP/bcrypt,
--    bukan lagi hash SHA-256 sisi klien).
--  - Tabel `kv_store` (paling bawah) dipakai untuk seluruh data
--    aplikasi: kategori, transaksi, portofolio/aset, tujuan
--    keuangan, dan pengelolaan bisnis (bahan, barang, penjualan,
--    transaksi bisnis). Data disimpan sebagai JSON per key, persis
--    seperti struktur window.storage yang dipakai app.js sebelumnya
--    — hanya sekarang key-key itu benar-benar baris di MySQL,
--    bukan di penyimpanan browser.
--  - Tabel categories/transactions/biz_* di bawah ini TETAP ada
--    sebagai skema referensi (berguna jika suatu saat data ingin
--    dinormalisasi penuh ke tabel relasional), tapi app.js SAAT INI
--    tidak menulis ke tabel-tabel tersebut — semuanya lewat kv_store.
--
--  Sejak update ini, "aset" di Portofolio memakai daftar `categories`
--  yang sama (kolom `categories` di bawah), jadi tabel terpisah untuk
--  aset TIDAK diperlukan lagi. Transaksi "Modal Awal" & "Tarik Dana" di
--  Portofolio, serta "Tambah Dana" & "Ambil Dana" di Tujuan Keuangan,
--  otomatis membuat baris tertaut di `transactions` (kolom `note` diberi
--  prefix "[Investasi]" atau "[Tujuan]") supaya History, Kategori,
--  Statistik Bulanan & Keuangan selalu sinkron dengan satu sumber data.
--
--  Fitur "Pengelolaan Bisnis" (Bahan + Barang Saya + Keuangan Bisnis)
--  memakai tabel referensi tambahan di bawah (biz_categories, biz_items,
--  biz_goods, biz_goods_sales, biz_transactions). Sama seperti
--  Portofolio/Tujuan Keuangan, transaksi bisnis (Modal Awal, Penjualan,
--  Biaya, Tarik Keuntungan) otomatis membuat baris tertaut di
--  `transactions` dengan prefix catatan "[Bisnis]" supaya tetap satu
--  sumber data.
--
--  "Barang Saya" (barang jadi yang dijual, mis. Mie Jebew) memakai
--  kategori yang SAMA dengan Bahan (biz_categories). Setiap penjualan
--  barang otomatis mengurangi stok & membuat 2 baris tertaut di
--  biz_transactions ('pemasukan' & 'biaya'/HPP) sekaligus tercatat
--  di biz_goods_sales untuk statistik per-barang & per-hari (berapa
--  terjual per hari, keuntungan kotor/bersih per barang, dan total
--  keseluruhan).
-- ============================================================

CREATE DATABASE IF NOT EXISTS `tabungan_db`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `tabungan_db`;

-- ------------------------------------------------------------
-- MIGRASI (jalankan HANYA jika database `tabungan_db` sudah pernah
-- diimport sebelumnya, yaitu tabel `users` sudah ada TANPA kolom
-- `form_logo` / `display_name`). Kalau ini adalah import pertama kali
-- dari file ini, baris di bawah boleh diabaikan/dilewati karena
-- CREATE TABLE `users` di bawah sudah menyertakan kedua kolom ini.
-- Jika muncul error "Duplicate column name", berarti kolom sudah ada
-- — abaikan saja error tsb dan lanjut.
-- ------------------------------------------------------------
-- ALTER TABLE `users` ADD COLUMN `form_logo`    LONGTEXT     DEFAULT NULL COMMENT 'base64 logo kecil di atas form/tab (kanan), per akun' AFTER `logo`;
-- ALTER TABLE `users` ADD COLUMN `display_name` VARCHAR(100) DEFAULT NULL COMMENT 'nama brand di halaman login (mis. AryaBs), per akun; NULL = pakai default "AryaBs"' AFTER `form_logo`;

-- ------------------------------------------------------------
-- Tabel: users (untuk login / registrasi)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `users` (
  `id`                VARCHAR(36)  NOT NULL,
  `username`          VARCHAR(80)  NOT NULL,
  `email`             VARCHAR(180) NOT NULL,
  `password_hash`     VARCHAR(255) NOT NULL COMMENT 'bcrypt hash',
  `reset_token`       VARCHAR(64)  DEFAULT NULL COMMENT 'token lupa password',
  `reset_token_exp`   DATETIME     DEFAULT NULL,
  `logo`              LONGTEXT     DEFAULT NULL COMMENT 'base64 logo/foto profil (foto pas kiri)',
  `form_logo`         LONGTEXT     DEFAULT NULL COMMENT 'base64 logo kecil di atas form/tab (kanan), per akun',
  `display_name`      VARCHAR(100) DEFAULT NULL COMMENT 'nama brand di halaman login (mis. AryaBs), per akun; NULL = pakai default "AryaBs"',
  `created_at`        TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_username` (`username`),
  UNIQUE KEY `uq_email`    (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Tabel: categories
-- Catatan: kategori bersifat GLOBAL per user (tidak terikat ke
-- satu jenis transaksi). Kategori yang sama dipakai bersama oleh
-- transaksi 'masuk' maupun 'keluar', sehingga saldo bersih per
-- kategori (masuk - keluar) bisa dihitung langsung dari tabel
-- transactions tanpa duplikasi kategori.
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `categories` (
  `id`         VARCHAR(32)  NOT NULL,
  `user_id`    VARCHAR(36)  NOT NULL,
  `name`       VARCHAR(100) NOT NULL,
  `icon`       LONGTEXT     DEFAULT NULL,
  `created_at` TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_user` (`user_id`),
  CONSTRAINT `fk_cat_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Tabel: transactions
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `transactions` (
  `id`          VARCHAR(32)            NOT NULL,
  `user_id`     VARCHAR(36)            NOT NULL,
  `type`        ENUM('masuk','keluar') NOT NULL,
  `category_id` VARCHAR(32)            NOT NULL,
  `amount`      BIGINT UNSIGNED        NOT NULL DEFAULT 0,
  `date`        DATE                   NOT NULL,
  `note`        VARCHAR(255)           DEFAULT NULL,
  `created_at`  TIMESTAMP              NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`  TIMESTAMP              NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_user_date` (`user_id`, `date`),
  KEY `idx_type`      (`type`),
  CONSTRAINT `fk_tx_user` FOREIGN KEY (`user_id`)     REFERENCES `users`(`id`)      ON DELETE CASCADE,
  CONSTRAINT `fk_tx_cat`  FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Tabel: biz_categories (kategori Bahan pada Pengelolaan Bisnis)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `biz_categories` (
  `id`         VARCHAR(32)  NOT NULL,
  `user_id`    VARCHAR(36)  NOT NULL,
  `name`       VARCHAR(100) NOT NULL,
  `created_at` TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_user` (`user_id`),
  CONSTRAINT `fk_bizcat_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Tabel: biz_items (Bahan: tepung, telur, ubi, dst.)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `biz_items` (
  `id`          VARCHAR(32)     NOT NULL,
  `user_id`     VARCHAR(36)     NOT NULL,
  `category_id` VARCHAR(32)     DEFAULT NULL,
  `name`        VARCHAR(150)    NOT NULL,
  `icon`        LONGTEXT        DEFAULT NULL COMMENT 'emoji atau base64 foto bahan',
  `harga`       BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'harga per satuan',
  `stok`        INT             NOT NULL DEFAULT 0,
  `satuan`      VARCHAR(20)     DEFAULT NULL COMMENT 'cth: kg, pcs, liter',
  `created_at`  TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_user` (`user_id`),
  CONSTRAINT `fk_bizitem_user` FOREIGN KEY (`user_id`)     REFERENCES `users`(`id`)          ON DELETE CASCADE,
  CONSTRAINT `fk_bizitem_cat`  FOREIGN KEY (`category_id`) REFERENCES `biz_categories`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Tabel: biz_transactions (Modal Awal / Penjualan / Biaya / Tarik)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `biz_transactions` (
  `id`         VARCHAR(32) NOT NULL,
  `user_id`    VARCHAR(36) NOT NULL,
  `type`       ENUM('modal','pemasukan','biaya','tarik') NOT NULL,
  `amount`     BIGINT UNSIGNED NOT NULL DEFAULT 0,
  `date`       DATE        NOT NULL,
  `note`       VARCHAR(255) DEFAULT NULL,
  `created_at` TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_user_date` (`user_id`, `date`),
  CONSTRAINT `fk_biztx_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Tabel: biz_goods (Barang Saya: barang jadi yang dijual, mis. Mie Jebew)
-- Catatan: biz_goods memakai `biz_categories` yang SAMA dengan biz_items
-- (Bahan), jadi kategori tetap satu sumber data untuk Bahan & Barang.
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `biz_goods` (
  `id`           VARCHAR(32)     NOT NULL,
  `user_id`      VARCHAR(36)     NOT NULL,
  `category_id`  VARCHAR(32)     DEFAULT NULL,
  `name`         VARCHAR(150)    NOT NULL,
  `icon`         LONGTEXT        DEFAULT NULL COMMENT 'emoji atau base64 foto barang',
  `harga_modal`  BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'harga pokok/modal per satuan',
  `harga_jual`   BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'harga jual per satuan',
  `stok`         INT             NOT NULL DEFAULT 0,
  `satuan`       VARCHAR(20)     DEFAULT NULL COMMENT 'cth: pcs, porsi, box',
  `created_at`   TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_user` (`user_id`),
  CONSTRAINT `fk_bizgoods_user` FOREIGN KEY (`user_id`)     REFERENCES `users`(`id`)          ON DELETE CASCADE,
  CONSTRAINT `fk_bizgoods_cat`  FOREIGN KEY (`category_id`) REFERENCES `biz_categories`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Tabel: biz_goods_sales (Riwayat Penjualan Barang)
-- Setiap baris penjualan otomatis membuat 2 baris tertaut di
-- `biz_transactions`: 'pemasukan' (harga_jual x qty) & 'biaya'
-- (harga_modal x qty, sbg HPP/Harga Pokok Penjualan), dicatat lewat
-- kolom `biz_tx_income_id` & `biz_tx_cost_id` di bawah, supaya
-- Penghasilan Kotor/Bersih Bisnis & ledger utama (transactions)
-- selalu sinkron dengan satu sumber data — sama seperti pola
-- Portofolio & Tujuan Keuangan.
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `biz_goods_sales` (
  `id`               VARCHAR(32)     NOT NULL,
  `user_id`          VARCHAR(36)     NOT NULL,
  `goods_id`         VARCHAR(32)     NOT NULL,
  `qty`              INT             NOT NULL DEFAULT 0,
  `harga_jual`       BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'harga jual per satuan saat transaksi',
  `harga_modal`      BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'harga modal per satuan saat transaksi',
  `kotor`            BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'qty x harga_jual',
  `bersih`           BIGINT          NOT NULL DEFAULT 0 COMMENT 'kotor - (qty x harga_modal)',
  `date`             DATE            NOT NULL,
  `note`             VARCHAR(255)    DEFAULT NULL,
  `biz_tx_income_id` VARCHAR(32)     DEFAULT NULL COMMENT 'FK longgar ke biz_transactions (pemasukan)',
  `biz_tx_cost_id`   VARCHAR(32)     DEFAULT NULL COMMENT 'FK longgar ke biz_transactions (biaya/HPP)',
  `created_at`       TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_user_date` (`user_id`, `date`),
  KEY `idx_goods` (`goods_id`),
  CONSTRAINT `fk_bizgoodssales_user`  FOREIGN KEY (`user_id`)  REFERENCES `users`(`id`)      ON DELETE CASCADE,
  CONSTRAINT `fk_bizgoodssales_goods` FOREIGN KEY (`goods_id`) REFERENCES `biz_goods`(`id`)  ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Tabel: kv_store — INI YANG SEKARANG DIPAKAI app.js/auth.js
-- Menyimpan seluruh data aplikasi (kategori, transaksi, portofolio,
-- tujuan keuangan, bisnis) sebagai JSON per key, dipisah per user.
-- Diakses lewat api/storage.php (get/set/delete/list), meniru
-- kontrak window.storage supaya app.js tidak perlu ditulis ulang.
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `kv_store` (
  `user_id`    VARCHAR(36)  NOT NULL,
  `key_name`   VARCHAR(255) NOT NULL,
  `value`      LONGTEXT     NOT NULL,
  `updated_at` TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`user_id`, `key_name`),
  CONSTRAINT `fk_kv_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Lihat semua key milik satu user (untuk debugging di phpMyAdmin):
-- SELECT key_name, updated_at FROM kv_store WHERE user_id = 'USER_ID_DISINI' ORDER BY key_name;

-- Statistik penjualan per hari untuk satu barang (fitur "Riwayat Penjualan" per Barang):
-- SELECT date, SUM(qty) AS terjual, SUM(kotor) AS total_kotor, SUM(bersih) AS total_bersih
-- FROM biz_goods_sales WHERE goods_id = 'GOODS_ID_DISINI'
-- GROUP BY date ORDER BY date DESC;

-- Ringkasan keuangan bisnis:
-- SELECT
--   SUM(CASE WHEN type='modal'     THEN amount ELSE 0 END) AS modal_awal,
--   SUM(CASE WHEN type='pemasukan' THEN amount ELSE 0 END) AS penghasilan_kotor,
--   SUM(CASE WHEN type='pemasukan' THEN amount ELSE 0 END)
--     - SUM(CASE WHEN type='biaya' THEN amount ELSE 0 END) AS penghasilan_bersih
-- FROM biz_transactions WHERE user_id = 'USER_ID_DISINI';

-- ============================================================
--  QUERY BERGUNA DI phpMyAdmin
-- ============================================================
-- Lihat semua pengguna:
-- SELECT id, username, email, created_at FROM users;
--
-- Lihat transaksi lengkap satu user:
-- SELECT t.id, t.type, c.name AS kategori, t.amount, t.date, t.note
-- FROM transactions t JOIN categories c ON c.id = t.category_id
-- WHERE t.user_id = 'USER_ID_DISINI'
-- ORDER BY t.date DESC;
--
-- Total saldo per user:
-- SELECT u.username,
--   SUM(CASE WHEN t.type='masuk'  THEN t.amount ELSE 0 END) AS masuk,
--   SUM(CASE WHEN t.type='keluar' THEN t.amount ELSE 0 END) AS keluar,
--   SUM(CASE WHEN t.type='masuk'  THEN t.amount ELSE -t.amount END) AS saldo
-- FROM users u LEFT JOIN transactions t ON t.user_id=u.id
-- GROUP BY u.id, u.username;
--
-- Saldo bersih (net) per kategori, untuk fitur "Terbaru":
-- SELECT c.name,
--   SUM(CASE WHEN t.type='masuk'  THEN t.amount ELSE 0 END) AS total_masuk,
--   SUM(CASE WHEN t.type='keluar' THEN t.amount ELSE 0 END) AS total_keluar,
--   SUM(CASE WHEN t.type='masuk'  THEN t.amount ELSE -t.amount END) AS saldo_bersih
-- FROM categories c LEFT JOIN transactions t ON t.category_id=c.id
-- WHERE c.user_id = 'USER_ID_DISINI'
-- GROUP BY c.id, c.name
-- ORDER BY saldo_bersih DESC;