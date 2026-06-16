<?php

header('Content-Type: application/json');
require_once("../php/config.php");
$token = $_POST['share'] ?? ($_GET['share'] ?? null);
$u_mail = $_POST['u_mail'] ?? null;
if (!$token || !$u_mail) { echo json_encode(['success'=>false,'message'=>'缺少參數']); exit; }

$stmt = $pdo->prepare("SELECT * FROM shares WHERE token = ? LIMIT 1");
$stmt->execute([$token]);
$share = $stmt->fetch(PDO::FETCH_ASSOC);
if (!$share) { echo json_encode(['success'=>false,'message'=>'無效的分享連結']); exit; }
if ($share['expires_at'] && strtotime($share['expires_at']) < time()) {
  echo json_encode(['success'=>false,'message'=>'分享已過期']); exit;
}

// 加入 collaborators（若不存在）
$up = $pdo->prepare("INSERT IGNORE INTO collaborators (item_type,item_id,u_mail,role) VALUES (?, ?, ?, 'editor')");
$up->execute([$share['item_type'],$share['item_id'],$u_mail]);

echo json_encode(['success'=>true,'item_type'=>$share['item_type'],'item_id'=>$share['item_id']]);