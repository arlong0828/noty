<?php
header("Content-Type: application/json");
require_once("../php/config.php");

$input = json_decode(file_get_contents("php://input"), true);
$u_mail = $input["u_mail"] ?? null;
$item_type = $input["item_type"] ?? null;

$stmt = $pdo->prepare("SELECT item_id FROM favorites WHERE u_mail = ? AND item_type = ?");
$stmt->execute([$u_mail, $item_type]);

$fav_ids = $stmt->fetchAll(PDO::FETCH_COLUMN);

echo json_encode(["favorite_ids" => $fav_ids]);

?>