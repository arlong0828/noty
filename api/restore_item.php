<?php
header('Content-Type: application/json');
require_once("../php/config.php");

// 使用 JSON 格式接收 POST 資料
$input = json_decode(file_get_contents("php://input"), true);
$item_id = $input['item_id'] ?? null;
$item_type = $input['item_type'] ?? null;

if (!$item_id || !$item_type) {
    echo json_encode(['success' => false, 'message' => '缺少必要參數']);
    exit;
}

try {
    if ($item_type === 'note') {
        $query = "UPDATE notes SET isdelete = 0 WHERE note_id = ?";
    } elseif ($item_type === 'notebook') {
        // 1. 恢復筆記本
        $stmt = $pdo->prepare("UPDATE note_books SET isdelete=0 WHERE nb_id=?");
        $stmt->execute([$item_id]);
        // 2. 恢復該筆記本下所有筆記
        $stmt2 = $pdo->prepare("UPDATE notes SET isdelete=0 WHERE book_id=?");
        $stmt2->execute([$item_id]);
        // 3. 從垃圾桶移除該筆記本及其所有筆記
        $stmt3 = $pdo->prepare("DELETE FROM trash_bin WHERE (item_type='notebook' AND item_id=?) OR (item_type='note' AND book_id=?)");
        $stmt3->execute([$item_id, $item_id]);
        echo json_encode(['success'=>true]);
        exit;
    } else {
        echo json_encode(['success' => false, 'message' => '無效的 item_type']);
        exit;
    }

    $stmt = $pdo->prepare($query);
    $stmt->execute([$item_id]);

    // 從 trash_bin 資料表中移除該項目
    $trash_query = "DELETE FROM trash_bin WHERE item_id = ? AND item_type = ?";
    $trash_stmt = $pdo->prepare($trash_query);
    $trash_stmt->execute([$item_id, $item_type]);

    echo json_encode(['success' => true]);
} catch (PDOException $e) {
    echo json_encode(['success' => false, 'message' => '資料庫操作失敗', 'error' => $e->getMessage()]);
}
?>