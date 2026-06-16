<?php
header("Content-Type: application/json");
require_once("../php/config.php");
date_default_timezone_set("Asia/Taipei");

try {
    $input = json_decode(file_get_contents("php://input"), true);

    if (!isset($input["note_id"]) || !isset($input["u_mail"])) {
        throw new Exception("缺少 note_id 或 u_mail");
    }

    $note_id = $input["note_id"];
    $u_mail = $input["u_mail"];

    // 1. 查詢原始筆記
    $stmt = $pdo->prepare("SELECT note_name, content, book_id FROM notes WHERE note_id = :note_id");
    $stmt->execute(['note_id' => $note_id]);
    $note = $stmt->fetch(PDO::FETCH_ASSOC);

    if (!$note) {
        throw new Exception("找不到原始筆記");
    }

    // 2. 產生新 note_id
    $prefix = explode("@", $u_mail)[0];
    $today = date("Ymd");
    $stmt = $pdo->prepare("SELECT COUNT(*) FROM notes WHERE note_id LIKE :pattern");
    $stmt->execute(['pattern' => "{$prefix}_{$today}_%"]);
    $count = $stmt->fetchColumn();
    $newId = "{$prefix}_{$today}_" . ($count + 1);

    // 3. 新筆記名稱加上「 - 副本」
    $newName = $note["note_name"] . " - 副本";
    $now = date("Y-m-d H:i:s");

    // 4. 寫入新資料
    $stmt = $pdo->prepare("
        INSERT INTO notes (note_id, note_name, content, create_by, create_time, book_id, isdelete, last_update_time)
        VALUES (:id, :name, :content, :create_by, :create_time, :book_id, 0, :update_time)
    ");
    $stmt->execute([
        'id' => $newId,
        'name' => $newName,
        'content' => $note["content"],
        'create_by' => $u_mail,
        'create_time' => $now,
        'book_id' => $note["book_id"],
        'update_time' => $now
    ]);

    echo json_encode([
        "status" => "success",
        "note_id" => $newId
    ]);
} catch (Exception $e) {
    echo json_encode([
        "status" => "error",
        "message" => $e->getMessage()
    ]);
}
