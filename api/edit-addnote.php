<?php
ini_set('display_errors', 1);
error_reporting(E_ALL);
header("Content-Type: application/json");
require_once("../php/config.php");

$input = json_decode(file_get_contents("php://input"), true);

if (!isset($input['u_mail'])) {
    echo json_encode(["status" => "error", "message" => "缺少 u_mail"]);
    exit;
}

$u_mail = $input['u_mail'];
$getallnotebooks = isset($input['nb_id']) && $input['nb_id'] !== '' ? $input['nb_id'] : null;
$note_name = "未命名筆記";

$date = date("Ymd");

// 查詢今天已建立多少筆筆記
$stmtCount = $pdo->prepare("SELECT COUNT(*) as cnt FROM notes WHERE note_id LIKE :prefix");
$prefix = $u_mail . '_' . $date . '_%';
$stmtCount->execute([':prefix' => $prefix]);
$countResult = $stmtCount->fetch(PDO::FETCH_ASSOC);
$serial = str_pad($countResult['cnt'] + 1, 3, '0', STR_PAD_LEFT);
$note_id = "{$u_mail}_{$date}_{$serial}";


$stmt = $pdo->prepare("
    INSERT INTO notes (note_id, note_name, content, create_by, book_id, create_time, last_update_time)
    VALUES (:note_id, :note_name, '', :u_mail, :book_id, NOW(), NOW())
");

$success = $stmt->execute([
    ':note_id' => $note_id,
    ':note_name' => $note_name,
    ':u_mail' => $u_mail,
    ':book_id' => $getallnotebooks
]);

if ($success) {
    echo json_encode([
        "status" => "success",
        "note_id" => $note_id,
        "note_name" => $note_name
    ]);
} else {
    echo json_encode([
        "status" => "error",
        "message" => "無法新增筆記"
    ]);
}
