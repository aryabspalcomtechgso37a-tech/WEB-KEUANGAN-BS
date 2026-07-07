<?php
/* api/login.php — masuk dengan email/username + password */
require __DIR__ . '/config.php';

$in         = json_in();
$identifier = trim((string)($in['emailOrUsername'] ?? ''));
$password   = (string)($in['password'] ?? '');

if ($identifier === '' || $password === '') {
    json_out(['ok' => false, 'error' => 'Isi email/username dan password.']);
}

$pdo  = db();
$stmt = $pdo->prepare('SELECT * FROM users WHERE email = ? OR username = ? LIMIT 1');
$stmt->execute([$identifier, $identifier]);
$user = $stmt->fetch();

if (!$user) {
    json_out(['ok' => false, 'error' => 'Akun tidak ditemukan.']);
}
if (!password_verify($password, $user['password_hash'])) {
    json_out(['ok' => false, 'error' => 'Password salah.']);
}

$_SESSION['user_id'] = $user['id'];

json_out(['ok' => true, 'session' => [
    'id'           => $user['id'],
    'username'     => $user['username'],
    'email'        => $user['email'],
    'logo'         => $user['logo'] ?? null,
    'form_logo'    => $user['form_logo'] ?? null,
    'display_name' => $user['display_name'] ?? null,
]]);