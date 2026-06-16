<?php
ini_set('display_errors', 1);
ini_set('display_startup_errors', 1);
error_reporting(E_ALL);

header("Content-Type: application/json");
require_once("../php/config.php");

try {
    $input = json_decode(file_get_contents("php://input"), true);
    
    if (!isset($input["u_mail"]) || empty($input["u_mail"])) {
        throw new Exception("缺少必要參數：u_mail");
    }

    $u_mail = trim($input["u_mail"]);

    // 取得所有 notebooks
    $stmt = $pdo->prepare("
        SELECT nb_id, nb_name, set_type_id, color, auto_type_name, create_time
        FROM note_books 
        WHERE create_by = ? AND isdelete = 0 
        ORDER BY create_time DESC
    ");
    $stmt->execute([$u_mail]);
    $notebooks_raw = $stmt->fetchAll(PDO::FETCH_ASSOC);



    // 取得所有 notes
    $stmt2 = $pdo->prepare("
        SELECT note_id, note_name, book_id, last_update_time, myfavorite
        FROM notes 
        WHERE create_by = ? AND isdelete = 0 
        ORDER BY create_time DESC
    ");
    $stmt2->execute([$u_mail]);
    $notes = $stmt2->fetchAll(PDO::FETCH_ASSOC);

    // 整理 notebooks map（帶 notes）
    $notebooks_map = [];
    foreach ($notebooks_raw as $notebook) {
        $notebooks_map[$notebook['nb_id']] = [
            'nb_id' => $notebook['nb_id'],
            'nb_name' => $notebook['nb_name'],
            'set_type_id' => isset($notebook['set_type_id']) ? $notebook['set_type_id'] : 0,
            'color' => isset($notebook['color']) ? $notebook['color'] : null,
            'auto_type_name' => isset($notebook['auto_type_name']) ? $notebook['auto_type_name'] : null,
            'create_time' => isset($notebook['create_time']) ? $notebook['create_time'] : null,
            'notes' => []
        ];
    }

    // notes 分類
    $unclassified_notes = [];
    foreach ($notes as $note) {
        $noteData = [
            'note_id' => $note['note_id'],
            'note_name' => $note['note_name'],
            'last_update_time' => $note['last_update_time'],
            'myfavorite' => isset($note['myfavorite']) ? (int)$note['myfavorite'] : 0
        ];

        if (!empty($note['book_id']) && isset($notebooks_map[$note['book_id']])) {
            $notebooks_map[$note['book_id']]['notes'][] = $noteData;
        } else {
            $unclassified_notes[] = $noteData;
        }
    }

    echo json_encode([
        "status" => "success",
        "notebooks" => array_values($notebooks_map),
        "unclassified_notes" => $unclassified_notes
    ]);
} catch (Exception $e) {
    echo json_encode([
        "status" => "error",
        "message" => $e->getMessage()
    ]);
}
?>
