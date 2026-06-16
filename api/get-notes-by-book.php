<?php
header("Content-Type: application/json");
require_once("../php/config.php");

try {
    $input = json_decode(file_get_contents("php://input"), true);

    if (!isset($input["book_id"], $input["u_mail"])) {
        throw new Exception("缺少 book_id 或 u_mail");
    }

    $book_id = $input["book_id"];
    $u_mail = $input["u_mail"];

    $stmt = $pdo->prepare("SELECT note_id, note_name FROM notes WHERE book_id = ? AND create_by = ? AND isdelete = 0 ORDER BY last_update_time DESC");
    $stmt->execute([$book_id, $u_mail]);

    $notes = $stmt->fetchAll(PDO::FETCH_ASSOC);

    echo json_encode([
        "status" => "success",
        "notes" => $notes
    ]);
} catch (Exception $e) {
    echo json_encode([
        "status" => "error",
        "message" => $e->getMessage()
    ]);
}
?>
