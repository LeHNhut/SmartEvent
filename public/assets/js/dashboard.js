import {
    S,
    $,
    icon,
    esc,
    button,
    head,
    metrics,
    total,
    percent,
    when,
    shortDay,
    chart,
    eventCard,
    section,
    empty,
    idAttr,
} from './ui.js';
export function dashboard() {
    const d = S.data,
        now = d.now;
    const active = d.events.filter((e) => e.starts_at <= now && e.ends_at >= now && e.status !== 'finished');
    const gaps = d.shifts.filter((s) => s.ends_at > now && s.filled < s.capacity),
        pending = d.registrations.filter((r) => r.status === 'pending');
    const missing = d.absences.filter((a) => a.status === 'pending');
    const important = active[0] || d.events[0];
    const actions = button('Tạo sự kiện', 'event-form', '', 'primary', 'plus-lg');
    const banner = important
        ? '<article class="spotlight"><img class="hero-art" src="assets/images/' +
          esc(important.cover) +
          '.svg" alt=""><div><div class="spot-tag"><span class="signal"></span>' +
          (active.length ? 'ĐANG DIỄN RA' : 'SỰ KIỆN NỔI BẬT') +
          '</div><h2>' +
          esc(important.name) +
          '</h2><p>' +
          icon('geo-alt') +
          esc(important.location) +
          '<span>·</span>' +
          icon('calendar3') +
          shortDay(important.starts_at) +
          ' – ' +
          shortDay(important.ends_at) +
          '</p>' +
          button('Mở bảng điều phối', 'go-board', idAttr(important.id), 'hero-btn', 'diagram-3') +
          '</div></article>'
        : '';
    const alerts = [];
    if (missing.length)
        alerts.push([
            'exclamation-triangle',
            'red',
            missing.length + ' yêu cầu báo vắng',
            d.absences.length + ' trường hợp báo vắng đã ghi nhận',
            'go-emergency',
            missing[0].event_id,
        ]);
    if (gaps.length)
        alerts.push([
            'people',
            'amber',
            gaps.length + ' ca đang thiếu người',
            'Kiểm tra các vị trí còn trống',
            'go-board',
            gaps[0].event_id,
        ]);
    if (pending.length)
        alerts.push([
            'person-lines-fill',
            'blue',
            pending.length + ' hồ sơ chờ duyệt',
            'Xem danh sách cộng tác viên đăng ký',
            'go-review',
            pending[0].event_id,
        ]);
    const alertBody = alerts
        .map(
            ([i, c, t, l, a, id]) =>
                '<button class="alert-row" data-act="' +
                a +
                '" ' +
                idAttr(id) +
                '><span class="metric-icon ' +
                c +
                '">' +
                icon(i) +
                '</span><span><strong>' +
                esc(t) +
                '</strong><small>' +
                esc(l) +
                '</small></span>' +
                icon('chevron-right') +
                '</button>',
        )
        .join('');
    const depts = new Map();
    d.shifts.forEach((s) => {
        const x = depts.get(s.department) || { name: s.department, filled: 0, capacity: 0 };
        x.filled += Number(s.filled);
        x.capacity += Number(s.capacity);
        depts.set(x.name, x);
    });
    const byDep = [...depts.values()];
    const body =
        head('Tổng quan điều hành', 'Theo dõi tình hình nhân sự và tiến độ các sự kiện.', actions) +
        banner +
        metrics([
            ['Tổng sự kiện', d.events.length, active.length + ' đang diễn ra', 'calendar-event', 'blue'],
            [
                'CTV đăng ký',
                new Set(d.registrations.map((x) => x.user_id)).size,
                d.registrations.length + ' lượt đăng ký',
                'people',
                'purple',
            ],
            [
                'Tỷ lệ lấp đầy',
                percent(total(d.events, 'filled'), total(d.events, 'capacity')) + '%',
                total(d.events, 'filled') + ' vị trí đã phân công',
                'pie-chart',
                'green',
            ],
            [
                'CTV dự bị',
                new Set(d.standby.map((x) => x.user_id)).size,
                d.standby.length + ' lượt xác nhận theo sự kiện',
                'person-check',
                'amber',
            ],
        ]) +
        '<div class="columns">' +
        section(
            'Phân bổ nhân sự theo ban',
            '<div class="chartbox"><canvas id="allocation" aria-label="Nhu cầu và số nhân sự đã phân theo ban"></canvas></div>',
            '<div class="legend"><i></i>Đã phân <i></i>Nhu cầu</div>',
        ) +
        section(
            'Cần xử lý',
            alertBody || empty('Đã xử lý tất cả yêu cầu.'),
            '<span class="count">' + alerts.length + '</span>',
        ) +
        '</div>' +
        '<div class="section-title"><h2>Sự kiện gần đây</h2>' +
        button('Tất cả sự kiện', 'go-events', '', 'linkbtn') +
        '</div><div class="cardgrid">' +
        d.events
            .slice(0, 3)
            .map((e) => eventCard(e))
            .join('') +
        '</div>' +
        '<div class="columns equal">' +
        section('Tỷ lệ chuyên cần', '<div class="chartbox"><canvas id="attendance-chart"></canvas></div>') +
        section(
            'Cộng tác viên theo kỹ năng',
            '<div class="chartbox"><canvas id="skill-chart"></canvas></div>',
        ) +
        '</div>' +
        section('Tình trạng phân ca', '<div class="chartbox"><canvas id="shifts-chart"></canvas></div>');
    $('#main').innerHTML = body;
    const bar = (id, names, sets) =>
        chart($(id), {
            type: 'bar',
            data: { labels: names, datasets: sets },
            options: {
                animation: { duration: 230 },
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: {
                    y: { beginAtZero: true, grid: { color: '#edf0f3' }, ticks: { precision: 0 } },
                    x: { grid: { display: false } },
                },
            },
        });
    bar(
        '#allocation',
        byDep.map((x) => x.name),
        [
            {
                label: 'Đã phân',
                data: byDep.map((x) => x.filled),
                backgroundColor: '#0d9488',
                borderRadius: 4,
                maxBarThickness: 24,
            },
            {
                label: 'Nhu cầu',
                data: byDep.map((x) => x.capacity),
                backgroundColor: '#ccdde2',
                borderRadius: 4,
                maxBarThickness: 24,
            },
        ],
    );
    const assignments = d.assignments;
    const present = assignments.filter((a) => a.check_in).length,
        absent = assignments.filter((a) => a.status === 'absent').length;
    const attendanceLabels = [
        'Có mặt · ' + percent(present, present + absent) + '%',
        'Vắng mặt · ' + percent(absent, present + absent) + '%',
    ];
    chart($('#attendance-chart'), {
        type: 'doughnut',
        data: {
            labels: attendanceLabels,
            datasets: [{ data: [present, absent], backgroundColor: ['#0d9488', '#cf677a'], borderWidth: 2 }],
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '72%',
            plugins: { legend: { position: 'right' } },
        },
    });
    const full = d.shifts.filter((s) => s.filled >= s.capacity).length,
        partial = d.shifts.filter((s) => s.filled > 0 && s.filled < s.capacity).length;
    bar(
        '#shifts-chart',
        ['Đã đủ người', 'Đã phân một phần', 'Chưa phân công'],
        [
            {
                data: [full, partial, d.shifts.length - full - partial],
                backgroundColor: ['#0d9488', '#e7ae50', '#a1babf'],
                borderRadius: 4,
                maxBarThickness: 44,
            },
        ],
    );
    bar(
        '#skill-chart',
        d.skills.map((x) => x.name),
        [
            {
                data: d.skills.map((x) => d.userSkills.filter((t) => t.skill_id === x.id).length),
                backgroundColor: '#839bb6',
                borderRadius: 4,
            },
        ],
    );
}
