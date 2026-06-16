<?php
header("Content-Type: application/json");
require_once("../php/config.php");

$input = json_decode(file_get_contents("php://input"), true);
$u_mail = $input["u_mail"] ?? null;
$item_type = $input["item_type"] ?? null;
$item_id = $input["item_id"] ?? null;

// 檢查是否已收藏
$stmt = $pdo->prepare("SELECT fav_id FROM favorites WHERE u_mail = ? AND item_type = ? AND item_id = ?");
$stmt->execute([$u_mail, $item_type, $item_id]);
$fav_id = $stmt->fetchColumn();

if ($fav_id) {
    // 已存在 → 刪除
    $pdo->prepare("DELETE FROM favorites WHERE fav_id = ?")->execute([$fav_id]);
    echo json_encode(["status" => "removed", "is_favorite" => false]);
} else {
    // 不存在 → 新增
    $stmt = $pdo->prepare("INSERT INTO favorites (u_mail, item_type, item_id, create_time) VALUES (?, ?, ?, NOW())");
    $stmt->execute([$u_mail, $item_type, $item_id]);
    echo json_encode(["status" => "added", "is_favorite" => true]);
}

?>