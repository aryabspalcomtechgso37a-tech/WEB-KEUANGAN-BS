<?php
/* ============================================================
   api/storage.php — pengganti window.storage, data disimpan
   di tabel MySQL `kv_store`, dipisah per user_id (sesi login).
   Dipakai oleh seluruh app.js (kategori, transaksi, portofolio,
   tujuan keuangan, bisnis, dll) tanpa perlu ubah app.js.
   ============================================================ */
require __DIR__ . '/config.php';

$userId = require_login();
$in     = json_in();
$action = (string) ($in['action'] ?? '');
$key    = (string) ($in['key'] ?? '');

if ($key === '' && $action !== 'list') {
    json_out(['ok' => false, 'error' => 'Key tidak boleh kosong.'], 400);
}

$pdo = db();

switch ($action) {
    case 'get': {
        $stmt = $pdo->prepare('SELECT `value` FROM kv_store WHERE user_id = ? AND key_name = ?');
        $stmt->execute([$userId, $key]);
        $row = $stmt->fetch();
        if (!$row) {
            json_out(['ok' => true, 'result' => null]);
        }
        json_out(['ok' => true, 'result' => ['key' => $key, 'value' => $row['value']]]);
        break;
    }

    case 'set': {
        $value = (string) ($in['value'] ?? '');
        $stmt = $pdo->prepare(
            'INSERT INTO kv_store (user_id, key_name, `value`) VALUES (?, ?, ?)
             ON DUPLICATE KEY UPDATE `value` = VALUES(`value`)'
        );
        $stmt->execute([$userId, $key, $value]);
        json_out(['ok' => true, 'result' => ['key' => $key, 'value' => $value]]);
        break;
    }

    case 'delete': {
        $stmt = $pdo->prepare('DELETE FROM kv_store WHERE user_id = ? AND key_name = ?');
        $stmt->execute([$userId, $key]);
        json_out(['ok' => true, 'result' => ['key' => $key, 'deleted' => true]]);
        break;
    }

    case 'list': {
        $prefix = (string) ($in['prefix'] ?? '');
        if ($prefix !== '') {
            $stmt = $pdo->prepare('SELECT key_name FROM kv_store WHERE user_id = ? AND key_name LIKE ?');
            $stmt->execute([$userId, $prefix . '%']);
        } else {
            $stmt = $pdo->prepare('SELECT key_name FROM kv_store WHERE user_id = ?');
            $stmt->execute([$userId]);
        }
        $keys = array_column($stmt->fetchAll(), 'key_name');
        json_out(['ok' => true, 'result' => ['keys' => $keys]]);
        break;
    }

    default:
        json_out(['ok' => false, 'error' => 'Aksi tidak dikenal.'], 400);
}