<?php
/* ============================================================
   TABUNGAN — api/config.php
   Koneksi database + helper bersama untuk semua endpoint API.
   Sesuaikan 4 konstanta DB_* di bawah jika kredensial berubah.
   ============================================================ */
declare(strict_types=1);

error_reporting(E_ALL);
ini_set('display_errors', '0'); // matikan tampilan error PHP mentah ke browser

/* ---- Tangkap SEMUA error/exception PHP dan ubah jadi JSON ----
   Tanpa ini, error PHP (tabel belum ada, kolom salah, extension
   belum aktif, dll) akan keluar sebagai halaman kosong/HTML, dan
   di browser muncul "Respons server tidak valid" karena bukan JSON. */
set_error_handler(function ($errno, $errstr, $errfile, $errline) {
    throw new ErrorException($errstr, 0, $errno, $errfile, $errline);
});
set_exception_handler(function (Throwable $e) {
    if (ob_get_level() > 0) { ob_clean(); }
    http_response_code(500);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode([
        'ok'    => false,
        'error' => 'Server error: ' . $e->getMessage(),
    ]);
    exit;
});

session_set_cookie_params([
    'lifetime' => 0,
    'path'     => '/',
    'samesite' => 'Lax',
]);
session_start();

header('Content-Type: application/json; charset=utf-8');

/* ---- Kredensial database (Laragon default) ---- */
const DB_HOST = 'localhost';
const DB_NAME = 'tabungan_db';
const DB_USER = 'root';
const DB_PASS = '';

function json_out($data, int $code = 200): void {
    http_response_code($code);
    echo json_encode($data);
    exit;
}

function json_in(): array {
    $raw  = file_get_contents('php://input');
    $data = json_decode($raw, true);
    return is_array($data) ? $data : [];
}

function db(): PDO {
    static $pdo = null;
    if ($pdo === null) {
        try {
            $pdo = new PDO(
                'mysql:host=' . DB_HOST . ';dbname=' . DB_NAME . ';charset=utf8mb4',
                DB_USER,
                DB_PASS,
                [
                    PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
                    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                ]
            );
        } catch (PDOException $e) {
            json_out([
                'ok'    => false,
                'error' => 'Koneksi database gagal. Pastikan MySQL di Laragon aktif dan database "tabungan_db" sudah diimport dari database.sql. (' . $e->getMessage() . ')',
            ], 500);
        }
        ensure_schema($pdo);
    }
    return $pdo;
}

/* ---- Migrasi otomatis: pastikan kolom form_logo & display_name ada ----
   Ini "self-healing" supaya fitur foto logo kecil & nama brand di halaman
   login tetap jalan walau file database.sql lama belum di-import ulang /
   ALTER TABLE manual belum sempat dijalankan. Tanpa ini, SELECT/INSERT yang
   menyebut kolom tsb akan gagal (exception) dan foto/nama jadi terlihat
   "tidak tersimpan" padahal sebenarnya query-nya yang error di server. */
function ensure_schema(PDO $pdo): void {
    try {
        $existing = $pdo->query("SHOW COLUMNS FROM `users`")->fetchAll(PDO::FETCH_COLUMN);
        if (!in_array('form_logo', $existing, true)) {
            $pdo->exec("ALTER TABLE `users` ADD COLUMN `form_logo` LONGTEXT DEFAULT NULL AFTER `logo`");
        }
        if (!in_array('display_name', $existing, true)) {
            $pdo->exec("ALTER TABLE `users` ADD COLUMN `display_name` VARCHAR(100) DEFAULT NULL AFTER `form_logo`");
        }
    } catch (Throwable $e) {
        /* Kalau user DB tidak punya izin ALTER, biarkan — endpoint terkait
           akan melempar error yang jelas ("Server error: ...") alih-alih
           gagal diam-diam. */
    }
}

function require_login(): string {
    if (empty($_SESSION['user_id'])) {
        json_out(['ok' => false, 'error' => 'Sesi berakhir, silakan login kembali.'], 401);
    }
    return (string) $_SESSION['user_id'];
}

function gen_id(): string {
    return bin2hex(random_bytes(8)) . dechex(time());
}