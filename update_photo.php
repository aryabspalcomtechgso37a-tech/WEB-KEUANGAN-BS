<?php
/* api/update_photo.php — simpan/ganti profil tampilan akun sendiri:
   - photo        -> foto pas kiri (kolom users.logo)
   - form_logo    -> logo kecil di atas form/tab kanan (kolom users.form_logo)
   - display_name -> nama brand di halaman login, mis. "AryaBs" (kolom users.display_name)
   Wajib sudah login (session), supaya hanya pemilik akun yang bisa mengubah
   profil tampilan akunnya sendiri. Kirim salah satu, beberapa, atau ketiganya
   sekaligus, contoh: { photo: "data:image/...;base64,...", display_name: "Toko Saya" }
   Kirim null pada photo/form_logo untuk menghapus foto tsb. */
require __DIR__ . '/config.php';

$userId = require_login();
$in     = json_in();

$fields = [];
$params = [];

if (array_key_exists('photo', $in)) {
    $photo    = $in['photo'];
    $fields[] = 'logo = ?';
    $params[] = ($photo === null || $photo === '') ? null : (string) $photo;
}

if (array_key_exists('form_logo', $in)) {
    $formLogo = $in['form_logo'];
    $fields[] = 'form_logo = ?';
    $params[] = ($formLogo === null || $formLogo === '') ? null : (string) $formLogo;
}

if (array_key_exists('display_name', $in)) {
    $name     = trim((string) ($in['display_name'] ?? ''));
    $fields[] = 'display_name = ?';
    $params[] = ($name === '') ? null : mb_substr($name, 0, 100);
}

if (empty($fields)) {
    json_out(['ok' => false, 'error' => 'Tidak ada data untuk disimpan.'], 400);
}

$params[] = $userId;
$stmt = db()->prepare('UPDATE users SET ' . implode(', ', $fields) . ' WHERE id = ?');
$stmt->execute($params);

$stmt = db()->prepare('SELECT logo, form_logo, display_name FROM users WHERE id = ? LIMIT 1');
$stmt->execute([$userId]);
$row = $stmt->fetch();

json_out([
    'ok'           => true,
    'logo'         => $row['logo'] ?? null,
    'form_logo'    => $row['form_logo'] ?? null,
    'display_name' => $row['display_name'] ?? null,
]);