<?php
/* api/reset_password.php — set password baru setelah OTP valid */
require __DIR__ . '/config.php';

$in          = json_in();
$email       = trim((string)($in['email'] ?? ''));
$otp         = trim((string)($in['otp'] ?? ''));
$newPassword = (string)($in['newPassword'] ?? '');

if ($email === '' || $otp === '' || $newPassword === '') {
    json_out(['ok' => false, 'error' => 'Data tidak lengkap.']);
}

$pdo  = db();
$stmt = $pdo->prepare('SELECT * FROM users WHERE email = ? LIMIT 1');
$stmt->execute([$email]);
$user = $stmt->fetch();

if (!$user || !$user['reset_token']) {
    json_out(['ok' => false, 'error' => 'Kode tidak valid.']);
}
if (strtotime((string) $user['reset_token_exp']) < time()) {
    json_out(['ok' => false, 'error' => 'Kode sudah kedaluwarsa. Minta ulang.']);
}
if (!hash_equals((string) $user['reset_token'], $otp)) {
    json_out(['ok' => false, 'error' => 'Kode salah.']);
}

$hash = password_hash($newPassword, PASSWORD_DEFAULT);
$stmt = $pdo->prepare('UPDATE users SET password_hash = ?, reset_token = NULL, reset_token_exp = NULL WHERE id = ?');
$stmt->execute([$hash, $user['id']]);

json_out(['ok' => true]);