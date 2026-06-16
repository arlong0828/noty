<?php
ini_set('display_errors', 1);
error_reporting(E_ALL);
$host = 'localhost';
$dbname = 'noty_db';
$username = 'root';
$password = ''; 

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