<?php

header('Content-Type: application/json');
require_once("../php/config.php");
$data = json_decode(file_get_contents('php://input'), true);
$item_type = $data['item_type'] ?? null; // note 或 notebook
$item_id = $data['item_id'] ?? null;
$u_mail = $data['u_mail'] ?? null;
$expires = $data['expires_at'] ?? null; // 可選

if (!$item_type || !$item_id || !$u_mail) {
  echo json_encode(['status'=>'error','message'=>'缺少參數']); exit;
}

$token = bin2hex(random_bytes(16));
try {
  $stmt = $pdo->prepare("INSERT INTO shares (token, item_type, item_id, created_by, expires_at) VALUES (?, ?, ?, ?, ?)");
  $stmt->execute([$token, $item_type, $item_id, $u_mail, $expires]);
  // 建立分享連結（請改成你的 domain）
  $link = sprintf("%s/edit-%s.html?%s_id=%d&share=%s",
           (isset($_SERVER['HTTPS']) ? 'https://' : 'http://') . $_SERVER['HTTP_HOST'],
           $item_type,
           $item_type === 'note' ? 'note' : 'nb',
           $item_id,
           $token);
  echo json_encode(['status'=>'success','token'=>$token,'link'=>$link]);
} catch(PDOException $e) {
  echo json_encode(['status'=>'error','message'=>$e->getMessage()]);
}