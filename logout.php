<?php
/* api/logout.php — keluar, hapus sesi server */
require __DIR__ . '/config.php';

$_SESSION = [];
session_destroy();

json_out(['ok' => true]);