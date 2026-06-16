<?php    
ini_set('display_errors', 1);
error_reporting(E_ALL);
header("Content-Type: application/json");
require_once("../php/config.php");

$data = json_decode(file_get_contents('php://input'), true);

if (!isset($data['nb_id']) || !isset($data['notebook_name']) || !isset($data['u_mail']) || !isset($data['set_type_id'])) {
    echo json_encode([
        'status' => 'error',
        'message' => '缺少參數',
        'received' => $data
    ]);
    exit;
}

$nb_id = $data['nb_id'];
$notebook_name = $data['notebook_name'];
$u_mail = $data['u_mail'];
$set_type_id = $data['set_type_id'];
$color = $set_type_id === 'none' ? ($data['color'] ?? null) : null;
$auto_type_name = $set_type_id === 'none' ? ($data['auto_type_name'] ?? null) : null;
$last_update_time = date("Y-m-d H:i:s");

try {
    $stmt = $pdo->prepare("UPDATE note_books SET nb_name = :notebook_name, set_type_id = :set_type_id, color = :color, auto_type_name = :auto_type_name, last_update_time = :last_update_time WHERE nb_id = :nb_id AND create_by = :create_by");
    $stmt->execute([
        ':notebook_name' => $notebook_name,
        ':set_type_id' => $set_type_id,
        ':color' => $color,
        ':auto_type_name' => $auto_type_name,
        ':nb_id' => $nb_id,
        ':create_by' => $u_mail,
        ':last_update_time' => $last_update_time
    ]);

    if ($stmt->rowCount() > 0) {
        echo json_encode(['status' => 'success']);
    } else {
        echo json_encode([
            'status' => 'fail',
            'message' => '無變更資料',
            'debug_nb_id' => $nb_id,
            'debug_u_mail' => $u_mail
        ]);
    }
} catch (PDOException $e) {
    echo json_encode([
        'status' => 'error',
        'message' => '資料庫錯誤',
        'error' => $e->getMessage()
    ]);
}

?>