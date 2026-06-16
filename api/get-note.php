<?php
header("Content-Type: application/json");
require_once("../php/config.php");

try {
    $input = json_decode(file_get_contents("php://input"), true);
    if (!isset($input["note_id"]) || !isset($input["u_mail"])) {
        throw new Exception("缺少 note_id 或 u_mail");
    }

    $note_id = $input["note_id"];
    $u_mail = $input["u_mail"];

    // 取得指定筆記，並限定 create_by = 使用者
    $stmt = $pdo->prepare("
        SELECT 
            note_id,
            note_name,
            content,
            create_by,
            create_time,
            book_id,
            isdelete,
            last_update_time,
            myfavorite
        FROM notes
        WHERE note_id = :note_id AND isdelete != '1' AND create_by = :u_mail
    ");
    $stmt->execute([
        ":note_id" => $note_id,
        ":u_mail" => $u_mail
    ]);
    $note = $stmt->fetch(PDO::FETCH_ASSOC);

    if (!$note) {
        throw new Exception("找不到該筆記");
    }

    // 取得所有該使用者的筆記本與底下筆記
    $stmt = $pdo->prepare("
        SELECT 
            b.nb_id, 
            b.nb_name,
            n.note_id,
            n.note_name,
            n.isdelete
        FROM note_books b
        LEFT JOIN notes n 
            ON b.nb_id = n.book_id AND n.isdelete != '1' AND n.create_by = :u_mail
        WHERE b.isdelete != '1' AND b.create_by = :u_mail
        ORDER BY b.last_update_time DESC, n.last_update_time DESC
    ");
    $stmt->execute([":u_mail" => $u_mail]);
    $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);

    $notebooks = [];
    foreach ($rows as $row) {
        $nb_id = $row["nb_id"];
        if (!isset($notebooks[$nb_id])) {
            $notebooks[$nb_id] = [
                "nb_id" => $nb_id,
                "nb_name" => $row["nb_name"],
                "notes" => []
            ];
        }

        if (!empty($row["note_id"])) {
            $notebooks[$nb_id]["notes"][] = [
                "note_id" => $row["note_id"],
                "note_name" => $row["note_name"]
            ];
        }
    }

    $notebooks = array_values($notebooks);

    // 取得未歸類筆記（book_id 為 NULL 或 0）且為該使用者建立
    $stmt = $pdo->prepare("
        SELECT note_id, note_name
        FROM notes
        WHERE (book_id IS NULL OR book_id = '0') AND isdelete != '1' AND create_by = ?
        ORDER BY last_update_time DESC
    ");
    $stmt->execute([$u_mail]);
    $unclassified_notes = $stmt->fetchAll(PDO::FETCH_ASSOC);

    echo json_encode([
        "status" => "success",
        "note" => $note,
        "notebooks" => $notebooks,
        "unclassified_notes" => $unclassified_notes
    ]);

} catch (Exception $e) {
    echo json_encode([
        "status" => "error",
        "message" => $e->getMessage()
    ]);
}
