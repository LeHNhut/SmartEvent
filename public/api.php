<?php
require_once __DIR__ . '/../includes/reports.php';
startSession();
header('Content-Type: application/json; charset=utf-8');
try {
    $u = currentUser();
    $action = (string) ($_GET['action'] ?? 'workspace');
    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        if ($action === 'workspace') {
            $result = workspace($u);
        } elseif ($action === 'directory') {
            $result = directorySearch($u, $_GET);
        } elseif ($action === 'report' || $action === 'csv') {
            $result = reportData($u, $_GET);
            if ($action === 'csv') {
                header('Content-Type: text/csv; charset=utf-8');
                header('Content-Disposition: attachment; filename="smartevent-gio-hoat-dong.csv"');
                echo "\xEF\xBB\xBF";
                $f = fopen('php://output', 'w');
                fputcsv($f, ['MSSV', 'Họ tên', 'Số ca hoàn thành', 'Giờ thực tế', 'Điểm uy tín'], ',', '"', '');
                foreach ($result['people'] as $p) {
                    $cells = [$p['student_code'], $p['name'], $p['done'], $p['hours'], $p['reputation']];
                    foreach ($cells as &$cell) {
                        if (preg_match('/^[\s]*[=+@-]/u', (string) $cell)) {
                            $cell = "'" . $cell;
                        }
                    }
                    unset($cell);
                    fputcsv($f, $cells, ',', '"', '');
                }
                exit();
            }
        } elseif ($action === 'proposal' || $action === 'eligible') {
            $eid = (int) ($_GET['event_id'] ?? 0);
            ownEvent($u, $eid);
            if ($action === 'proposal') {
                $result = suggestAssignments($eid);
            } else {
                $ctx = scheduleContext($eid);
                $sid = (int) ($_GET['shift_id'] ?? 0);
                if (!isset($ctx['shifts'][$sid])) {
                    fail('Ca không thuộc sự kiện.');
                }
                $result = getEligibleVolunteers($ctx, $sid);
            }
        } elseif ($action === 'candidates') {
            $id = (int) ($_GET['id'] ?? 0);
            [$r, $a] = absenceInfo($id);
            ownEvent($u, $a['event_id']);
            $result = findReplacement($id);
        } else {
            fail('Không tìm thấy chức năng.', 404);
        }
    } elseif ($_SERVER['REQUEST_METHOD'] === 'POST') {
        csrf();
        $v = json_decode(file_get_contents('php://input'), true, 64, JSON_THROW_ON_ERROR);
        if (!is_array($v)) {
            fail('Dữ liệu không hợp lệ.');
        }
        if ($action === 'logout') {
            $_SESSION = [];
            session_destroy();
            $result = true;
        } else {
            $result = atomic(function () use ($u, $v, $action) {
                $u = currentUser();
                if (in_array($action, ['assign', 'unassign', 'publish', 'apply_proposal'], true)) {
                    dispatchAction($u, $action, $v);
                } elseif (
                    in_array(
                        $action,
                        [
                            'checkin',
                            'checkout',
                            'mark_absent',
                            'evaluate',
                            'confirm',
                            'absence',
                            'absence_review',
                            'invite',
                            'reply',
                            'standby',
                            'seen',
                        ],
                        true,
                    )
                ) {
                    operationAction($u, $action, $v);
                } elseif (
                    in_array(
                        $action,
                        [
                            'register',
                            'review',
                            'profile_save',
                            'available_add',
                            'available_delete',
                            'event_save',
                            'event_delete',
                            'department_save',
                            'department_delete',
                            'position_save',
                            'position_delete',
                            'shift_save',
                            'shift_delete',
                            'skill_save',
                            'skill_delete',
                            'account_save',
                        ],
                        true,
                    )
                ) {
                    manageCatalog($u, $action, $v);
                } else {
                    fail('Không tìm thấy thao tác.', 404);
                }
                return true;
            });
        }
    } else {
        fail('Phương thức không được hỗ trợ.', 405);
    }
    echo json_encode(['ok' => true, 'data' => $result], JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
} catch (Throwable $e) {
    $code = 500;
    $message = 'Không thể xử lý yêu cầu. Vui lòng thử lại.';
    if ($e instanceof DomainException) {
        $code = $e->getCode() ?: 422;
        $message = $e->getMessage();
    } elseif ($e instanceof JsonException) {
        $code = 400;
        $message = 'Dữ liệu JSON không hợp lệ.';
    } elseif ($e instanceof PDOException && $e->getCode() === '23000') {
        $code = 409;
        $message = 'Dữ liệu đã tồn tại hoặc đang được sử dụng trong lịch sử nghiệp vụ.';
    } else {
        error_log($e->getMessage());
    }
    http_response_code($code);
    echo json_encode(['ok' => false, 'error' => $message], JSON_UNESCAPED_UNICODE);
}
