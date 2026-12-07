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
    shortDay,
    time,
    when,
    labels,
    badge,
    status,
    avatar,
    button,
    idAttr,
    empty,
    progress,
    section,
    head,
    opt,
    opts,
    select,
    input,
    field,
    tags,
    eventSelect,
    table,
    api,
    modal,
    form,
    hours,
    checkList,
} from './ui.js';
import { search } from './catalog.js';
const currentAssignments = (sid) =>
    S.data.assignments.filter((a) => same(a.shift_id, sid) && !['cancelled', 'absent'].includes(a.status));
const free = (uid, s) =>
    S.data.windows.some((w) => same(w.user_id, uid) && w.starts_at <= s.starts_at && w.ends_at >= s.ends_at);
export function personDetail(p) {
    return (
        '<div class="profile-top">' +
        avatar(p) +
        '<h3>' +
        esc(p.name) +
        '</h3><small>' +
        esc(p.student_code) +
        '</small></div><div class="detail-body"><dl><dt>Điểm uy tín</dt><dd>' +
        p.reputation +
        '/100</dd><dt>Ca hoàn thành</dt><dd>' +
        p.completed +
        '</dd><dt>Giờ thực tế</dt><dd>' +
        p.hours +
        ' giờ</dd><dt>Chuyên cần</dt><dd>' +
        (p.attendance == null ? '—' : p.attendance + '%') +
        '</dd></dl><div class="skilltags">' +
        tags(peopleSkills(p.id)) +
        '</div><small>' +
        esc(p.email) +
        '<br>' +
        esc(p.phone) +
        '</small></div>'
    );
}
function staffCard(p, s, a = null) {
    const skills = peopleSkills(p.id),
        available = free(p.id, s);
    const allocated = S.data.scheduledHours?.[p.id] ?? 0;
    return (
        '<article class="staff-card" draggable="true" data-drag-person="' +
        p.id +
        '" data-source="' +
        (a?.id || 0) +
        '"><div class="who">' +
        avatar(p, true) +
        '<button data-act="focus-person" ' +
        idAttr(p.id) +
        '>' +
        esc(p.name) +
        '</button>' +
        icon('grip-vertical') +
        '</div><small>' +
        esc(skills.slice(0, 2).join(' · ')) +
        '</small><div class="staff-meta"><span>' +
        icon('star') +
        p.reputation +
        '</span><span>' +
        icon('clock') +
        allocated +
        ' giờ</span><span class="' +
        (available ? 'green-text' : '') +
        '">' +
        (available ? 'Rảnh' : 'Bận') +
        '</span></div><div class="card-actions">' +
        button(
            a ? 'Chuyển ca' : 'Phân công',
            'manual',
            idAttr(p.id) + ' data-source="' + (a?.id || 0) + '"',
            'linkbtn',
        ) +
        (a ? button('Gỡ', 'unassign', idAttr(a.id), 'linkbtn danger') : '') +
        '</div></article>'
    );
}
export function board(embedded = false) {
    const shifts = forEvent('shifts');
    if (!shifts.some((s) => same(s.id, S.sid))) S.sid = shifts[0]?.id || 0;
    const target = find('shifts', S.sid);
    const f = S.filters;
    const approved = forEvent('registrations')
        .filter((r) => r.status === 'approved')
        .map((r) => find('people', r.user_id));
    const pool = approved.filter(
        (p) =>
            !currentAssignments(S.sid).some((a) => same(a.user_id, p.id)) &&
            (!f.skill || S.data.userSkills.some((t) => same(t.user_id, p.id) && same(t.skill_id, f.skill))) &&
            (!f.available || free(p.id, target)) &&
            (p.name + ' ' + (p.student_code || '')).toLocaleLowerCase('vi').includes((f.q || '').toLocaleLowerCase('vi')),
    );
    let heading = embedded
        ? ''
        : head('Bảng điều phối', 'Phân công cộng tác viên theo kỹ năng và lịch rảnh.', eventSelect());
    if (!shifts.length) return heading + empty('Hãy tạo ban, vị trí và ca trực để bắt đầu điều phối.');
    const toolbar =
        '<div class="tools">' +
        button('Đề xuất tự động', 'proposal', '', 'primary', 'stars') +
        button('Công bố lịch', 'publish', '', 'secondary', 'send') +
        '<span class="spacer"></span><span class="muted">' +
        icon('arrows-move') +
        ' Kéo thẻ CTV vào ca trực</span></div>';
    const filters =
        search('Tìm cộng tác viên…') +
        '<div class="filters"><select aria-label="Lọc kỹ năng" data-filter="skill">' +
        opt('', 'Mọi kỹ năng', f.skill) +
        opts(S.data.skills, f.skill) +
        '</select><label class="tick"><input type="checkbox" data-filter="available" ' +
        (f.available ? 'checked' : '') +
        '>Rảnh trong ca</label></div>';
    const ds = forEvent('departments');
    const center = ds
        .map(
            (d) =>
                '<div class="dept-title">' +
                icon('collection') +
                ' ' +
                esc(d.name) +
                '</div>' +
                shifts
                    .filter((s) => same(s.department_id, d.id))
                    .map((s) => {
                        const list = currentAssignments(s.id);
                        const required = S.data.shiftSkills
                            .filter((t) => same(t.shift_id, s.id) && Number(t.required))
                            .map((t) => find('skills', t.skill_id).name);
                        return (
                            '<section class="shift-card ' +
                            (same(s.id, S.sid) ? 'selected' : '') +
                            '" data-drop-shift="' +
                            s.id +
                            '"><div class="shift-line"><button data-act="focus-shift" ' +
                            idAttr(s.id) +
                            '>' +
                            esc(s.name) +
                            '</button>' +
                            badge(s.filled + '/' + s.capacity, s.filled >= s.capacity ? 'green' : 'amber') +
                            '</div><small>' +
                            esc(s.position_name) +
                            ' · ' +
                            shortDay(s.starts_at) +
                            ' · ' +
                            time(s.starts_at) +
                            '–' +
                            time(s.ends_at) +
                            '</small><div class="skilltags">' +
                            tags(required) +
                            '</div>' +
                            progress(s.filled, s.capacity) +
                            '<div class="assigned-grid">' +
                            list.map((a) => staffCard(find('people', a.user_id), s, a)).join('') +
                            '</div>' +
                            button('Ứng viên phù hợp', 'eligible', idAttr(s.id), 'linkbtn', 'person-check') +
                            '</section>'
                        );
                    })
                    .join(''),
        )
        .join('');
    const p = find('people', S.person);
    const detail = p.id
        ? '<section class="panel">' + personDetail(p) + '</section>'
        : section(
              'Chi tiết ca',
              '<div class="detail-body"><h3>' +
                  esc(target.department) +
                  ' · ' +
                  esc(target.name) +
                  '</h3><p>' +
                  when(target.starts_at) +
                  ' – ' +
                  time(target.ends_at) +
                  '</p><dl><dt>Nhu cầu</dt><dd>' +
                  target.capacity +
                  ' người</dd><dt>Đã phân</dt><dd>' +
                  target.filled +
                  ' người</dd></dl>' +
                  button('Xem ứng viên', 'eligible', idAttr(target.id), 'secondary', 'people') +
                  '</div>',
          );
    return (
        heading +
        toolbar +
        '<div class="board-grid"><section class="pool panel" data-drop-pool><div class="panel-head"><h2>CTV đã duyệt</h2><span class="count">' +
        pool.length +
        '</span></div><div class="pool-body">' +
        field(
            'Ca đang xét',
            '<select data-filter="shift">' +
                shifts
                    .map((s) => opt(s.id, shiftName(s.id) + ' · ' + shortDay(s.starts_at), S.sid))
                    .join('') +
                '</select>',
        ) +
        filters +
        pool.map((p) => staffCard(p, target)).join('') +
        (pool.length ? '' : empty('Không có CTV phù hợp bộ lọc.')) +
        '</div></section><div class="shift-column">' +
        center +
        '</div><aside class="detail-col">' +
        detail +
        '</aside></div>'
    );
}
export function manual(uid, source = 0) {
    const shifts = forEvent('shifts').filter(
        (s) => s.ends_at > S.data.now && (!source || !same(s.id, find('assignments', source).shift_id)),
    );
    if (!shifts.length) {
        modal('Phân công ' + find('people', uid).name, empty('Không còn ca trực phù hợp để phân công.'));
        return;
    }
    form(
        'Phân công ' + find('people', uid).name,
        'assign',
        field(
            'Ca trực',
            select(
                'shift_id',
                shifts
                    .map((s) =>
                        opt(
                            s.id,
                            shiftName(s.id) + ' · ' + when(s.starts_at) + ' · ' + s.filled + '/' + s.capacity,
                            S.sid,
                        ),
                    )
                    .join(''),
            ),
        ),
        { event_id: S.eid, user_id: uid, source_id: source },
        'Xác nhận phân công',
    );
}
export async function showProposal() {
    modal('Đề xuất phân ca', empty('Đang xếp hạng ứng viên…'));
    const eid = S.eid,
        proposal = await api('proposal', { event_id: eid });
    const list = proposal.items;
    const approved = forEvent('registrations')
        .filter((r) => r.status === 'approved')
        .map((r) => find('people', r.user_id));
    const body =
        '<div class="proposal-summary">' +
        badge(new Set(list.map((x) => x.shift_id)).size + ' ca bổ sung', 'blue') +
        badge(list.length + ' vị trí lấp đầy', 'green') +
        badge(proposal.gaps.reduce((n, g) => n + g.missing, 0) + ' vị trí còn thiếu', 'amber') +
        '</div><p class="muted">Bỏ chọn hoặc đổi CTV trước khi lưu. Hệ thống sẽ kiểm tra lại toàn bộ phương án.</p>' +
        list
            .map(
                (i) =>
                    '<div class="proposal-row"><label class="tick"><input type="checkbox" data-pick="' +
                    i.shift_id +
                    '" checked>' +
                    esc(i.shift) +
                    '</label>' +
                    select('candidate', opts(approved, i.user_id)) +
                    '</div>',
            )
            .join('') +
        proposal.gaps
            .map(
                (g) =>
                    '<p class="notice"><b>' +
                    esc(g.shift) +
                    '</b> · thiếu ' +
                    g.missing +
                    '<br>' +
                    Object.keys(g.reasons).map(esc).join(' ') +
                    '</p>',
            )
            .join('') +
        (list.length
            ? '<div class="form-foot">' +
              button('Hủy', 'close') +
              button('Xác nhận phương án', 'apply-proposal', idAttr(eid), 'primary') +
              '</div>'
            : empty('Chưa có vị trí có thể bổ sung.'));
    modal('Xem trước đề xuất', body);
}
export async function showEligible(sid) {
    const arr = await api('eligible', { event_id: S.eid, shift_id: sid });
    modal(
        'Ứng viên · ' + shiftName(sid),
        arr.length
            ? arr
                  .map(
                      (p) =>
                          '<div class="request-row"><span><b>' +
                          esc(p.name) +
                          '</b><small>' +
                          p.match +
                          ' kỹ năng khớp · ' +
                          p.reputation +
                          ' điểm · ' +
                          p.hours +
                          ' giờ đã phân</small></span>' +
                          button(
                              'Phân công',
                              'direct-assign',
                              idAttr(p.id) + ' data-shift="' + sid + '"',
                              'secondary',
                          ) +
                          '</div>',
                  )
                  .join('')
            : empty('Chưa có ứng viên đáp ứng mọi điều kiện.'),
    );
}
export function emergency() {
    const data = forEvent('absences');
    return (
        head('Trung tâm tái điều phối', 'Xử lý báo vắng và mời người thay thế cho ca thiếu.', eventSelect()) +
        '<div class="columns equal">' +
        section(
            'Yêu cầu báo vắng',
            data.length
                ? data
                      .map((a) => {
                          const p = find('people', a.user_id),
                              s = find('shifts', a.shift_id);
                          const reps = forEvent('invitations').filter((r) => same(r.absence_id, a.id));
                          return (
                              '<article class="request"><div class="request-line"><div class="who">' +
                              avatar(p) +
                              '<div><strong>' +
                              esc(p.name) +
                              '</strong><small>' +
                              esc(shiftName(s.id)) +
                              ' · ' +
                              when(s.starts_at) +
                              '</small></div></div>' +
                              status(a.status) +
                              '</div><p>' +
                              esc(a.reason) +
                              '</p><div class="actions">' +
                              (a.status === 'pending'
                                  ? button(
                                        'Chấp thuận',
                                        'absence-review',
                                        idAttr(a.id) + ' data-status="approved"',
                                        'primary',
                                    ) +
                                    button(
                                        'Từ chối',
                                        'absence-review',
                                        idAttr(a.id) + ' data-status="rejected"',
                                    )
                                  : a.status === 'approved' && !reps.some((r) => r.status === 'accepted')
                                    ? button(
                                          'Tìm người thay thế',
                                          'candidates',
                                          idAttr(a.id),
                                          'secondary',
                                          'person-plus',
                                      )
                                    : '') +
                              '</div>' +
                              reps
                                  .map(
                                      (r) =>
                                          '<small>' +
                                          esc(find('people', r.user_id).name) +
                                          ' · ' +
                                          esc(
                                              r.status === 'pending'
                                                  ? 'Chờ phản hồi'
                                                  : r.status === 'closed'
                                                    ? 'Đã đóng'
                                                    : labels[r.status],
                                          ) +
                                          '</small>',
                                  )
                                  .join('') +
                              '</article>'
                          );
                      })
                      .join('')
                : empty('Chưa có yêu cầu báo vắng.'),
        ) +
        section(
            'Ca cần bổ sung',
            forEvent('shifts')
                .filter((s) => s.ends_at > S.data.now && s.capacity > s.filled)
                .map(
                    (s) =>
                        '<div class="request-row"><span><b>' +
                        esc(shiftName(s.id)) +
                        '</b><small>' +
                        when(s.starts_at) +
                        '</small></span>' +
                        badge('Thiếu ' + (s.capacity - s.filled), 'amber') +
                        '</div>',
                )
                .join('') || empty('Các ca đã đủ người.'),
        ) +
        '</div>'
    );
}
export async function candidates(id) {
    const arr = await api('candidates', { id });
    modal(
        'Ứng viên thay thế',
        arr.length
            ? arr
                  .map(
                      (p) =>
                          '<div class="request-row"><span><b>' +
                          esc(p.name) +
                          '</b> ' +
                          badge(
                              p.standby ? 'Đã xác nhận dự bị' : 'Có lịch rảnh',
                              p.standby ? 'green' : 'blue',
                          ) +
                          '<small>Rảnh trọn ca · ' +
                          p.match +
                          ' kỹ năng khớp · ' +
                          p.reputation +
                          ' điểm</small></span>' +
                          button(
                              'Gửi lời mời',
                              'invite',
                              idAttr(id) + ' data-user="' + p.id + '"',
                              'secondary',
                          ) +
                          '</div>',
                  )
                  .join('')
            : empty('Không tìm được CTV thay thế đủ điều kiện và chưa được mời.'),
    );
}
export function attendance(embedded = false) {
    const shifts = forEvent('shifts');
    const f = S.filters;
    const as = forEvent('assignments')
        .filter((a) => a.status !== 'cancelled' && (!f.attShift || same(a.shift_id, f.attShift)))
        .filter((a) => {
            const p = find('people', a.user_id);
            return (p.name + ' ' + p.student_code).toLowerCase().includes((f.q || '').toLowerCase());
        });
    return (
        (embedded
            ? ''
            : head('Điểm danh trực tiếp', 'Ghi nhận giờ đến, giờ về và kết quả ca trực.', eventSelect())) +
        '<div class="tools">' +
        search('Tìm tên hoặc MSSV…') +
        '<select data-filter="attShift" aria-label="Chọn ca">' +
        opt('', 'Tất cả ca trực', f.attShift) +
        shifts.map((s) => opt(s.id, shiftName(s.id) + ' · ' + shortDay(s.starts_at), f.attShift)).join('') +
        '</select></div>' +
        section(
            'Danh sách điểm danh',
            table(
                ['Cộng tác viên', 'Ca trực', 'Điểm danh', 'Vào / Ra', 'Giờ', 'Thao tác'],
                as.map((a) => {
                    const p = find('people', a.user_id),
                        s = find('shifts', a.shift_id);
                    let actions = '';
                    if (['published', 'confirmed'].includes(a.status))
                        actions = a.check_in
                            ? button('Check-out', 'checkout', idAttr(a.id), 'secondary')
                            : button('Check-in', 'checkin', idAttr(a.id), 'secondary') +
                              button('Vắng', 'mark_absent', idAttr(a.id), 'linkbtn danger');
                    if (['absent', 'done'].includes(a.status))
                        actions = a.evaluation_id
                            ? badge('Đã đánh giá')
                            : button('Đánh giá', 'evaluate', idAttr(a.id), 'secondary');
                    const label =
                        a.status === 'draft'
                            ? 'Lịch nháp'
                            : a.status === 'done'
                              ? Number(a.late)
                                  ? 'Hoàn thành (trễ)'
                                  : 'Đã hoàn thành'
                              : a.status === 'absent'
                                ? 'Vắng mặt'
                                : a.check_in
                                  ? Number(a.late)
                                      ? 'Đi trễ'
                                      : 'Đúng giờ'
                                  : 'Chưa điểm danh';
                    const tone =
                        a.status === 'absent'
                            ? 'red'
                            : a.check_in && !Number(a.late)
                              ? 'green'
                              : 'amber';
                    return [
                        '<div class="who">' +
                            avatar(p, true) +
                            '<span>' +
                            esc(p.name) +
                            '<small>' +
                            esc(p.student_code) +
                            '</small></span></div>',
                        esc(shiftName(s.id)) + '<small>' + when(s.starts_at) + '</small>',
                        badge(label, tone),
                        time(a.check_in) + ' / ' + time(a.check_out),
                        hours(a),
                        actions,
                    ];
                }),
            ),
        )
    );
}
