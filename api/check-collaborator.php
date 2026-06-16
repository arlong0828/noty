<?php
header('Content-Type: application/json');
require_once("../php/config.php");

$item_type = $_POST['item_type'] ?? '';
$item_id = $_POST['item_id'] ?? '';
$u_mail  = $_POST['u_mail'] ?? '';

if (!$item_type || !$item_id || !$u_mail) {
    echo json_encode(['success'=>false,'message'=>'缺少參數']); exit;
}

$stmt = $pdo->prepare("SELECT 1 FROM collaborators WHERE item_type = ? AND item_id = ? AND u_mail = ? LIMIT 1");
$stmt->execute([$item_type, $item_id, $u_mail]);
$ok = (bool)$stmt->fetchColumn();

echo json_encode(['success'=>$ok]);