import {
    S,
    $,
    esc,
    icon,
    find,
    same,
    ev,
    forEvent,
    peopleSkills,
    shiftName,
    day,
    time,
    when,
    labels,
    badge,
    status,
    avatar,
    button,
    idAttr,
    empty,
    section,
    head,
    opt,
    opts,
    select,
    input,
    field,
    tags,
    table,
    modal,
    form,
    hours,
    metrics,
    checkList,
} from './ui.js';
import { personDetail } from './dispatch.js';
const mine = () =>
    S.data.assignments
        .filter((a) => same(a.user_id, S.data.user.id) && a.status !== 'cancelled')
        .sort((a, b) =>
            find('shifts', a.shift_id).starts_at.localeCompare(find('shifts', b.shift_id).starts_at),
        );
function scheduleCards(arr) {
    if (!arr.length) return empty('Chưa có ca trực trong khoảng thời gian này.');
    return (
        '<div class="timeline">' +
        arr
            .map((a) => {
                const s = find('shifts', a.shift_id),
                    e = find('events', a.event_id),
                    req = S.data.absences.find((x) => same(x.assignment_id, a.id));
                const can =
                    s.ends_at > S.data.now && !a.check_in && ['published', 'confirmed'].includes(a.status);
                return (
                    '<article class="time-item ' +
                    esc(e.cover) +
                    '"><div class="datebox"><b>' +
                    s.starts_at.slice(8, 10) +
                    '</b><small>Thg ' +
                    Number(s.starts_at.slice(5, 7)) +
                    '</small></div><div class="time-body"><div class="request-line"><h3>' +
                    esc(shiftName(s.id)) +
                    '</h3>' +
                    status(a.status) +
                    '</div><strong>' +
                    esc(e.name) +
                    '</strong><small>' +
                    icon('clock') +
                    time(s.starts_at) +
                    ' – ' +
                    time(s.ends_at) +
                    ' · ' +
                    esc(e.location) +
                    '</small><div class="actions">' +
                    (can && a.status === 'published'
                        ? button('Xác nhận ca', 'confirm', idAttr(a.id), 'primary')
                        : '') +
                    (can && !req
                        ? button('Báo vắng', 'absence-form', idAttr(a.id), 'secondary')
                        : req
                          ? badge('Báo vắng · ' + labels[req.status])
                          : '') +
                    '</div></div></article>'
                );
            })
            .join('') +
        '</div>'
    );
}
export function personal() {
    const d = S.data,
        p = find('people', d.user.id),
        all = mine(),
        upcoming = all.filter(
            (a) => find('shifts', a.shift_id).ends_at >= d.now && !['done', 'absent'].includes(a.status),
        );
    if (S.page === 'calendar')
        return (
            head('Lịch cá nhân', 'Các phân công đã công bố, sắp xếp theo thời gian.') +
            section('Lịch trực của tôi', scheduleCards(all))
        );
    if (S.page === 'profile')
        return (
            head(
                'Hồ sơ năng lực',
                'Kỹ năng, lịch khả dụng và lịch sử hoạt động của bạn.',
                button('Sửa hồ sơ', 'profile-form', '', 'primary', 'pencil'),
            ) +
            '<div class="columns equal"><section class="panel">' +
            personDetail(p) +
            '</section>' +
            section(
                'Khoảng thời gian rảnh',
                d.windows
                    .map(
                        (w) =>
                            '<div class="request-row"><span>' +
                            when(w.starts_at) +
                            '<small>đến ' +
                            when(w.ends_at) +
                            '</small></span>' +
                            button('Xóa', 'available-delete', idAttr(w.id), 'linkbtn danger') +
                            '</div>',
                    )
                    .join('') || empty('Chưa khai báo lịch rảnh.'),
                button('Thêm', 'available-form', '', 'secondary', 'plus'),
            ) +
            '</div>' +
            section(
                'Lịch sử đánh giá',
                table(
                    ['Ca trực', 'Kết quả', 'Điểm', 'Người đánh giá', 'Thời gian'],
                    d.history.map((h) => [
                        esc(h.shift_name),
                        esc(h.reason),
                        (h.delta > 0 ? '+' : '') + h.delta,
                        esc(h.reviewer),
                        when(h.created_at),
                    ]),
                ),
            ) +
            section(
                'Lịch sử tham gia',
                scheduleCards(all.filter((a) => ['done', 'absent'].includes(a.status))),
            )
        );
    const registerList = table(
        ['Sự kiện', 'Hồ sơ', 'Dự bị'],
        d.registrations.map((r) => {
            const e = find('events', r.event_id),
                on = d.standby.some((x) => same(x.event_id, e.id));
            return [
                button(e.name, 'event', idAttr(e.id), 'linkbtn'),
                status(r.status),
                r.status === 'approved' && e.ends_at > d.now && e.status !== 'finished'
                    ? button(
                          on ? 'Rút đăng ký dự bị' : 'Đăng ký dự bị',
                          'standby',
                          idAttr(e.id) + ' data-on="' + (on ? 0 : 1) + '"',
                          'secondary',
                      )
                    : '—',
            ];
        }),
    );
    if (S.page === 'requests')
        return (
            head('Yêu cầu và thông báo', 'Phản hồi lời mời và theo dõi các yêu cầu đã gửi.') +
            section(
                'Lời mời thay thế',
                d.invitations
                    .map(
                        (r) =>
                            '<div class="request-row"><span><b>' +
                            esc(shiftName(r.shift_id)) +
                            '</b><small>' +
                            esc(find('events', r.event_id).name) +
                            ' · ' +
                            when(find('shifts', r.shift_id).starts_at) +
                            '</small></span><div class="actions">' +
                            (r.status === 'pending'
                                ? button(
                                      'Nhận ca',
                                      'reply',
                                      idAttr(r.id) + ' data-status="accepted"',
                                      'primary',
                                  ) + button('Từ chối', 'reply', idAttr(r.id) + ' data-status="declined"')
                                : r.status === 'closed'
                                  ? badge('Đã đóng')
                                  : status(r.status)) +
                            '</div></div>',
                    )
                    .join('') || empty('Chưa có lời mời thay thế.'),
            ) +
            section(
                'Yêu cầu báo vắng',
                table(
                    ['Ca', 'Lý do', 'Trạng thái'],
                    d.absences.map((a) => [esc(shiftName(a.shift_id)), esc(a.reason), status(a.status)]),
                ),
            ) +
            section('Thông báo', notificationList())
        );
    return (
        head(
            'Tổng quan cá nhân',
            'Xin chào ' + p.name + '. Đây là lịch hoạt động của bạn.',
            button('Khám phá sự kiện', 'go-events', '', 'primary', 'compass'),
        ) +
        metrics([
            [
                'Sự kiện sắp tham gia',
                new Set(upcoming.map((a) => a.event_id)).size,
                'Đã có lịch phân công',
                'calendar-event',
                'blue',
            ],
            [
                'Ca sắp tới',
                upcoming.length,
                upcoming.length ? when(find('shifts', upcoming[0].shift_id).starts_at) : 'Chưa có lịch mới',
                'clock',
                'purple',
            ],
            ['Giờ hoạt động', p.hours, p.completed + ' ca hoàn thành', 'stopwatch', 'green'],
            ['Điểm uy tín', p.reputation + '/100', 'Cập nhật sau mỗi đánh giá', 'star', 'amber'],
        ]) +
        '<div class="columns">' +
        section('Ca trực tiếp theo', scheduleCards(upcoming.slice(0, 3))) +
        section('Thông báo mới', notificationList(3)) +
        '</div>' +
        section('Đăng ký sự kiện và dự bị', registerList)
    );
}
export function notificationList(limit = 100) {
    return (
        S.data.notifications
            .slice(0, limit)
            .map(
                (n) =>
                    '<div class="request-row"><span class="metric-icon ' +
                    (Number(n.seen) ? 'neutral' : 'green') +
                    '">' +
                    icon('bell') +
                    '</span><span><b>' +
                    esc(n.message) +
                    '</b><small>' +
                    when(n.created_at) +
                    '</small></span></div>',
            )
            .join('') || empty('Chưa có thông báo mới.')
    );
}
export function profileForm() {
    const p = S.data.user;
    form(
        'Chỉnh sửa hồ sơ',
        'profile_save',
        field('Họ tên', input('name', p.name, 'text', 'required')) +
            field('MSSV', input('student_code', p.student_code, 'text', 'required')) +
            field('Số điện thoại', input('phone', p.phone, 'tel')) +
            '<h3>Kỹ năng</h3>' +
            checkList(
                'skills',
                S.data.skills,
                S.data.userSkills.map((t) => t.skill_id),
            ),
    );
}
