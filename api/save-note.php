<?php
header("Content-Type: application/json");
require_once("../php/config.php");

date_default_timezone_set("Asia/Taipei");
error_reporting(E_ALL);
ini_set("display_errors", 0);

try {
    $input = json_decode(file_get_contents("php://input"), true);

    if (!isset($input["note_id"], $input["note_name"], $input["content"], $input["u_mail"])) {
        throw new Exception("缺少必要欄位");
    }

    $note_id = $input["note_id"];
    $note_name = $input["note_name"];
    $content = $input["content"];
    $u_mail = $input["u_mail"];
    $update_time = date("Y-m-d H:i:s");
    $myfavorite = isset($input["myfavorite"]) ? $input["myfavorite"] : 0;

    // 預備更新語句，加上使用者驗證
    $stmt = $pdo->prepare("UPDATE notes SET note_name = ?, content = ?, last_update_time = ?, myfavorite = ? WHERE note_id = ? AND create_by = ?");
    $stmt->execute([$note_name, $content, $update_time, $myfavorite, $note_id, $u_mail]);

    echo json_encode([
        "status" => "success",
        "message" => "筆記已儲存"
    ]);
} catch (Exception $e) {
    echo json_encode([
        "status" => "error",
        "message" => $e->getMessage()
    ]);
}
?>
