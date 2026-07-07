<?php
/* api/session.php — cek apakah sesi server masih aktif & ambil data user */
require __DIR__ . '/config.php';

if (empty($_SESSION['user_id'])) {
    json_out(['ok' => false]);
}

$pdo  = db();
$stmt = $pdo->prepare('SELECT id, username, email, logo, form_logo, display_name FROM users WHERE id = ? LIMIT 1');
$stmt->execute([$_SESSION['user_id']]);
$user = $stmt->fetch();

if (!$user) {
    json_out(['ok' => false]);
}

json_out(['ok' => true, 'session' => $user]);