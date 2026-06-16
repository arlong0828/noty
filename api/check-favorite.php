<?php
header("Content-Type: application/json");
require_once("../php/config.php");

$input = json_decode(file_get_contents("php://input"), true);
$u_mail = $input["u_mail"] ?? null;
$item_type = $input["item_type"] ?? null;
$item_id = $input["item_id"] ?? null;

$stmt = $pdo->prepare("SELECT 1 FROM favorites WHERE u_mail = ? AND item_type = ? AND item_id = ?");
$stmt->execute([$u_mail, $item_type, $item_id]);
$is_favorite = $stmt->fetchColumn() ? true : false;

echo json_encode(["is_favorite" => $is_favorite]);

?>