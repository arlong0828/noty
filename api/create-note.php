<?php
header("Content-Type: application/json");
require_once("../php/config.php");  // 包含 $pdo

date_default_timezone_set("Asia/Taipei");

try {
    $input = json_decode(file_get_contents("php://input"), true);

    if (!isset($input["u_mail"])) {
        throw new Exception("缺少 u_mail");
    }

    $u_mail = $input["u_mail"];
    $note_name = "未命名筆記";
    $content = "";
    // 新增：接收 nb_id，如果沒傳就為 null
    $book_id = isset($input["nb_id"]) ? $input["nb_id"] : null;
    $now = date("Y-m-d H:i:s");

    // 建立 note_id（格式：帳號前綴 + 日期 + 流水號）
    $prefix = explode("@", $u_mail)[0];
    $today = date("Ymd");

    $stmt = $pdo->prepare("SELECT COUNT(*) FROM notes WHERE note_id LIKE :pattern");
    $stmt->execute(['pattern' => "{$prefix}_{$today}_%"]);
    $count = $stmt->fetchColumn();
    $newId = "{$prefix}_{$today}_" . ($count + 1);

    // 插入資料
    $stmt = $pdo->prepare("
        INSERT INTO notes (note_id, note_name, content, create_by, create_time, book_id, isdelete, last_update_time)
        VALUES (:id, :name, :content, :create_by, :create_time, :book_id, 0, :update_time)
    ");
    $stmt->execute([
        'id' => $newId,
        'name' => $note_name,
        'content' => $content,
        'create_by' => $u_mail,
        'create_time' => $now,
        'book_id' => $book_id, // 這裡寫入指定的 notebook id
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