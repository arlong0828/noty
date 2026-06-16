<?php
header("Content-Type: application/json");
require_once("../php/config.php");

try {
    $input = json_decode(file_get_contents("php://input"), true);
    $u_mail = $input["u_mail"] ?? null;

    if (!$u_mail) {
        throw new Exception("缺少 u_mail");
    }

    // 取得該用戶的所有筆記本
    $stmt = $pdo->prepare("SELECT * FROM note_books WHERE create_by = :create_by AND isdelete = 0 ORDER BY last_update_time DESC");
    $stmt->execute(["create_by" => $u_mail]);
    $notebooks = $stmt->fetchAll(PDO::FETCH_ASSOC);


    foreach ($notebooks as &$notebook) {
        $stmtNotes = $pdo->prepare("SELECT note_id, note_name FROM notes WHERE book_id = :book_id AND isdelete = 0 ORDER BY last_update_time DESC");
        $stmtNotes->execute(["book_id" => $notebook["nb_id"]]);
        $notebook["notes"] = $stmtNotes->fetchAll(PDO::FETCH_ASSOC);
    }

    echo json_encode([
        "status" => "success",
        "notebooks" => $notebooks
    ]);
} catch (Exception $e) {
    echo json_encode([
        "status" => "error",
        "message" => $e->getMessage()
    ]);
}
