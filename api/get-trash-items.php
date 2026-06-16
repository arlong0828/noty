<?php

header('Content-Type: application/json'); 
require_once("../php/config.php");

$input = json_decode(file_get_contents("php://input"), true);
$u_mail = $input["u_mail"] ?? null;

if (!$u_mail) {
    echo json_encode(['status' => 'error', 'message' => '缺少使用者郵件']);
    exit;
}

try {
    $stmt = $pdo->prepare("
        SELECT tb_id, item_type, item_id, item_name, deleted_time, book_id, set_type_id
        FROM trash_bin 
        WHERE deleted_by = :deleted_by
    ");
    $stmt->execute(['deleted_by' => $u_mail]);
    $trashItems = $stmt->fetchAll(PDO::FETCH_ASSOC);

    echo json_encode(['status' => 'success', 'trash_items' => $trashItems]);
} catch (PDOException $e) {
    echo json_encode([
        'status' => 'error',
        'message' => '查詢失敗',
        'error' => $e->getMessage()
    ]);
}