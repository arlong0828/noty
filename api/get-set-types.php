<?php
header("Content-Type: application/json");
require_once("../php/config.php");

$stmt = $pdo->query("SELECT set_type_id, set_type_name FROM set_type");
echo json_encode($stmt->fetchAll(PDO::FETCH_ASSOC));

?>