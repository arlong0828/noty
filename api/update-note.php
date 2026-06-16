<?php
header('Content-Type: application/json');
require_once("../php/config.php");

date_default_timezone_set("Asia/Taipei");
error_reporting(E_ALL);
ini_set("display_errors", 0);

try {
    $input = json_decode(file_get_contents("php://input"), true);

    if (!isset($input["note_id"]) || !isset($input["title"]) || !isset($input["content"])) {
        throw new Exception("缺少必要欄位");
    }

    $note_id = $input["note_id"];
    $title = $input["title"];
    $content = $input["content"];
    $now = date("Y-m-d H:i:s");

    $conn = new mysqli($db_host, $db_user, $db_pass, $db_name);
    $conn->set_charset("utf8mb4");

    if ($conn->connect_error) {
        throw new Exception("資料庫連線失敗：" . $conn->connect_error);
    }

    $stmt = $conn->prepare("UPDATE notes SET note_name = ?, content = ?, last_update_time = ? WHERE note_id = ?");
    $stmt->bind_param("ssss", $title, $content, $now, $note_id);

    if ($stmt->execute()) {
        echo json_encode(["status" => "success", "message" => "筆記已更新"]);
    } else {
        throw new Exception("更新失敗：" . $stmt->error);
    }

} catch (Exception $e) {
    echo json_encode(["status" => "error", "message" => $e->getMessage()]);
}
