<?php
/* api/register.php — daftar akun baru */
require __DIR__ . '/config.php';

$in       = json_in();
$username = trim((string)($in['username'] ?? ''));
$email    = trim((string)($in['email'] ?? ''));
$password = (string)($in['password'] ?? '');

if ($username === '' || $email === '' || $password === '') {
    json_out(['ok' => false, 'error' => 'Semua field wajib diisi.']);
}

$pdo = db();

$stmt = $pdo->prepare('SELECT id FROM users WHERE email = ? LIMIT 1');
$stmt->execute([$email]);
if ($stmt->fetch()) {
    json_out(['ok' => false, 'error' => 'Email sudah terdaftar.']);
}

$stmt = $pdo->prepare('SELECT id FROM users WHERE username = ? LIMIT 1');
$stmt->execute([$username]);
if ($stmt->fetch()) {
    json_out(['ok' => false, 'error' => 'Username sudah dipakai.']);
}

$id   = gen_id();
$hash = password_hash($password, PASSWORD_DEFAULT);

$stmt = $pdo->prepare('INSERT INTO users (id, username, email, password_hash) VALUES (?, ?, ?, ?)');
$stmt->execute([$id, $username, $email, $hash]);

$_SESSION['user_id'] = $id;

json_out(['ok' => true, 'user' => ['id' => $id, 'username' => $username, 'email' => $email, 'logo' => null, 'form_logo' => null, 'display_name' => null]]);