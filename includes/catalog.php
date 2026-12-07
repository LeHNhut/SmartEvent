<?php
require_once __DIR__ . '/auth.php';
const SHIFT_FROM = ' FROM event_shifts s JOIN positions p ON p.id=s.position_id JOIN event_departments d ON d.id=p.department_id ';
function shiftInfo(int $id): array
{
    $s = row('SELECT s.*,p.name position_name,d.name department,d.event_id' . SHIFT_FROM . 'WHERE s.id=?', [$id]);
    if (!$s) {
        fail('Không tìm thấy ca trực.', 404);
    }
    return $s;
}
function assignmentInfo(int $id): array
{
    $a = row(
        'SELECT a.*,s.starts_at,s.ends_at,s.name shift_name,d.event_id' .
            SHIFT_FROM .
            'JOIN assignments a ON a.shift_id=s.id WHERE a.id=?',
        [$id],
    );
    if (!$a) {
        fail('Không tìm thấy phân công.', 404);
    }
    return $a;
}
function checkSkillIds(array $ids): array
{
    $set = [];
    foreach ($ids as $id) {
        if (!scalar('SELECT id FROM skills WHERE id=?', [$id])) {
            fail('Kỹ năng không tồn tại.');
        }
        $set[] = (int) $id;
    }
    return array_unique($set);
}
function manageCatalog(array $u, string $action, array $v): void
{
    $id = (int) ($v['id'] ?? 0);
    $eid = (int) ($v['event_id'] ?? 0);
    if ($action === 'event_save') {
        role($u, 'organizer', 'admin');
        $name = cleanText($v, 'name');
        $location = cleanText($v, 'location', 180);
        $desc = cleanText($v, 'description', 4000);
        $start = dateValue($v, 'starts_at');
        $end = dateValue($v, 'ends_at');
        $deadline = dateValue($v, 'deadline');
        if ($start >= $end || $deadline > $end) {
            fail('Kiểm tra lại thời gian sự kiện và hạn đăng ký.');
        }
        $status = choice($v['status'] ?? 'draft', ['draft', 'open', 'closed', 'finished']);
        $cover = choice($v['cover'] ?? 'tech', ['tech', 'career', 'summer', 'sports', 'music']);
        $values = [
            $name,
            $location,
            $desc,
            $start,
            $end,
            $deadline,
            $status,
            $cover,
            numberValue($v, 'late_minutes', 0, 120),
        ];
        if ($id) {
            ownEvent($u, $id);
            if (
                scalar('SELECT COUNT(*)' . SHIFT_FROM . 'WHERE d.event_id=? AND (s.starts_at<? OR s.ends_at>?)', [
                    $id,
                    $start,
                    $end,
                ])
            ) {
                fail('Thời gian sự kiện phải bao phủ các ca đã tạo.');
            }
            query(
                'UPDATE events SET name=?,location=?,description=?,starts_at=?,ends_at=?,deadline=?,status=?,cover=?,late_minutes=? WHERE id=?',
                [...$values, $id],
            );
        } else {
            query(
                'INSERT INTO events(name,location,description,starts_at,ends_at,deadline,status,cover,late_minutes,owner_id) VALUES(?,?,?,?,?,?,?,?,?,?)',
                [...$values, $u['id']],
            );
        }
        return;
    }
    if (in_array($action, ['skill_save', 'skill_delete'], true)) {
        role($u, 'admin');
        if ($action === 'skill_delete') {
            query('DELETE FROM skills WHERE id=?', [$id]);
        } elseif ($id) {
            query('UPDATE skills SET name=? WHERE id=?', [cleanText($v, 'name', 80), $id]);
        } else {
            query('INSERT INTO skills(name) VALUES(?)', [cleanText($v, 'name', 80)]);
        }
        return;
    }
    if ($action === 'account_save') {
        role($u, 'admin');
        $name = cleanText($v, 'name', 100);
        $email = trim($v['email'] ?? '');
        if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 190) {
            fail('Email không hợp lệ.');
        }
        $r = choice($v['role'] ?? '', ['admin', 'organizer', 'volunteer']);
        $active = (int) !empty($v['active']);
        $old = $id ? row('SELECT role FROM users WHERE id=?', [$id]) : [];
        if ($id && !$old) {
            fail('Tài khoản không tồn tại.');
        }
        if ($id == $u['id'] && (!$active || $r !== 'admin')) {
            fail('Hãy giữ quyền quản trị cho tài khoản hiện tại.');
        }
        if (
            $id &&
            ($old['role'] !== $r || !$active) &&
            scalar(
                "SELECT EXISTS(SELECT 1 FROM events WHERE owner_id=?) OR EXISTS(SELECT 1 FROM registrations WHERE user_id=? AND status='approved')",
                [$id, $id],
            )
        ) {
            fail('Tài khoản còn sở hữu sự kiện hoặc có hồ sơ đã duyệt.');
        }
        $password = (string) ($v['password'] ?? '');
        if (!$id || $password !== '') {
            if (strlen($password) < 10 || strlen($password) > 72) {
                fail('Mật khẩu cần từ 10 đến 72 byte.');
            }
            $hash = password_hash($password, PASSWORD_DEFAULT);
        }
        if (!$id) {
            query('INSERT INTO users(name,email,role,active,password_hash) VALUES(?,?,?,?,?)', [
                $name,
                $email,
                $r,
                $active,
                $hash,
            ]);
        } else {
            query('UPDATE users SET name=?,email=?,role=?,active=? WHERE id=?', [$name, $email, $r, $active, $id]);
            if (isset($hash)) {
                query('UPDATE users SET password_hash=? WHERE id=?', [$hash, $id]);
            }
        }
        return;
    }
    if ($action === 'profile_save') {
        role($u, 'volunteer');
        $skills = checkSkillIds($v['skills'] ?? []);
        $phone = trim($v['phone'] ?? '');
        if ($phone !== '' && !preg_match('/^[+0-9 ()-]{8,24}$/', $phone)) {
            fail('Số điện thoại không hợp lệ.');
        }
        $needed = rows(
            "SELECT DISTINCT t.skill_id FROM assignments a JOIN event_shifts s ON s.id=a.shift_id JOIN shift_skills t ON t.shift_id=s.id WHERE a.user_id=? AND a.status IN ('draft','published','confirmed') AND s.ends_at>NOW() AND t.required=1",
            [$u['id']],
        );
        if (array_diff(array_column($needed, 'skill_id'), $skills)) {
            fail('Một kỹ năng đang cần cho ca đã phân công.');
        }
        query('UPDATE users SET name=?,student_code=?,phone=? WHERE id=?', [
            cleanText($v, 'name', 100),
            cleanText($v, 'student_code', 30),
            $phone,
            $u['id'],
        ]);
        query('DELETE FROM user_skills WHERE user_id=?', [$u['id']]);
        foreach ($skills as $skill) {
            query('INSERT INTO user_skills VALUES(?,?)', [$u['id'], $skill]);
        }
        return;
    }
    if ($action === 'available_add' || $action === 'available_delete') {
        role($u, 'volunteer');
        if ($action === 'available_add') {
            $start = dateValue($v, 'starts_at');
            $end = dateValue($v, 'ends_at');
            if ($start >= $end) {
                fail('Giờ kết thúc phải sau giờ bắt đầu.');
            }
            query('INSERT INTO availability(user_id,starts_at,ends_at) VALUES(?,?,?)', [$u['id'], $start, $end]);
        } else {
            query('DELETE FROM availability WHERE id=? AND user_id=?', [$id, $u['id']]);
            if (
                scalar(
                    "SELECT COUNT(*) FROM assignments a JOIN event_shifts s ON s.id=a.shift_id WHERE a.user_id=? AND a.status IN ('draft','published','confirmed') AND s.ends_at>NOW() AND NOT EXISTS(SELECT 1 FROM availability v WHERE v.user_id=a.user_id AND v.starts_at<=s.starts_at AND v.ends_at>=s.ends_at)",
                    [$u['id']],
                )
            ) {
                fail('Lịch rảnh đang bảo đảm cho một ca đã phân công.');
            }
        }
        return;
    }
    if ($action === 'register') {
        role($u, 'volunteer');
        $event = row("SELECT * FROM events WHERE id=? AND status='open' AND deadline>=NOW() AND ends_at>NOW()", [
            $eid,
        ]);
        if (!$event) {
            fail('Sự kiện đã đóng đăng ký.');
        }
        query('INSERT INTO registrations(user_id,event_id) VALUES(?,?)', [$u['id'], $eid]);
        notifyUser($event['owner_id'], $u['name'] . ' vừa đăng ký ' . $event['name'] . '.');
        return;
    }
    if ($action === 'review') {
        $r = row('SELECT * FROM registrations WHERE id=?', [$id]);
        if (!$r) {
            fail('Không tìm thấy hồ sơ.');
        }
        ownEvent($u, $r['event_id']);
        $st = choice($v['status'] ?? '', ['pending', 'approved', 'rejected']);
        if (
            $st !== 'approved' &&
            scalar(
                'SELECT COUNT(*)' .
                    SHIFT_FROM .
                    "JOIN assignments a ON a.shift_id=s.id WHERE d.event_id=? AND a.user_id=? AND a.status<>'cancelled'",
                [$r['event_id'], $r['user_id']],
            )
        ) {
            fail('Hồ sơ đã phát sinh phân công.');
        }
        if ($st !== 'approved') {
            query('DELETE FROM standby_registrations WHERE event_id=? AND user_id=?', [
                $r['event_id'],
                $r['user_id'],
            ]);
        }
        query('UPDATE registrations SET status=? WHERE id=?', [$st, $id]);
        notifyUser($r['user_id'], 'Trạng thái hồ sơ đăng ký của bạn vừa được cập nhật.');
        return;
    }
    $event = ownEvent($u, $eid);
    if ($action === 'event_delete') {
        query('DELETE FROM events WHERE id=?', [$eid]);
        return;
    }
    if (str_starts_with($action, 'department_')) {
        if ($id && !scalar('SELECT id FROM event_departments WHERE id=? AND event_id=?', [$id, $eid])) {
            fail('Ban không thuộc sự kiện.');
        }
        if ($action === 'department_delete') {
            query('DELETE FROM event_departments WHERE id=?', [$id]);
        } elseif ($id) {
            query('UPDATE event_departments SET name=? WHERE id=?', [cleanText($v, 'name', 80), $id]);
        } else {
            query('INSERT INTO event_departments(event_id,name) VALUES(?,?)', [$eid, cleanText($v, 'name', 80)]);
        }
    } elseif (str_starts_with($action, 'position_')) {
        $dep = (int) ($v['department_id'] ?? 0);
        if ($id) {
            $old = row(
                'SELECT p.* FROM positions p JOIN event_departments d ON d.id=p.department_id WHERE p.id=? AND d.event_id=?',
                [$id, $eid],
            );
            if (!$old) {
                fail('Vị trí không thuộc sự kiện.');
            }
            $dep = $old['department_id'];
        }
        if (!scalar('SELECT id FROM event_departments WHERE id=? AND event_id=?', [$dep, $eid])) {
            fail('Vui lòng chọn ban.');
        }
        if ($action === 'position_delete') {
            query('DELETE FROM positions WHERE id=?', [$id]);
        } elseif ($id) {
            query('UPDATE positions SET name=? WHERE id=?', [cleanText($v, 'name', 90), $id]);
        } else {
            query('INSERT INTO positions(department_id,name) VALUES(?,?)', [$dep, cleanText($v, 'name', 90)]);
        }
    } elseif (str_starts_with($action, 'shift_')) {
        if ($id) {
            if (shiftInfo($id)['event_id'] != $eid) {
                fail('Ca trực không thuộc sự kiện.', 403);
            }
            if (scalar('SELECT COUNT(*) FROM assignments WHERE shift_id=?', [$id])) {
                fail('Ca đã có lịch sử phân công. Hãy tạo ca mới.');
            }
            query('DELETE FROM shift_skills WHERE shift_id=?', [$id]);
        }
        if ($action === 'shift_delete') {
            query('DELETE FROM event_shifts WHERE id=?', [$id]);
            return;
        }
        $pos = (int) ($v['position_id'] ?? 0);
        if (
            !scalar(
                'SELECT p.id FROM positions p JOIN event_departments d ON d.id=p.department_id WHERE d.event_id=? AND p.id=?',
                [$eid, $pos],
            )
        ) {
            fail('Vị trí không thuộc sự kiện.');
        }
        $start = dateValue($v, 'starts_at');
        $end = dateValue($v, 'ends_at');
        if ($start >= $end || $start < $event['starts_at'] || $end > $event['ends_at']) {
            fail('Ca trực phải nằm trong thời gian sự kiện.');
        }
        $params = [$pos, cleanText($v, 'name', 90), $start, $end, numberValue($v, 'capacity')];
        if ($id) {
            query('UPDATE event_shifts SET position_id=?,name=?,starts_at=?,ends_at=?,capacity=? WHERE id=?', [
                ...$params,
                $id,
            ]);
        } else {
            query(
                'INSERT INTO event_shifts(position_id,name,starts_at,ends_at,capacity) VALUES(?,?,?,?,?)',
                $params,
            );
            $id = (int) db()->lastInsertId();
        }
        $required = checkSkillIds($v['skills'] ?? []);
        $optional = array_diff(checkSkillIds($v['optional'] ?? []), $required);
        foreach ($required as $skill) {
            query('INSERT INTO shift_skills VALUES(?,?,1)', [$id, $skill]);
        }
        foreach ($optional as $skill) {
            query('INSERT INTO shift_skills VALUES(?,?,0)', [$id, $skill]);
        }
    } else {
        fail('Thao tác không hợp lệ.');
    }
}
