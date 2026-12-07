<?php
require_once __DIR__ . '/catalog.php';
function checkScheduleConflict(string $startA, string $endA, string $startB, string $endB): bool
{
    return $startA < $endB && $endA > $startB;
}
function checkAvailability(array $windows, array $shift): bool
{
    foreach ($windows as $w) {
        if ($w['starts_at'] <= $shift['starts_at'] && $w['ends_at'] >= $shift['ends_at']) {
            return true;
        }
    }
    return false;
}
function checkRequiredSkills(array $skills, array $required): bool
{
    return !array_diff($required, $skills);
}
// Nạp lịch của ứng viên ở mọi sự kiện để kiểm tra xung đột liên sự kiện.
function scheduleContext(int $eid): array
{
    $event = row('SELECT status FROM events WHERE id=?', [$eid]);
    $shifts = array_column(
        rows(
            'SELECT s.*,p.name position_name,d.name department,d.event_id' .
                SHIFT_FROM .
                'WHERE d.event_id=? ORDER BY s.starts_at,s.id',
            [$eid],
        ),
        null,
        'id',
    );
    foreach ($shifts as &$shift) {
        $shift['required'] = [];
        $shift['optional'] = [];
        $shift['filled'] = 0;
    }
    unset($shift);
    foreach (
        rows('SELECT t.*' . SHIFT_FROM . 'JOIN shift_skills t ON t.shift_id=s.id WHERE d.event_id=?', [$eid])
        as $t
    ) {
        $shifts[$t['shift_id']][$t['required'] ? 'required' : 'optional'][] = $t['skill_id'];
    }
    foreach (
        rows(
            'SELECT s.id,COUNT(*) filled' .
                SHIFT_FROM .
                "JOIN assignments a ON a.shift_id=s.id WHERE d.event_id=? AND a.status NOT IN ('cancelled','absent') GROUP BY s.id",
            [$eid],
        )
        as $count
    ) {
        $shifts[$count['id']]['filled'] = (int) $count['filled'];
    }
    $approved =
        " JOIN registrations r ON r.user_id=u.id AND r.status='approved' WHERE r.event_id=? AND u.active=1 AND u.role='volunteer'";
    $people = array_column(rows('SELECT u.id,u.name,u.reputation FROM users u' . $approved, [$eid]), null, 'id');
    foreach ($people as &$p) {
        $p += [
            'skills' => [],
            'availability' => [],
            'bookings' => [],
            'hours' => 0,
            'standby' => false,
            'blocked' => [],
        ];
    }
    unset($p);
    foreach (rows('SELECT t.* FROM user_skills t JOIN users u ON u.id=t.user_id' . $approved, [$eid]) as $t) {
        $people[$t['user_id']]['skills'][] = $t['skill_id'];
    }
    foreach (rows('SELECT v.* FROM availability v JOIN users u ON u.id=v.user_id' . $approved, [$eid]) as $w) {
        $people[$w['user_id']]['availability'][] = $w;
    }
    foreach (
        rows(
            'SELECT a.id,a.user_id,a.shift_id,s.starts_at,s.ends_at FROM assignments a JOIN event_shifts s ON s.id=a.shift_id JOIN users u ON u.id=a.user_id' .
                $approved .
                " AND a.status NOT IN ('cancelled','absent')",
            [$eid],
        )
        as $b
    ) {
        $people[$b['user_id']]['bookings'][] = $b;
        $people[$b['user_id']]['hours'] += (strtotime($b['ends_at']) - strtotime($b['starts_at'])) / 3600;
    }
    // Giữ hiệu lực báo vắng đã duyệt khi chạy lại đề xuất hoặc phân công thủ công.
    foreach (
        rows(
            'SELECT a.user_id,a.shift_id FROM assignments a JOIN users u ON u.id=a.user_id' .
                $approved .
                " AND (a.status='absent' OR EXISTS(SELECT 1 FROM absence_requests ar WHERE ar.assignment_id=a.id AND ar.status='approved'))",
            [$eid],
        )
        as $absence
    ) {
        $people[$absence['user_id']]['blocked'][] = $absence['shift_id'];
    }
    foreach (rows('SELECT user_id FROM standby_registrations WHERE event_id=?', [$eid]) as $s) {
        if (isset($people[$s['user_id']])) {
            $people[$s['user_id']]['standby'] = true;
        }
    }
    return ['status' => $event['status'] ?? 'finished', 'shifts' => $shifts, 'people' => $people];
}
function ineligibleReason(array $ctx, int $sid, int $uid): string
{
    $s = $ctx['shifts'][$sid] ?? null;
    $p = $ctx['people'][$uid] ?? null;
    if (!$s) {
        return 'Ca trực không thuộc sự kiện.';
    }
    if (!$p) {
        return 'CTV chưa được duyệt tham gia sự kiện.';
    }
    if (in_array($ctx['status'], ['draft', 'finished'], true)) {
        return 'Sự kiện chưa mở hoặc đã hoàn thành.';
    }
    if ($s['ends_at'] <= date('Y-m-d H:i:s')) {
        return 'Ca trực đã kết thúc.';
    }
    if ($s['filled'] >= $s['capacity']) {
        return 'Ca trực đã đủ người.';
    }
    if (in_array($sid, $p['blocked'] ?? [])) {
        return 'CTV đã ghi nhận vắng trong ca này.';
    }
    if (!checkRequiredSkills($p['skills'], $s['required'])) {
        return 'CTV thiếu kỹ năng bắt buộc.';
    }
    if (!checkAvailability($p['availability'], $s)) {
        return 'Lịch rảnh chưa bao phủ toàn bộ ca.';
    }
    foreach ($p['bookings'] as $b) {
        if ($b['shift_id'] == $sid) {
            return 'CTV đã có trong ca này.';
        }
        if (checkScheduleConflict($s['starts_at'], $s['ends_at'], $b['starts_at'], $b['ends_at'])) {
            return 'Trùng lịch với một ca đã phân công.';
        }
    }
    return '';
}
function rankVolunteers(array $a, array $b): int
{
    return $b['match'] <=> $a['match'] ?:
        $b['reputation'] <=> $a['reputation'] ?:
        $a['hours'] <=> $b['hours'] ?:
        $a['id'] <=> $b['id'];
}
function getEligibleVolunteers(array $ctx, int $sid): array
{
    $result = [];
    $s = $ctx['shifts'][$sid];
    foreach ($ctx['people'] as $id => $p) {
        if (ineligibleReason($ctx, $sid, $id) !== '') {
            continue;
        }
        $result[] = [
            'id' => $id,
            'name' => $p['name'],
            'match' => count(array_intersect($p['skills'], array_merge($s['required'], $s['optional']))),
            'hours' => round($p['hours'], 2),
            'reputation' => $p['reputation'],
            'standby' => $p['standby'],
        ];
    }
    usort($result, 'rankVolunteers');
    return $result;
}
function suggestAssignments(int $eid): array
{
    $ctx = scheduleContext($eid);
    $items = [];
    $gaps = [];
    // Sau mỗi lựa chọn, tính lại độ khan hiếm theo trạng thái tạm trong bộ nhớ.
    while (true) {
        $best = null;
        $ratio = INF;
        $pick = null;
        foreach ($ctx['shifts'] as $sid => $s) {
            $missing = $s['capacity'] - $s['filled'];
            if ($missing <= 0) {
                continue;
            }
            $pool = getEligibleVolunteers($ctx, $sid);
            if ($pool && count($pool) / $missing < $ratio) {
                $best = $sid;
                $ratio = count($pool) / $missing;
                $pick = $pool[0];
            }
        }
        if ($best === null) {
            break;
        }
        $s = $ctx['shifts'][$best];
        $uid = $pick['id'];
        $items[] = [
            'shift_id' => $best,
            'user_id' => $uid,
            'name' => $pick['name'],
            'shift' => $s['department'] . ' · ' . $s['name'],
        ];
        $ctx['shifts'][$best]['filled']++;
        $ctx['people'][$uid]['bookings'][] = [
            'shift_id' => $best,
            'starts_at' => $s['starts_at'],
            'ends_at' => $s['ends_at'],
        ];
        $ctx['people'][$uid]['hours'] += (strtotime($s['ends_at']) - strtotime($s['starts_at'])) / 3600;
    }
    foreach ($ctx['shifts'] as $sid => $s) {
        $missing = $s['capacity'] - $s['filled'];
        if ($missing <= 0) {
            continue;
        }
        $reasons = [];
        foreach ($ctx['people'] as $id => $p) {
            $r = ineligibleReason($ctx, $sid, $id);
            $reasons[$r] = 1 + ($reasons[$r] ?? 0);
        }
        arsort($reasons);
        $gaps[] = [
            'shift' => $s['department'] . ' · ' . $s['name'],
            'missing' => $missing,
            'reasons' => $reasons ?: ['Chưa có hồ sơ đã duyệt.' => 0],
        ];
    }
    return ['items' => $items, 'gaps' => $gaps];
}
function cancelAssignment(int $id, int $eid): array
{
    $a = assignmentInfo($id);
    if ($a['event_id'] != $eid) {
        fail('Phân công không thuộc sự kiện.', 403);
    }
    if (
        $a['check_in'] ||
        !in_array($a['status'], ['draft', 'published', 'confirmed'], true) ||
        $a['ends_at'] <= date('Y-m-d H:i:s')
    ) {
        fail('Ca đã điểm danh, đã kết thúc hoặc đã hủy.');
    }
    query("UPDATE assignments SET status='cancelled' WHERE id=?", [$id]);
    query("UPDATE absence_requests SET status='rejected' WHERE assignment_id=? AND status='pending'", [$id]);
    if ($a['status'] !== 'draft') {
        notifyUser($a['user_id'], 'Phân công ' . $a['shift_name'] . ' đã được hủy.');
    }
    return $a;
}
// Mọi nơi gọi hàm ghi phân công đều nằm trong atomic(). Lỗi sẽ khôi phục cả ca gốc.
function assignVolunteer(int $eid, int $sid, int $uid, string $state = 'draft'): int
{
    $reason = ineligibleReason(scheduleContext($eid), $sid, $uid);
    if ($reason !== '') {
        fail($reason);
    }
    query('INSERT INTO assignments(shift_id,user_id,status) VALUES(?,?,?)', [$sid, $uid, $state]);
    return (int) db()->lastInsertId();
}
function dispatchAction(array $u, string $action, array $v): void
{
    $eid = (int) ($v['event_id'] ?? 0);
    ownEvent($u, $eid);
    if ($action === 'publish') {
        $drafts = rows(
            'SELECT a.id,a.user_id,s.name' .
                SHIFT_FROM .
                "JOIN assignments a ON a.shift_id=s.id WHERE d.event_id=? AND a.status='draft' AND s.ends_at>NOW()",
            [$eid],
        );
        if (!$drafts) {
            fail('Không có phân công nháp còn hiệu lực.');
        }
        foreach ($drafts as $a) {
            query("UPDATE assignments SET status='published' WHERE id=?", [$a['id']]);
            notifyUser($a['user_id'], 'Bạn có phân công mới cần xác nhận cho ' . $a['name'] . '.');
        }
        return;
    }
    if ($action === 'apply_proposal') {
        $items = $v['items'] ?? [];
        if (!$items || !is_array($items) || count($items) > 2000) {
            fail('Danh sách đề xuất không hợp lệ.');
        }
        foreach ($items as $item) {
            assignVolunteer($eid, (int) $item['shift_id'], (int) $item['user_id']);
        }
        return;
    }
    if ($action === 'unassign') {
        cancelAssignment((int) $v['id'], $eid);
        return;
    }
    $uid = (int) ($v['user_id'] ?? 0);
    $sid = (int) ($v['shift_id'] ?? 0);
    if (!empty($v['source_id'])) {
        $old = cancelAssignment((int) $v['source_id'], $eid);
        if ($old['user_id'] != $uid || $old['shift_id'] == $sid) {
            fail('Chọn một ca đích khác cho cùng CTV.');
        }
    }
    assignVolunteer($eid, $sid, $uid);
}
