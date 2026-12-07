<?php
require_once __DIR__ . '/operations.php';
function workspace(array $u): array
{
    $uid = $u['id'];
    $vol = $u['role'] === 'volunteer';
    $args = [];
    $scope = '1=1';
    if ($u['role'] === 'organizer') {
        $scope = 'e.owner_id=?';
        $args = [$uid];
    }
    if ($vol) {
        $scope =
            "(e.status='open' OR EXISTS(SELECT 1 FROM registrations mine WHERE mine.event_id=e.id AND mine.user_id=?))";
        $args = [$uid];
    }
    $events = rows(
        "SELECT e.*, (SELECT COUNT(*) FROM registrations r WHERE r.event_id=e.id) registered,
        (SELECT COALESCE(SUM(s.capacity),0)" .
            SHIFT_FROM .
            "WHERE d.event_id=e.id) capacity,
        (SELECT COUNT(*)" .
            SHIFT_FROM .
            "JOIN assignments a ON a.shift_id=s.id WHERE d.event_id=e.id AND a.status NOT IN ('cancelled','absent')) filled
        FROM events e WHERE $scope ORDER BY (NOW() BETWEEN e.starts_at AND e.ends_at) DESC,(e.ends_at>=NOW()) DESC,e.starts_at,e.id",
        $args,
    );
    $filter = $vol ? ' AND r.user_id=?' : '';
    $mine = $vol ? [...$args, $uid] : $args;
    $regs = rows(
        "SELECT r.* FROM registrations r JOIN events e ON e.id=r.event_id WHERE $scope $filter ORDER BY r.created_at DESC,r.id DESC",
        $mine,
    );
    $peopleWhere =
        $u['role'] === 'admin'
            ? "u.role='volunteer'"
            : ($vol
                ? 'u.id=?'
                : 'EXISTS(SELECT 1 FROM registrations r JOIN events e ON e.id=r.event_id WHERE r.user_id=u.id AND e.owner_id=?)');
    $pa = $u['role'] === 'admin' ? [] : [$uid];
    $people = rows(
        "SELECT u.id,u.name,u.email,u.phone,u.student_code,u.reputation,
        (SELECT COUNT(*) FROM assignments a WHERE a.user_id=u.id AND a.status='done') completed,
        (SELECT ROUND(COALESCE(SUM(TIMESTAMPDIFF(SECOND,check_in,check_out)),0)/3600,2) FROM assignments a WHERE a.user_id=u.id AND a.status='done') hours,
        (SELECT ROUND(100*SUM(a.status='done')/NULLIF(COUNT(*),0)) FROM assignments a WHERE a.user_id=u.id AND a.status IN ('done','absent')) attendance
        FROM users u WHERE $peopleWhere ORDER BY u.name",
        $pa,
    );
    $dep = rows("SELECT d.* FROM event_departments d JOIN events e ON e.id=d.event_id WHERE $scope", $args);
    $positions = rows(
        "SELECT p.* FROM positions p JOIN event_departments d ON d.id=p.department_id JOIN events e ON e.id=d.event_id WHERE $scope",
        $args,
    );
    $shifts = rows(
        "SELECT s.*,d.event_id,d.id department_id,d.name department,p.name position_name,
        (SELECT COUNT(*) FROM assignments a WHERE a.shift_id=s.id AND a.status NOT IN ('absent','cancelled')) filled" .
            SHIFT_FROM .
            "JOIN events e ON e.id=d.event_id WHERE $scope ORDER BY s.starts_at,s.id",
        $args,
    );
    $af = $vol ? " AND a.user_id=? AND a.status<>'draft'" : '';
    $assign = rows(
        'SELECT a.id,a.user_id,a.shift_id,a.status,a.check_in,a.check_out,a.late,d.event_id,h.id evaluation_id' .
            SHIFT_FROM .
            "JOIN events e ON e.id=d.event_id JOIN assignments a ON a.shift_id=s.id LEFT JOIN reputation_history h ON h.assignment_id=a.id WHERE $scope $af",
        $mine,
    );
    $absence = rows(
        'SELECT ar.*,d.event_id,a.user_id,a.shift_id' .
            SHIFT_FROM .
            "JOIN events e ON e.id=d.event_id JOIN assignments a ON a.shift_id=s.id JOIN absence_requests ar ON ar.assignment_id=a.id WHERE $scope $af ORDER BY ar.id DESC",
        $mine,
    );
    $replFilter = $vol ? ' AND rr.user_id=?' : '';
    $repl = rows(
        'SELECT rr.*,s.id shift_id,d.event_id' .
            SHIFT_FROM .
            "JOIN events e ON e.id=d.event_id JOIN assignments a ON a.shift_id=s.id JOIN absence_requests ar ON ar.assignment_id=a.id JOIN replacement_requests rr ON rr.absence_id=ar.id WHERE $scope $replFilter ORDER BY rr.id DESC",
        $mine,
    );
    $stand = rows(
        "SELECT st.* FROM standby_registrations st JOIN events e ON e.id=st.event_id WHERE $scope" .
            ($vol ? ' AND st.user_id=?' : ''),
        $mine,
    );
    $history = rows(
        'SELECT h.*,a.user_id,d.event_id,s.name shift_name,rev.name reviewer' .
            SHIFT_FROM .
            "JOIN events e ON e.id=d.event_id JOIN assignments a ON a.shift_id=s.id JOIN reputation_history h ON h.assignment_id=a.id JOIN users rev ON rev.id=h.reviewer_id WHERE $scope $af ORDER BY h.id DESC",
        $mine,
    );
    return [
        'user' => $u,
        'events' => $events,
        'people' => $people,
        'registrations' => $regs,
        'departments' => $dep,
        'positions' => $positions,
        'shifts' => $shifts,
        'assignments' => $assign,
        'absences' => $absence,
        'invitations' => $repl,
        'standby' => $stand,
        'history' => $history,
        'skills' => rows('SELECT * FROM skills ORDER BY name'),
        'userSkills' => rows(
            "SELECT us.* FROM user_skills us JOIN users u ON u.id=us.user_id WHERE $peopleWhere",
            $pa,
        ),
        'windows' => rows(
            "SELECT v.* FROM availability v JOIN users u ON u.id=v.user_id WHERE $peopleWhere ORDER BY v.starts_at",
            $pa,
        ),
        'shiftSkills' => rows(
            'SELECT t.*' .
                SHIFT_FROM .
                "JOIN shift_skills t ON t.shift_id=s.id JOIN events e ON e.id=d.event_id WHERE $scope",
            $args,
        ),
        'notifications' => rows('SELECT * FROM notifications WHERE user_id=? ORDER BY id DESC LIMIT 100', [$uid]),
        'accounts' =>
            $u['role'] === 'admin' ? rows('SELECT id,name,email,role,active FROM users ORDER BY id') : [],
        'scheduledHours' => array_column(
            rows(
                "SELECT u.id,ROUND(SUM(TIMESTAMPDIFF(SECOND,s.starts_at,s.ends_at))/3600,2) hours FROM assignments a JOIN users u ON u.id=a.user_id JOIN event_shifts s ON s.id=a.shift_id WHERE $peopleWhere AND a.status NOT IN ('cancelled','absent') GROUP BY u.id",
                $pa,
            ),
            'hours',
            'id',
        ),
        'now' => date('Y-m-d H:i:s'),
    ];
}
function directorySearch(array $u, array $v): array
{
    role($u, 'admin', 'organizer');
    $sql =
        "SELECT DISTINCT u.id FROM users u LEFT JOIN registrations r ON r.user_id=u.id LEFT JOIN events e ON e.id=r.event_id WHERE u.role='volunteer'";
    $p = [];
    if ($u['role'] === 'organizer') {
        $sql .= ' AND e.owner_id=?';
        $p[] = $u['id'];
    }
    foreach (
        [
            'skill' => ' AND EXISTS(SELECT 1 FROM user_skills t WHERE t.user_id=u.id AND t.skill_id=?)',
            'status' => ' AND r.status=?',
            'reputation' => ' AND u.reputation>=?',
        ]
        as $k => $clause
    ) {
        if (isset($v[$k]) && $v[$k] !== '') {
            $sql .= $clause;
            $p[] = $v[$k];
        }
    }
    $term = '%' . trim($v['q'] ?? '') . '%';
    return array_column(
        rows($sql . ' AND (u.name LIKE ? OR u.student_code LIKE ? OR u.email LIKE ?) ORDER BY u.id', [
            ...$p,
            $term,
            $term,
            $term,
        ]),
        'id',
    );
}
