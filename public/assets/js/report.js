import {
    S,
    $,
    esc,
    icon,
    find,
    same,
    percent,
    total,
    when,
    head,
    button,
    opt,
    opts,
    field,
    metrics,
    section,
    table,
    badge,
    tags,
    api,
    empty,
} from './ui.js';
export async function reports(embedded = false) {
    const f = S.filters,
        eid = embedded ? S.eid : f.reportEvent || '';
    const ds = S.data.departments.filter((d) => !eid || same(d.event_id, eid));
    const params = { event_id: eid, department_id: f.department || '', from: f.from || '', to: f.to || '' };
    const toolbar =
        '<div class="tools report-tools">' +
        (embedded
            ? ''
            : field(
                  'Sự kiện',
                  '<select data-filter="reportEvent">' +
                      opt('', 'Tất cả sự kiện', eid) +
                      opts(S.data.events, eid) +
                      '</select>',
              )) +
        field(
            'Ban',
            '<select data-filter="department">' +
                opt('', 'Tất cả ban', f.department) +
                ds
                    .map((d) =>
                        opt(
                            d.id,
                            d.name + (!eid ? ' · ' + find('events', d.event_id).name : ''),
                            f.department,
                        ),
                    )
                    .join('') +
                '</select>',
        ) +
        field('Từ ngày', '<input type="date" data-filter="from" value="' + esc(params.from) + '">') +
        field('Đến ngày', '<input type="date" data-filter="to" value="' + esc(params.to) + '">') +
        '<a class="secondary" href="api.php?' +
        esc(new URLSearchParams({ action: 'csv', ...params }).toString()) +
        '">' +
        icon('download') +
        'Xuất CSV</a></div>';
    const target = $('#report-content');
    target.innerHTML =
        (embedded
            ? ''
            : head(
                  'Thống kê và báo cáo',
                  'Theo dõi mức độ sẵn sàng trước sự kiện và hiệu quả sau khi kết thúc.',
              )) +
        toolbar +
        '<div class="report-output">' +
        empty('Đang tổng hợp báo cáo…') +
        '</div>';
    const node = target.querySelector('.report-output');
    const v = ++S.version;
    const r = await api('report', params);
    if (v !== S.version) return;
    const p = r.people,
        sh = r.shifts,
        filled = total(sh, 'filled'),
        capacity = total(sh, 'capacity');
    const present = total(p, 'present'),
        absent = total(p, 'absent'),
        late = total(p, 'late');
    node.innerHTML =
        metrics([
            [
                'Tỷ lệ lấp đầy',
                percent(filled, capacity) + '%',
                filled + ' / ' + capacity + ' vị trí',
                'people',
                'green',
            ],
            [
                'Tỷ lệ chuyên cần',
                percent(present, present + absent) + '%',
                present + ' lượt có mặt',
                'person-check',
                'blue',
            ],
            [
                'Giờ hoạt động',
                Number(total(p, 'hours').toFixed(2)),
                total(p, 'done') + ' ca hoàn thành',
                'clock',
                'purple',
            ],
            [
                'Thay thế thành công',
                percent(r.replacements.success, r.replacements.sent) + '%',
                r.replacements.success + ' nhận / ' + r.replacements.sent + ' lời mời',
                'arrow-repeat',
                'amber',
            ],
        ]) +
        section(
            'Nhận xét từ dữ liệu',
            r.insights.map((x) => '<p class="insight">' + icon('lightbulb') + esc(x) + '</p>').join('') ||
                empty('Chưa có chênh lệch cần lưu ý.'),
        ) +
        '<div class="columns equal">' +
        section(
            'Sẵn sàng nhân sự',
            '<div class="details"><dl><dt>Đăng ký dự bị</dt><dd>' +
                r.standby +
                '</dd><dt>Kỹ năng cần bổ sung</dt><dd>' +
                (tags(r.missingSkills.map((id) => find('skills', id).name)) || '—') +
                '</dd></dl></div>' +
                table(
                    ['Ban', 'Đã phân / cần', 'Còn thiếu'],
                    r.departments.map((d) => [
                        esc(d.name),
                        d.filled + '/' + d.capacity,
                        Math.max(0, d.capacity - d.filled),
                    ]),
                ),
        ) +
        section(
            'Kết quả tham gia',
            '<div class="details"><dl><dt>Đi trễ / đã đến</dt><dd>' +
                percent(late, present) +
                '%</dd><dt>Bỏ ca / đã ghi nhận</dt><dd>' +
                percent(absent, present + absent) +
                '%</dd><dt>Số lượt tái điều phối thành công</dt><dd>' +
                r.replacements.success +
                '</dd></dl></div>',
        ) +
        '</div>' +
        section(
            'Nhu cầu theo từng ca',
            table(
                ['Ca trực', 'Thời gian', 'Đã phân / cần', 'Ứng viên đủ điều kiện'],
                sh.map((s) => [
                    esc(s.department + ' · ' + s.name),
                    when(s.starts_at),
                    s.filled + '/' + s.capacity,
                    s.eligible,
                ]),
            ),
        ) +
        section(
            'Xếp hạng uy tín',
            table(
                ['CTV', 'MSSV', 'Uy tín', 'Ca hoàn thành', 'Giờ thực tế'],
                p.map((u) => [
                    esc(u.name),
                    esc(u.student_code),
                    badge(u.reputation + '/100', 'green'),
                    u.done,
                    u.hours,
                ]),
            ),
        );
}
