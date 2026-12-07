<?php
require_once __DIR__ . '/scheduling.php';
function calculateWorkingHours(array $a): float
{
    if ($a['status'] !== 'done' || !$a['check_in'] || !$a['check_out']) {
        return 0;
    }
    return round((strtotime($a['check_out']) - strtotime($a['check_in'])) / 3600, 2);
}
function calculateReputation(array $a, int $reviewer): void
{
    if (scalar('SELECT id FROM reputation_history WHERE assignment_id=?', [$a['id']])) {
        fail('Kết quả này đã được đánh giá.');
    }
    if ($a['status'] === 'done') {
        $delta = $a['late'] ? -1 : 2;
        $reason = $a['late'] ? 'Hoàn thành, đi trễ' : 'Hoàn thành đúng giờ';
    } elseif ($a['status'] === 'absent') {
        $delta = -5;
        $reason = 'Tự ý bỏ ca';
    } elseif (
        $a['status'] === 'cancelled' &&
        scalar("SELECT id FROM absence_requests WHERE assignment_id=? AND status='approved'", [$a['id']])
    ) {
        $delta = 0;
        $reason = 'Báo vắng được chấp thuận';
    } else {
        fail('Ca chưa có kết quả để đánh giá.');
    }
    $old = (int) scalar('SELECT reputation FROM users WHERE id=?', [$a['user_id']]);
    $new = min(100, max(0, $old + $delta));
    query('INSERT INTO reputation_history(assignment_id,reviewer_id,delta,reason) VALUES(?,?,?,?)', [
        $a['id'],
        $reviewer,
        $new - $old,
        $reason,
    ]);
    query('UPDATE users SET reputation=? WHERE id=?', [$new, $a['user_id']]);
}
function absenceInfo(int $id): array
{
    $r = row('SELECT * FROM absence_requests WHERE id=?', [$id]);
    if (!$r) {
        fail('Không tìm thấy yêu cầu báo vắng.');
    }
    return [$r, assignmentInfo($r['assignment_id'])];
}
function findReplacement(int $id): array
{
    [$r, $a] = absenceInfo($id);
    if (
        $r['status'] !== 'approved' ||
        scalar("SELECT id FROM replacement_requests WHERE absence_id=? AND status='accepted'", [$id])
    ) {
        return [];
    }
    $previous = array_column(
        rows('SELECT user_id FROM replacement_requests WHERE absence_id=?', [$id]),
        'user_id',
    );
    $pool = getEligibleVolunteers(scheduleContext($a['event_id']), $a['shift_id']);
    $pool = array_values(
        array_filter($pool, fn($p) => $p['id'] != $a['user_id'] && !in_array($p['id'], $previous)),
    );
    usort($pool, fn($x, $y) => $y['standby'] <=> $x['standby'] ?: rankVolunteers($x, $y));
    return $pool;
}
function operationAction(array $u, string $action, array $v): void
{
    $id = (int) ($v['id'] ?? 0);
    $uid = $u['id'];
    $eid = (int) ($v['event_id'] ?? 0);
    if ($action === 'seen') {
        query('UPDATE notifications SET seen=1 WHERE user_id=?', [$uid]);
        return;
    }
    if ($action === 'standby') {
        role($u, 'volunteer');
        if (
            !scalar(
                "SELECT r.id FROM registrations r JOIN events e ON e.id=r.event_id WHERE r.user_id=? AND r.event_id=? AND r.status='approved' AND e.ends_at>NOW() AND e.status<>'finished'",
                [$uid, $eid],
            )
        ) {
            fail('Cần hồ sơ đã duyệt tại sự kiện còn hoạt động.');
        }
        if (!empty($v['on'])) {
            query(
                'INSERT INTO standby_registrations(event_id,user_id) VALUES(?,?) ON DUPLICATE KEY UPDATE event_id=event_id',
                [$eid, $uid],
            );
        } else {
            query('DELETE FROM standby_registrations WHERE event_id=? AND user_id=?', [$eid, $uid]);
        }
        return;
    }
    if ($action === 'absence_review' || $action === 'invite') {
        [$r, $a] = absenceInfo($id);
        ownEvent($u, $a['event_id']);
        if ($action === 'absence_review') {
            if ($r['status'] !== 'pending') {
                fail('Yêu cầu đã được xử lý.');
            }
            $state = choice($v['status'] ?? '', ['approved', 'rejected']);
            if ($state === 'approved') {
                cancelAssignment($a['id'], $a['event_id']);
            }
            query('UPDATE absence_requests SET status=? WHERE id=?', [$state, $id]);
            if ($state === 'approved') {
                calculateReputation(assignmentInfo($a['id']), $uid);
            }
            notifyUser(
                $a['user_id'],
                'BTC đã ' . ($state === 'approved' ? 'chấp thuận' : 'từ chối') . ' yêu cầu báo vắng.',
            );
            return;
        }
        $target = (int) ($v['user_id'] ?? 0);
        if (!in_array($target, array_column(findReplacement($id), 'id'))) {
            fail('Ứng viên hiện không đủ điều kiện thay thế.');
        }
        query('INSERT INTO replacement_requests(absence_id,user_id) VALUES(?,?)', [$id, $target]);
        notifyUser($target, 'Bạn có lời mời thay thế cho ' . $a['shift_name'] . '. Vui lòng phản hồi.');
        return;
    }
    if ($action === 'reply') {
        role($u, 'volunteer');
        $invite = row("SELECT * FROM replacement_requests WHERE id=? AND user_id=? AND status='pending'", [
            $id,
            $uid,
        ]);
        if (!$invite) {
            fail('Lời mời không còn hiệu lực.');
        }
        [$r, $a] = absenceInfo($invite['absence_id']);
        $state = choice($v['status'] ?? '', ['accepted', 'declined']);
        if ($state === 'accepted') {
            if ($r['status'] !== 'approved') {
                fail('Yêu cầu báo vắng chưa được xác nhận.');
            }
            assignVolunteer($a['event_id'], $a['shift_id'], $uid, 'confirmed');
            query(
                "UPDATE replacement_requests SET status='closed' WHERE absence_id=? AND status='pending' AND id<>?",
                [$r['id'], $id],
            );
        }
        query('UPDATE replacement_requests SET status=? WHERE id=?', [$state, $id]);
        notifyUser(
            (int) scalar('SELECT owner_id FROM events WHERE id=?', [$a['event_id']]),
            $u['name'] . ' đã ' . ($state === 'accepted' ? 'nhận' : 'từ chối') . ' lời mời thay thế.',
        );
        return;
    }
    $a = assignmentInfo($id);
    if ($action === 'confirm' || $action === 'absence') {
        role($u, 'volunteer');
        if ($a['user_id'] != $uid) {
            fail('Đây không phải lịch trực của bạn.', 403);
        }
        if ($a['ends_at'] <= date('Y-m-d H:i:s') || $a['check_in']) {
            fail('Ca đã kết thúc hoặc đã điểm danh.');
        }
        if ($action === 'confirm') {
            if ($a['status'] !== 'published') {
                fail('Ca không ở trạng thái chờ xác nhận.');
            }
            query("UPDATE assignments SET status='confirmed' WHERE id=?", [$id]);
        } else {
            if (!in_array($a['status'], ['published', 'confirmed'], true)) {
                fail('Phân công chưa công bố hoặc đã kết thúc.');
            }
            query('INSERT INTO absence_requests(assignment_id,reason) VALUES(?,?)', [
                $id,
                cleanText($v, 'reason', 500),
            ]);
            notifyUser(
                (int) scalar('SELECT owner_id FROM events WHERE id=?', [$a['event_id']]),
                $u['name'] . ' vừa gửi yêu cầu báo vắng.',
            );
        }
        return;
    }
    $event = ownEvent($u, $a['event_id']);
    if ($action === 'evaluate') {
        calculateReputation($a, $uid);
        return;
    }
    if (!in_array($a['status'], ['published', 'confirmed'], true)) {
        fail('Ca chưa công bố hoặc đã có kết quả điểm danh.');
    }
    $now = date('Y-m-d H:i:s');
    if ($action === 'checkin') {
        if ($a['check_in'] || $now < $a['starts_at'] || $now >= $a['ends_at']) {
            fail('Chỉ check-in một lần trong thời gian ca.');
        }
        $late = time() > strtotime($a['starts_at']) + 60 * $event['late_minutes'];
        query('UPDATE assignments SET check_in=NOW(),late=? WHERE id=?', [(int) $late, $id]);
        query("UPDATE absence_requests SET status='rejected' WHERE assignment_id=? AND status='pending'", [$id]);
    } elseif ($action === 'checkout') {
        if (!$a['check_in']) {
            fail('CTV chưa check-in.');
        }
        query("UPDATE assignments SET check_out=NOW(),status='done' WHERE id=?", [$id]);
    } elseif ($action === 'mark_absent') {
        if ($a['check_in'] || time() < strtotime($a['starts_at']) + 60 * $event['late_minutes']) {
            fail('Chưa thể ghi vắng trong thời gian chờ hoặc CTV đã đến.');
        }
        if (scalar("SELECT id FROM absence_requests WHERE assignment_id=? AND status='pending'", [$id])) {
            fail('Hãy xử lý yêu cầu báo vắng trước.');
        }
        query("UPDATE assignments SET status='absent' WHERE id=?", [$id]);
    } else {
        fail('Thao tác không hợp lệ.');
    }
}
