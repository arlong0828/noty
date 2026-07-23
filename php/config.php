<?php
ini_set('display_errors', 1);
error_reporting(E_ALL);
$host = getenv('DB_HOST') ?: 'localhost';
$dbname = getenv('DB_NAME') ?: 'noty_db';
$username = getenv('DB_USER') ?: 'root';
$password = getenv('DB_PASSWORD') ?: '';

// 保留 mysqli API 所使用的變數名稱。
$db_host = $host;
$db_name = $dbname;
$db_user = $username;
$db_pass = $password;

try {
    $pdo = new PDO("mysql:host=$host;dbname=$dbname;charset=utf8", $username, $password);
    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
} catch (PDOException $e) {
    // 直接印出錯誤（方便除錯）
    echo json_encode([
        'success' => false,
        'message' => '資料庫連線錯誤',
        'error' => $e->getMessage()
    ]);
    exit;
}
?>
