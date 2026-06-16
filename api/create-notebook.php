<?php
header("Content-Type: application/json");
require_once("../php/config.php");

try {
    $input = json_decode(file_get_contents("php://input"), true);
    if (!isset($input["notebook_name"]) || !isset($input["u_mail"])) {
        throw new Exception("缺少 notebook_name 或 u_mail");
    }

    $notebookName = trim($input["notebook_name"]);
    $userMail = trim($input["u_mail"]);

    if ($notebookName === "" || $userMail === "") {
        throw new Exception("筆記本名稱或信箱不得為空");
    }

    // 取信箱 @ 前
    $mailPrefix = explode("@", $userMail)[0];

    // 使用者mail前綴 + 'notebook' + 時間字串
    $datetimeStr = date("YmdHis"); // e.g. 20250420180130
    $nb_id = $mailPrefix . "notebook" . $datetimeStr;
    $set_type_id = $input['set_type_id'] ?? null;
    $color = $set_type_id === 'none' ? ($input['color'] ?? null) : null;
    $auto_type_name = $set_type_id === 'none' ? ($input['auto_type_name'] ?? null) : null;
    $create_by = $userMail;
    $create_time = date("Y-m-d H:i:s");
    $last_update_time = $create_time;

    $stmt = $pdo->prepare("INSERT INTO note_books (nb_id, nb_name, create_by, create_time, set_type_id, color, auto_type_name, last_update_time, isdelete) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)");
    $stmt->execute([$nb_id, $notebookName, $create_by, $create_time, $set_type_id, $color, $auto_type_name, $last_update_time]);

    echo json_encode([
        "status" => "success",
        "nb_id" => $nb_id,
        "notebook_name" => $notebookName
    ]);
} catch (Exception $e) {
    echo json_encode([
        "status" => "error",
        "message" => $e->getMessage()
    ]);
}
?>
