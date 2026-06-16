<?php
header("Content-Type: application/json");
ini_set("display_errors", 1);
error_reporting(E_ALL);

require_once("../php/config.php");

try {
    $input = json_decode(file_get_contents("php://input"), true);
    if (!isset($input["u_mail"])) {
        throw new Exception("缺少 u_mail");
    }

    $u_mail = $input["u_mail"];

    // 取得所有筆記
    $stmt = $pdo->prepare("SELECT * FROM notes WHERE create_by = :mail AND isdelete = 0 ORDER BY last_update_time DESC");
    $stmt->execute(["mail" => $u_mail]);
    $allNotes = $stmt->fetchAll(PDO::FETCH_ASSOC);

    $notes = [];
    $notebooks = [];

    foreach ($allNotes as $note) {
        if (empty($note["book_id"])) {
            $notes[] = $note;
        } else {
            if (!isset($notebooks[$note["book_id"]])) {
                $notebooks[$note["book_id"]] = [
                    "name" => "未命名筆記本",
                    "notes" => []
                ];
            }
            $notebooks[$note["book_id"]]["notes"][] = $note;
        }
    }

    echo json_encode([
        "status" => "success",
        "notes" => $notes,
        "notebooks" => array_values($notebooks)
    ]);
} catch (Exception $e) {
    echo json_encode([
        "status" => "error",
        "message" => $e->getMessage()
    ]);
}
?>
