<?php
header("Content-Type: application/json");
require_once("../php/config.php");

try {
    $input = json_decode(file_get_contents("php://input"), true);
    if (!isset($input["note_id"], $input["new_book_id"])) {
        throw new Exception("缺少必要欄位");
    }

    $note_id = $input["note_id"];
    $new_book_id = $input["new_book_id"];

    $stmt = $pdo->prepare("UPDATE notes SET book_id = ?, last_update_time = NOW() WHERE note_id = ?");
    $stmt->execute([$new_book_id, $note_id]);

    // 查筆記本名稱
    $stmt2 = $pdo->prepare("SELECT nb_name FROM note_books WHERE nb_id = ?");
    $stmt2->execute([$new_book_id]);
    $notebook = $stmt2->fetch(PDO::FETCH_ASSOC);
    $notebookName = $notebook["nb_name"] ?? "未放置於筆記本";

    echo json_encode([
        "status" => "success",
        "notebook_name" => $notebookName
    ]);
} catch (Exception $e) {
    echo json_encode([
        "status" => "error",
        "message" => $e->getMessage()
    ]);
}
?>
