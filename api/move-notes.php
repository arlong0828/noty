<?php
require_once("../php/config.php");

$raw = file_get_contents("php://input");
$input = json_decode($raw, true);

if (!is_array($input)) {
    echo json_encode(['status'=>'error','message'=>'無效的 JSON 格式']); exit;
}

$note_ids = $input['note_ids'] ?? [];
$nb_id = $input['nb_id'] ?? '';
$u_mail = $input['u_mail'] ?? '';

if (!$note_ids || !$nb_id || !$u_mail) {
    echo json_encode(['status'=>'error','message'=>'缺少參數']); exit;
}

$in = str_repeat('?,', count($note_ids) - 1) . '?';
$sql = "UPDATE notes SET book_id = ? WHERE note_id IN ($in) AND create_by = ?";
$stmt = $pdo->prepare($sql);
$params = array_merge([$nb_id], $note_ids, [$u_mail]);
$stmt->execute($params);

echo json_encode(['status'=>'success']);
?>
