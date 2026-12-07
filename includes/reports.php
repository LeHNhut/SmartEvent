<?php
require_once __DIR__ . '/data.php';
function reportData(array $u, array $v): array
{
    role($u, 'admin', 'organizer');
    $where = ['1=1'];
    $args = [];
    if ($u['role'] === 'organizer') {
        $where[] = 'e.owner_id=?';
        $args[] = $u['id'];
    }
    foreach (['event_id' => 'e.id', 'department_id' => 'd.id'] as $key => $column) {
        if (!empty($v[$key])) {
            $where[] = "$column=?";
            $args[] = (int) $v[$key];
        }
    }
    foreach (['from' => 's.starts_at>=?', 'to' => 's.starts_at<=?'] as $k => $clause) {
        if (!empty($v[$k])) {
            $where[] = $clause;
            $args[] = dateValue([$k => $v[$k] . ($k === 'from' ? ' 00:00:00' : ' 23:59:59')], $k);
        }
    }
    if (!empty($v['from']) && !empty($v['to']) && $v['from'] > $v['to']) {
        fail('Ngày bắt đầu bộ lọc phải trước ngày kết thúc.');
    }
    $from = SHIFT_FROM . 'JOIN events e ON e.id=d.event_id ';
    $filter = ' WHERE ' . implode(' AND ', $where);
    $shifts = rows(
        "SELECT s.*,d.event_id,d.name department, (SELECT COUNT(*) FROM assignments a WHERE a.shift_id=s.id AND a.status NOT IN ('cancelled','absent')) filled" .
            $from .
            $filter .
            ' ORDER BY s.starts_at,s.id',
        $args,
    );
    $people = rows(
        "SELECT u.id,u.name,u.student_code,u.reputation,COUNT(*) shifts,SUM(a.status='done') done,SUM(a.status='absent') absent,
        SUM(a.check_in IS NOT NULL) present,SUM(a.late=1 AND a.check_in IS NOT NULL) late,
        ROUND(SUM(IF(a.status='done',TIMESTAMPDIFF(SECOND,a.check_in,a.check_out),0))/3600,2) hours" .
            $from .
            'JOIN assignments a ON a.shift_id=s.id JOIN users u ON u.id=a.user_id' .
            $filter .
            " AND a.status<>'cancelled' GROUP BY u.id ORDER BY u.reputation DESC,hours DESC,u.id",
        $args,
    );
    $replacements = row(
        "SELECT COUNT(rr.id) sent,COALESCE(SUM(rr.status='accepted'),0) success" .
            $from .
            'JOIN assignments a ON a.shift_id=s.id JOIN absence_requests ar ON ar.assignment_id=a.id JOIN replacement_requests rr ON rr.absence_id=ar.id' .
            $filter,
        $args,
    );
    $contexts = [];
    $depts = [];
    $missingSkills = [];
    $standby = [];
    $insights = [];
    foreach ($shifts as &$s) {
        $e = $s['event_id'];
        $contexts[$e] ??= scheduleContext($e);
        foreach ($contexts[$e]['people'] as $person) {
            if ($person['standby']) {
                $standby[$e . '-' . $person['id']] = true;
            }
        }
        $s['eligible'] = count(getEligibleVolunteers($contexts[$e], $s['id']));
        $name = $s['department'];
        $depts[$name] ??= ['name' => $name, 'capacity' => 0, 'filled' => 0];
        $depts[$name]['capacity'] += $s['capacity'];
        $depts[$name]['filled'] += $s['filled'];
        if (
            $s['ends_at'] > date('Y-m-d H:i:s') &&
            $s['capacity'] > $s['filled'] &&
            $s['eligible'] < $s['capacity'] - $s['filled']
        ) {
            foreach ($contexts[$e]['shifts'][$s['id']]['required'] as $skill) {
                $missingSkills[$skill] = true;
            }
        }
    }
    unset($s);
    $depts = array_values($depts);
    usort($depts, fn($a, $b) => $a['filled'] / $a['capacity'] <=> $b['filled'] / $b['capacity']);
    if ($depts && $depts[0]['capacity'] > $depts[0]['filled']) {
        $insights[] =
            'Ban ' .
            $depts[0]['name'] .
            ' có tỷ lệ lấp đầy thấp nhất (' .
            round((100 * $depts[0]['filled']) / $depts[0]['capacity']) .
            '%).';
    }
    $gaps = 0;
    foreach ($shifts as $s) {
        if ($s['ends_at'] > date('Y-m-d H:i:s')) {
            $gaps += max(0, $s['capacity'] - $s['filled']);
        }
    }
    if (count($standby) < $gaps) {
        $insights[] =
            'Có ' .
            $gaps .
            ' vị trí sắp tới còn thiếu và ' .
            count($standby) .
            ' lượt đăng ký dự bị. Cần bổ sung lực lượng hỗ trợ.';
    }
    $hours = array_column($people, 'hours');
    if (count($hours) > 1 && max($hours) > (2 * array_sum($hours)) / count($hours)) {
        $insights[] = 'Số giờ thực tế cao nhất vượt gấp đôi mức trung bình. BTC nên xem lại phân bổ công việc.';
    }
    return [
        'shifts' => $shifts,
        'people' => $people,
        'departments' => $depts,
        'replacements' => $replacements,
        'standby' => count($standby),
        'missingSkills' => array_keys($missingSkills),
        'insights' => $insights,
    ];
}
