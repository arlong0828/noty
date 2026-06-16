<?php
ini_set('display_errors', 1);
error_reporting(E_ALL);

header("Content-Type: application/json");
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Headers: Content-Type");

require_once "../php/config.php";

$data = json_decode(file_get_contents("php://input"));

if (!$data || !isset($data->username) || !isset($data->password)) {
    echo json_encode(['success' => false, 'message' => '缺少帳號或密碼']);
    exit;
}

$email = $data->username;
$password = $data->password;
$now = date("Y-m-d H:i:s");

// 檢查帳號是否已存在
$stmt = $pdo->prepare("SELECT COUNT(*) FROM users WHERE u_mail = ?");
$stmt->execute([$email]);
if ($stmt->fetchColumn() > 0) {
    echo json_encode(['success' => false, 'message' => '該信箱已註冊']);
    exit;
}

// 雜湊密碼
$hashedPassword = password_hash($password, PASSWORD_DEFAULT);

// 寫入新帳號
$stmt = $pdo->prepare("INSERT INTO users (u_mail, password , create_at) VALUES (?, ?, ?)");
$stmt->execute([$email, $hashedPassword,$now]);

echo json_encode(['success' => true, 'message' => '註冊成功']);

?>