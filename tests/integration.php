<?php
declare(strict_types=1);
require_once __DIR__ . '/../includes/reports.php';
if (PHP_SAPI !== 'cli' || !str_ends_with((string) getenv('DB_NAME'), '_test')) {
    fwrite(STDERR, "Chỉ chạy trên CSDL thử nghiệm có tên kết thúc bằng _test.\n");
    exit(2);
}
if (($argv[1] ?? '') === 'worker') {
    [$script, $mode, $sid, $uid, $event] = $argv;
    try {
        $id = atomic(fn() => assignVolunteer((int) $event, (int) $sid, (int) $uid));
        echo "OK $id";
    } catch (DomainException $e) {
        echo 'BLOCK ' . $e->getMessage();
    }
    exit();
}
function expect(bool $yes, string $why = 'Giá trị không khớp'): void
{
    if (!$yes) {
        throw new RuntimeException($why);
    }
}
function denied(callable $run, string $part = ''): void
{
    try {
        $run();
    } catch (DomainException $e) {
        expect($part === '' || str_contains($e->getMessage(), $part), $e->getMessage());
        return;
    }
    throw new RuntimeException('Thiếu lỗi nghiệp vụ.');
}
// Cùng dữ liệu nền cho từng trường hợp. Rollback cả khi assertion lỗi.
function fixture(callable $run): void
{
    db()->beginTransaction();
    try {
        $run();
    } finally {
        db()->rollBack();
    }
}
function race(array $jobs): array
{
    $workers = [];
    foreach ($jobs as [$sid, $uid, $eid]) {
        $proc = proc_open(
            [PHP_BINARY, __FILE__, 'worker', (string) $sid, (string) $uid, (string) $eid],
            [1 => ['pipe', 'w'], 2 => ['pipe', 'w']],
            $pipes,
        );
        $workers[] = [$proc, $pipes];
    }
    $results = [];
    foreach ($workers as [$proc, $pipes]) {
        $out = stream_get_contents($pipes[1]);
        $err = stream_get_contents($pipes[2]);
        fclose($pipes[1]);
        fclose($pipes[2]);
        expect(proc_close($proc) === 0, $err);
        $results[] = $out;
    }
    return $results;
}
$btc = row('SELECT * FROM users WHERE id=2');
$ctv = row('SELECT * FROM users WHERE id=3');
$tests = [
    'Mật khẩu và phạm vi ba vai trò' => function () use ($btc, $ctv) {
        foreach (rows('SELECT password_hash FROM users WHERE id<=3') as $u) {
            expect(password_verify('SmartEvent@123', $u['password_hash']));
        }
        expect(count(workspace($btc)['people']) === 30);
        expect(count(workspace($ctv)['people']) === 1);
        denied(fn() => ownEvent($ctv, 1));
        denied(fn() => ownEvent(['role' => 'organizer', 'id' => 999], 1));
        denied(fn() => manageCatalog($ctv, 'skill_save', ['name' => 'Mới']));
    },
    'Tạo sự kiện, ban, vị trí, ca, đăng ký và duyệt' => function () use ($btc, $ctv) {
        $start = date('Y-m-d H:i:s', time() + 86400);
        $end = date('Y-m-d H:i:s', time() + 172800);
        manageCatalog($btc, 'event_save', [
            'name' => 'Kiểm thử',
            'location' => 'UIT',
            'description' => 'Sự kiện kiểm thử',
            'starts_at' => $start,
            'ends_at' => $end,
            'deadline' => $start,
            'status' => 'open',
            'late_minutes' => 10,
        ]);
        $e = (int) db()->lastInsertId();
        manageCatalog($btc, 'department_save', ['event_id' => $e, 'name' => 'Ban A']);
        $d = (int) db()->lastInsertId();
        manageCatalog($btc, 'position_save', ['event_id' => $e, 'department_id' => $d, 'name' => 'Vị trí A']);
        $p = (int) db()->lastInsertId();
        manageCatalog($btc, 'shift_save', [
            'event_id' => $e,
            'position_id' => $p,
            'name' => 'Ca A',
            'starts_at' => $start,
            'ends_at' => $end,
            'capacity' => 2,
            'skills' => [1],
        ]);
        manageCatalog($ctv, 'register', ['event_id' => $e]);
        $r = (int) scalar('SELECT id FROM registrations WHERE event_id=? AND user_id=3', [$e]);
        manageCatalog($btc, 'review', ['id' => $r, 'status' => 'approved']);
        expect(scalar('SELECT status FROM registrations WHERE id=?', [$r]) === 'approved');
    },
    'Phân công hợp lệ và chặn phân công lặp' => function () {
        $ctx = scheduleContext(1);
        $uid = getEligibleVolunteers($ctx, 3)[0]['id'];
        expect(assignVolunteer(1, 3, $uid) > 0);
        denied(fn() => assignVolunteer(1, 3, $uid));
    },
    'Trùng lịch giữa hai sự kiện và hai ca liền kề' => function () {
        $uid = (int) scalar('SELECT user_id FROM assignments WHERE shift_id=41 LIMIT 1');
        query('DELETE FROM shift_skills WHERE shift_id=3 AND required=1');
        denied(fn() => assignVolunteer(1, 3, $uid), 'Trùng lịch');
        expect(
            !checkScheduleConflict('2026-12-08 07:00', '2026-12-08 09:00', '2026-12-08 09:00', '2026-12-08 11:00'),
        );
    },
    'Thiếu kỹ năng, không rảnh, chưa duyệt, ca đủ, ca kết thúc' => function () {
        $uid = getEligibleVolunteers(scheduleContext(1), 3)[0]['id'];
        query('DELETE FROM user_skills WHERE user_id=?', [$uid]);
        denied(fn() => assignVolunteer(1, 3, $uid), 'kỹ năng');
        query('INSERT INTO user_skills VALUES(?,2)', [$uid]);
        query('DELETE FROM availability WHERE user_id=?', [$uid]);
        denied(fn() => assignVolunteer(1, 3, $uid), 'Lịch rảnh');
        denied(fn() => assignVolunteer(1, 3, 32), 'chưa được duyệt');
        denied(fn() => assignVolunteer(1, 1, 3), 'đủ người');
        denied(fn() => assignVolunteer(5, 33, 3), 'hoàn thành');
    },
    'Chuyển ca lỗi giữ nguyên phân công nguồn' => function () use ($btc) {
        $id = (int) scalar("SELECT id FROM assignments WHERE shift_id=2 AND status='confirmed' LIMIT 1");
        $a = assignmentInfo($id);
        query('SAVEPOINT before_move');
        denied(
            fn() => dispatchAction($btc, 'assign', [
                'event_id' => 1,
                'source_id' => $id,
                'shift_id' => 1,
                'user_id' => $a['user_id'],
            ]),
        );
        query('ROLLBACK TO SAVEPOINT before_move');
        expect(assignmentInfo($id)['status'] === 'confirmed');
    },
    'Đề xuất chỉ đọc, nhất quán, kiểm tra lại khi lưu' => function () use ($btc) {
        $n = scalar('SELECT COUNT(*) FROM assignments');
        $suggest = suggestAssignments(1);
        expect(count($suggest['items']) > 0);
        expect($suggest === suggestAssignments(1));
        expect(scalar('SELECT COUNT(*) FROM assignments') === $n);
        $first = $suggest['items'][0];
        assignVolunteer(1, $first['shift_id'], $first['user_id']);
        denied(fn() => dispatchAction($btc, 'apply_proposal', ['event_id' => 1, 'items' => $suggest['items']]));
    },
    'Công bố lịch và CTV xác nhận đúng tài khoản' => function () use ($btc, $ctv) {
        $p = getEligibleVolunteers(scheduleContext(1), 3)[0];
        $id = assignVolunteer(1, 3, $p['id']);
        dispatchAction($btc, 'publish', ['event_id' => 1]);
        expect(assignmentInfo($id)['status'] === 'published');
        $wrong = $ctv;
        $wrong['id'] = 999;
        denied(fn() => operationAction($wrong, 'confirm', ['id' => $id]));
        operationAction(['id' => $p['id'], 'role' => 'volunteer'], 'confirm', ['id' => $id]);
        expect(assignmentInfo($id)['status'] === 'confirmed');
    },
    'Báo vắng được duyệt bảo toàn lịch sử và điểm' => function () use ($btc) {
        $ar = row("SELECT * FROM absence_requests WHERE status='pending' LIMIT 1");
        $a = assignmentInfo($ar['assignment_id']);
        operationAction($btc, 'absence_review', ['id' => $ar['id'], 'status' => 'approved']);
        expect(assignmentInfo($a['id'])['status'] === 'cancelled');
        expect((int) scalar('SELECT delta FROM reputation_history WHERE assignment_id=?', [$a['id']]) === 0);
        expect(!in_array($a['user_id'], array_column(findReplacement($ar['id']), 'id')));
    },
    'Ưu tiên dự bị, từ chối và xác nhận thay thế' => function () use ($btc) {
        $ar = (int) scalar("SELECT id FROM absence_requests WHERE status='approved' LIMIT 1");
        $pool = findReplacement($ar);
        expect(count($pool) >= 2);
        expect($pool[0]['standby'] || !in_array(true, array_column($pool, 'standby')));
        foreach (['declined', 'accepted'] as $st) {
            $person = findReplacement($ar)[0];
            operationAction($btc, 'invite', ['id' => $ar, 'user_id' => $person['id']]);
            $rid = (int) scalar('SELECT id FROM replacement_requests WHERE absence_id=? AND user_id=?', [
                $ar,
                $person['id'],
            ]);
            operationAction(['id' => $person['id'], 'role' => 'volunteer', 'name' => $person['name']], 'reply', [
                'id' => $rid,
                'status' => $st,
            ]);
            expect(scalar('SELECT status FROM replacement_requests WHERE id=?', [$rid]) === $st);
        }
        expect(findReplacement($ar) === []);
    },
    'Không có người thay thế đủ điều kiện' => function () {
        query('DELETE FROM availability');
        $id = (int) scalar("SELECT id FROM absence_requests WHERE status='approved' LIMIT 1");
        expect(findReplacement($id) === []);
    },
    'Điểm danh, giờ làm, khóa ca và đánh giá duy nhất' => function () use ($btc) {
        $id = (int) scalar("SELECT id FROM assignments WHERE shift_id=1 AND status='confirmed' LIMIT 1");
        denied(fn() => operationAction($btc, 'checkout', ['id' => $id]), 'chưa check-in');
        operationAction($btc, 'checkin', ['id' => $id]);
        expect(calculateWorkingHours(assignmentInfo($id)) === 0.0);
        denied(fn() => cancelAssignment($id, 1));
        query('UPDATE assignments SET check_in=DATE_SUB(NOW(),INTERVAL 20 MINUTE) WHERE id=?', [$id]);
        operationAction($btc, 'checkout', ['id' => $id]);
        expect(calculateWorkingHours(assignmentInfo($id)) >= 0.33);
        operationAction($btc, 'evaluate', ['id' => $id]);
        denied(fn() => operationAction($btc, 'evaluate', ['id' => $id]), 'đã được đánh giá');
    },
    'Check-in tự động từ chối yêu cầu báo vắng đang chờ' => function () use ($btc) {
        $a = row("SELECT id,user_id FROM assignments WHERE shift_id=1 AND status='confirmed' LIMIT 1");
        $id = (int) $a['id'];
        operationAction(['id' => $a['user_id'], 'role' => 'volunteer', 'name' => 'CTV'], 'absence', [
            'id' => $id,
            'reason' => 'Bận đột xuất',
        ]);
        operationAction($btc, 'checkin', ['id' => $id]);
        expect(scalar('SELECT status FROM absence_requests WHERE assignment_id=?', [$id]) === 'rejected');
    },
    'Bộ lọc báo cáo và tra cứu hồ sơ' => function () use ($btc) {
        $r = reportData($btc, ['event_id' => 5, 'department_id' => 17]);
        expect(count($r['shifts']) === 2);
        expect(count($r['people']) > 0);
        expect(count(directorySearch($btc, ['q' => 'SE24001'])) === 1);
    },
];
$passed = 0;
$failed = 0;
foreach ($tests as $label => $test) {
    try {
        fixture($test);
        echo "PASS $label\n";
        $passed++;
    } catch (Throwable $e) {
        echo "FAIL $label — " . $e->getMessage() . "\n";
        $failed++;
    }
}
// Hai tiến trình PHP dùng hai kết nối PDO. Chỉ sửa sức chứa tạm trên CSDL _test.
$original = shiftInfo(3)['capacity'];
$created = [];
try {
    $ctx = scheduleContext(1);
    $pool = getEligibleVolunteers($ctx, 3);
    expect(count($pool) >= 2);
    query('UPDATE event_shifts SET capacity=? WHERE id=3', [$ctx['shifts'][3]['filled'] + 1]);
    $res = race([[3, $pool[0]['id'], 1], [3, $pool[1]['id'], 1]]);
    foreach ($res as $line) {
        if (str_starts_with($line, 'OK ')) {
            $created[] = (int) substr($line, 3);
        }
    }
    expect(
        count($created) === 1 && count(array_filter($res, fn($r) => str_starts_with($r, 'BLOCK'))) === 1,
        implode(' | ', $res),
    );
    echo "PASS Hai yêu cầu đồng thời tranh vị trí cuối\n";
    $passed++;
} catch (Throwable $e) {
    echo 'FAIL Đồng thời — ' . $e->getMessage() . "\n";
    $failed++;
} finally {
    foreach ($created as $id) {
        query('DELETE FROM assignments WHERE id=?', [$id]);
    }
    query('UPDATE event_shifts SET capacity=? WHERE id=3', [$original]);
}
// Một CTV cùng đủ điều kiện cho hai ca thuộc hai sự kiện trước khi hai request bắt đầu.
$created = [];
try {
    $first = getEligibleVolunteers(scheduleContext(1), 3);
    $second = getEligibleVolunteers(scheduleContext(2), 41);
    $shared = array_values(array_intersect(array_column($first, 'id'), array_column($second, 'id')));
    expect(count($shared) > 0, 'Seed cần một người đủ điều kiện cho hai ca giao nhau.');
    $res = race([[3, $shared[0], 1], [41, $shared[0], 2]]);
    foreach ($res as $line) {
        if (str_starts_with($line, 'OK ')) {
            $created[] = (int) substr($line, 3);
        }
    }
    expect(
        count($created) === 1 && count(array_filter($res, fn($r) => str_starts_with($r, 'BLOCK'))) === 1,
        implode(' | ', $res),
    );
    echo "PASS Hai BTC đồng thời phân cùng CTV vào ca giao nhau ở hai sự kiện\n";
    $passed++;
} catch (Throwable $e) {
    echo 'FAIL Trùng lịch đồng thời — ' . $e->getMessage() . "\n";
    $failed++;
} finally {
    foreach ($created as $id) {
        query('DELETE FROM assignments WHERE id=?', [$id]);
    }
}
try {
    $items = suggestAssignments(1)['items'];
    expect(count($items) > 0);
    $before = (int) scalar('SELECT COUNT(*) FROM assignments');
    // Dòng đầu hợp lệ, dòng sau trùng chính dòng đầu. Giao dịch phải hủy toàn bộ.
    denied(
        fn() => atomic(
            fn() => dispatchAction($btc, 'apply_proposal', ['event_id' => 1, 'items' => [$items[0], $items[0]]]),
        ),
    );
    expect((int) scalar('SELECT COUNT(*) FROM assignments') === $before);
    echo "PASS Phương án lỗi giữa chừng rollback toàn bộ\n";
    $passed++;
} catch (Throwable $e) {
    echo 'FAIL Rollback phương án — ' . $e->getMessage() . "\n";
    $failed++;
}
echo "$passed đạt, $failed lỗi.\n";
exit($failed ? 1 : 0);
