<?php
/* api/get_photo.php — ambil profil tampilan akun (foto pas kiri, logo kecil
   kanan, dan nama brand) berdasarkan email/username.
   Publik (tidak perlu login) karena dipakai di halaman login SEBELUM autentikasi,
   supaya foto/nama yang pernah disimpan untuk akun tsb bisa tampil lagi.
   Tidak pernah mengonfirmasi apakah akun ada/tidak — selalu balas ok:true,
   dengan nilai null jika tidak ditemukan, supaya tidak membocorkan info akun. */
require __DIR__ . '/config.php';

$in         = json_in();
$identifier = trim((string) ($in['identifier'] ?? ''));

if ($identifier === '') {
    json_out(['ok' => true, 'logo' => null, 'form_logo' => null, 'display_name' => null]);
}

$pdo  = db();
$stmt = $pdo->prepare('SELECT logo, form_logo, display_name FROM users WHERE email = ? OR username = ? LIMIT 1');
$stmt->execute([$identifier, $identifier]);
$user = $stmt->fetch();

json_out([
    'ok'           => true,
    'logo'         => $user['logo'] ?? null,
    'form_logo'    => $user['form_logo'] ?? null,
    'display_name' => $user['display_name'] ?? null,
]);