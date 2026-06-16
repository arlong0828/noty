<?php
ini_set('display_errors', 1);
error_reporting(E_ALL);

header("Content-Type: application/json");
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Headers: Content-Type");

require_once "../php/config.php";

// 除錯：確認是否有接收到 raw input
$dataRaw = file_get_contents("php://input");

if (empty($dataRaw)) {
    echo json_encode([
        'success' => false,
        'message' => 'php://input 是空的',
        'suggestion' => '確認 fetch 是否為 POST 且有 JSON body'
    ]);
    exit;
}

$data = json_decode($dataRaw);

if (!$data || !isset($data->username) || !isset($data->password)) {
    echo json_encode([
        'success' => false,
        'message' => 'JSON 解碼失敗或缺少欄位',
        'raw' => $dataRaw
    ]);
    exit;
}

$username = $data->username;
$password = $data->password;

$stmt = $pdo->prepare("SELECT * FROM users WHERE u_mail = ?");
$stmt->execute([$username]);
$user = $stmt->fetch(PDO::FETCH_ASSOC);

if ($user && password_verify($password, $user['password'])) {
    echo json_encode(['success' => true, 'user' => $user]);
} else {
    http_response_code(401);
    echo json_encode(['success' => false, 'message' => '帳號或密碼錯誤']);
}
?>
