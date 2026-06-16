<?php
header('Content-Type: application/json');
require_once("../php/config.php");

$item_id = $_POST['item_id'];
$item_type = $_POST['item_type']; // 'note' 或 'notebook'
$u_mail = $_POST['u_mail'] ?? null;

if ($item_type === 'note') {
    // 刪除單一筆記
    $query = "UPDATE notes SET isdelete = 1 WHERE note_id = ?";
    $stmt = $pdo->prepare($query);
    $stmt->execute([$item_id]);

    // 加入垃圾桶
    $trash_query = "
        INSERT INTO trash_bin (item_type, item_id, item_name, deleted_by, deleted_time, book_id)
        SELECT ?, ?, note_name, ?, NOW(), book_id FROM notes WHERE note_id = ?
    ";
    $trash_stmt = $pdo->prepare($trash_query);
    $trash_stmt->execute([$item_type, $item_id, $u_mail, $item_id]);

} elseif ($item_type === 'notebook') {
    // 刪除筆記本
    $query = "UPDATE note_books SET isdelete = 1 WHERE nb_id = ?";
    $stmt = $pdo->prepare($query);
    $stmt->execute([$item_id]);

    // 同時刪除該筆記本下所有筆記
    $query_notes = "UPDATE notes SET isdelete = 1 WHERE book_id = ?";
    $stmt_notes = $pdo->prepare($query_notes);
    $stmt_notes->execute([$item_id]);

    // 加入垃圾桶（筆記本本身）
    // 加入垃圾桶（筆記本本身，帶 set_type_id）
    $trash_query_nb = "
        INSERT INTO trash_bin (item_type, item_id, item_name, deleted_by, deleted_time, set_type_id)
        SELECT ?, ?, nb_name, ?, NOW(), set_type_id FROM note_books WHERE nb_id = ?
    ";
    $trash_stmt_nb = $pdo->prepare($trash_query_nb);
    $trash_stmt_nb->execute(['notebook', $item_id, $u_mail, $item_id]);

    // 加入垃圾桶（所有筆記，帶上 book_id）
    $trash_query_notes = "
        INSERT INTO trash_bin (item_type, item_id, item_name, deleted_by, deleted_time, book_id)
        SELECT 'note', note_id, note_name, ?, NOW(), book_id FROM notes WHERE book_id = ?
    ";
    $trash_stmt_notes = $pdo->prepare($trash_query_notes);
    $trash_stmt_notes->execute([$u_mail, $item_id]);

}

echo json_encode(['success' => true]);
?>