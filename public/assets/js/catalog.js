import {
    S,
    $,
    esc,
    icon,
    find,
    ev,
    vol,
    same,
    forEvent,
    peopleSkills,
    shiftName,
    day,
    time,
    when,
    percent,
    labels,
    badge,
    status,
    eventStatus,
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
    form,
    modal,
    checkList,
    eventCard,
} from './ui.js';
const actionPair = (type, id) =>
    button('Sửa', type + '-form', idAttr(id), 'linkbtn') +
    button('Xóa', 'delete', idAttr(id) + ' data-type="' + type + '"', 'linkbtn danger');
export function eventsPage() {
    const f = S.filters;
    const items = S.data.events.filter(
        (e) =>
            (!vol() || (e.status === 'open' && e.deadline >= S.data.now)) &&
            (!f.eventStatus || e.status === f.eventStatus) &&
            (e.name + ' ' + e.location).toLocaleLowerCase('vi').includes((f.q || '').toLocaleLowerCase('vi')),
    );
    $('#main').innerHTML =
        head(
            vol() ? 'Khám phá sự kiện' : 'Sự kiện',
            'Lịch tổ chức, nhu cầu nhân sự và tiến độ tuyển dụng.',
            vol() ? '' : button('Tạo sự kiện', 'event-form', '', 'primary', 'plus-lg'),
        ) +
        '<div class="tools">' +
        search('Tìm tên sự kiện, địa điểm…') +
        (vol()
            ? ''
            : '<select aria-label="Trạng thái" data-filter="eventStatus">' +
              opt('', 'Tất cả trạng thái', f.eventStatus) +
              ['open', 'closed', 'draft', 'finished'].map((k) => opt(k, labels[k], f.eventStatus)).join('') +
              '</select>') +
        '<span class="spacer"></span>' +
        button('Thẻ', 'cards', '', 'viewbtn ' + (S.view === 'cards' ? 'selected' : ''), 'grid') +
        button('Bảng', 'list', '', 'viewbtn ' + (S.view === 'table' ? 'selected' : ''), 'list-ul') +
        '</div>' +
        (items.length
            ? S.view === 'cards'
                ? '<div class="cardgrid">' + items.map((e) => eventCard(e, true)).join('') + '</div>'
                : section(
                      'Danh sách sự kiện',
                      table(
                          ['Sự kiện', 'Thời gian', 'Đăng ký', 'Lấp đầy', 'Trạng thái'],
                          items.map((e) => [
                              button(e.name, 'event', idAttr(e.id), 'linkbtn'),
                              day(e.starts_at),
                              e.registered,
                              e.filled + '/' + e.capacity,
                              eventStatus(e),
                          ]),
                      ),
                  )
            : empty('Chưa có sự kiện phù hợp.'));
}
export const search = (hint) =>
    '<label class="search">' +
    icon('search') +
    '<input data-search type="search" placeholder="' +
    esc(hint) +
    '" value="' +
    esc(S.filters.q || '') +
    '"></label>';
export function eventIntro() {
    const e = ev();
    if (!e.id) return empty('Chưa có sự kiện.');
    const tabs = vol()
        ? [
              ['overview', 'Tổng quan'],
              ['structure', 'Ban và ca trực'],
          ]
        : [
              ['overview', 'Tổng quan'],
              ['structure', 'Ban và ca trực'],
              ['reviews', 'Hồ sơ đăng ký'],
              ['board', 'Điều phối'],
              ['attendance', 'Điểm danh'],
              ['reports', 'Báo cáo'],
          ];
    return (
        head(
            e.name,
            e.location + ' · ' + day(e.starts_at) + ' – ' + day(e.ends_at),
            vol() ? '' : button('Sửa sự kiện', 'event-form', idAttr(e.id), 'secondary', 'pencil'),
        ) +
        '<div class="tabs">' +
        tabs
            .map(([key, n]) =>
                button(n, 'tab', 'data-tab="' + key + '"', 'tab ' + (S.tab === key ? 'active' : '')),
            )
            .join('') +
        '</div>'
    );
}
export function eventOverview() {
    const e = ev(),
        r = forEvent('registrations').find((x) => same(x.user_id, S.data.user.id));
    if (!e.id) return empty('Chưa có sự kiện.');
    const notes =
        '<div class="details"><p>' +
        esc(e.description) +
        '</p><dl><dt>Địa điểm</dt><dd>' +
        esc(e.location) +
        '</dd><dt>Thời gian</dt><dd>' +
        when(e.starts_at) +
        ' – ' +
        when(e.ends_at) +
        '</dd><dt>Hạn đăng ký</dt><dd>' +
        when(e.deadline) +
        '</dd><dt>Đã đăng ký</dt><dd>' +
        e.registered +
        ' CTV</dd><dt>Nhu cầu</dt><dd>' +
        e.capacity +
        ' vị trí</dd><dt>Tỷ lệ lấp đầy</dt><dd>' +
        percent(e.filled, e.capacity) +
        '%</dd></dl>' +
        progress(e.filled, e.capacity) +
        '</div>';
    let actions = eventStatus(e);
    if (vol())
        actions += r
            ? status(r.status)
            : e.status === 'open' && e.deadline >= S.data.now
              ? button('Đăng ký tham gia', 'register', idAttr(e.id), 'primary', 'person-plus')
              : '';
    if (!vol())
        actions += button('Xóa sự kiện', 'delete', idAttr(e.id) + ' data-type="event"', 'linkbtn danger');
    return (
        '<div class="columns"><div>' +
        section('Thông tin sự kiện', notes, '<div class="actions">' + actions + '</div>') +
        '</div><img class="overview-cover" alt="" src="assets/images/' +
        esc(e.cover) +
        '.svg"></div>' +
        structure(false)
    );
}
export function structure(edit = true) {
    const writable = edit && !vol();
    const ds = forEvent('departments');
    return (
        '<div class="section-title"><h2>Ban và vị trí trực</h2>' +
        (writable ? button('Thêm ban', 'department-form', '', 'secondary', 'plus-lg') : '') +
        '</div>' +
        (ds.length
            ? ds
                  .map((d) => {
                      const ps = S.data.positions.filter((p) => same(p.department_id, d.id));
                      const body =
                          ps
                              .map((p) => {
                                  const shifts = S.data.shifts.filter((s) => same(s.position_id, p.id));
                                  return (
                                      '<div class="position-head"><strong>' +
                                      esc(p.name) +
                                      '</strong><div>' +
                                      (writable
                                          ? actionPair('position', p.id) +
                                            button(
                                                'Thêm ca',
                                                'shift-form',
                                                'data-parent="' + p.id + '"',
                                                'linkbtn',
                                                'plus-lg',
                                            )
                                          : '') +
                                      '</div></div>' +
                                      table(
                                          [
                                              'Ca trực',
                                              'Thời gian',
                                              'Kỹ năng bắt buộc',
                                              'Đã phân',
                                              ...(writable ? ['Thao tác'] : []),
                                          ],
                                          shifts.map((s) => [
                                              esc(s.name),
                                              day(s.starts_at) +
                                                  ' · ' +
                                                  time(s.starts_at) +
                                                  ' – ' +
                                                  time(s.ends_at),
                                              tags(
                                                  S.data.shiftSkills
                                                      .filter(
                                                          (t) => same(t.shift_id, s.id) && Number(t.required),
                                                      )
                                                      .map((t) => find('skills', t.skill_id).name),
                                              ),
                                              s.filled + '/' + s.capacity,
                                              ...(writable ? [actionPair('shift', s.id)] : []),
                                          ]),
                                      )
                                  );
                              })
                              .join('') || empty('Ban chưa có vị trí trực.');
                      return section(
                          d.name,
                          body,
                          writable
                              ? '<div class="actions">' +
                                    actionPair('department', d.id) +
                                    button(
                                        'Thêm vị trí',
                                        'position-form',
                                        'data-parent="' + d.id + '"',
                                        'secondary',
                                        'plus',
                                    ) +
                                    '</div>'
                              : '',
                      );
                  })
                  .join('')
            : empty('Chưa thiết lập ban cho sự kiện.'))
    );
}
export function reviews(embedded = false) {
    const groups = ['pending', 'approved', 'rejected'];
    const cols = groups.map((st) => {
        const list = forEvent('registrations').filter((r) => r.status === st);
        return (
            '<section class="lane ' +
            st +
            '" data-drop-review="' +
            st +
            '"><div class="lane-head"><strong>' +
            labels[st] +
            '</strong><span class="count">' +
            list.length +
            '</span></div>' +
            list
                .map((r) => {
                    const p = find('people', r.user_id);
                    return (
                        '<article draggable="true" data-drag-review="' +
                        r.id +
                        '" class="personcard"><div class="who">' +
                        avatar(p) +
                        '<div><strong>' +
                        esc(p.name) +
                        '</strong><small>' +
                        esc(p.student_code) +
                        '</small></div></div><div class="skilltags">' +
                        tags(peopleSkills(p.id).slice(0, 3)) +
                        '</div><div class="card-actions">' +
                        groups
                            .filter((v) => v !== st)
                            .map((v) =>
                                button(
                                    v === 'approved' ? 'Duyệt' : v === 'rejected' ? 'Từ chối' : 'Chờ duyệt',
                                    'review',
                                    idAttr(r.id) + ' data-status="' + v + '"',
                                    'linkbtn',
                                ),
                            )
                            .join('') +
                        '</div></article>'
                    );
                })
                .join('') +
            (list.length ? '' : empty('Chưa có hồ sơ.')) +
            '</section>'
        );
    });
    return (
        (embedded
            ? ''
            : head(
                  'Xét duyệt đăng ký',
                  'Kéo hồ sơ giữa các cột hoặc dùng nút trên từng thẻ.',
                  eventSelect(),
              )) +
        '<div class="kanban">' +
        cols.join('') +
        '</div>'
    );
}
export async function directory() {
    const f = S.filters;
    $('#main').innerHTML =
        head('Hồ sơ cộng tác viên', 'Tra cứu kỹ năng, kinh nghiệm và mức độ chuyên cần.') +
        '<div class="tools">' +
        search('Tìm theo tên, email, MSSV…') +
        '<select data-filter="skill" aria-label="Kỹ năng">' +
        opt('', 'Mọi kỹ năng', f.skill) +
        opts(S.data.skills, f.skill) +
        '</select><select data-filter="status" aria-label="Trạng thái hồ sơ">' +
        opt('', 'Mọi trạng thái', f.status) +
        ['approved', 'pending', 'rejected'].map((s) => opt(s, labels[s], f.status)).join('') +
        '</select><select data-filter="reputation" aria-label="Điểm uy tín tối thiểu">' +
        opt('', 'Mọi điểm uy tín', f.reputation) +
        [50, 70, 80, 90].map((n) => opt(n, 'Từ ' + n + ' điểm', f.reputation)).join('') +
        '</select></div><div id="people-list" class="panel">' +
        empty('Đang tìm hồ sơ…') +
        '</div>';
    const node = $('#people-list');
    const v = ++S.version;
    const ids = await api('directory', f);
    if (v !== S.version) return;
    const arr = S.data.people.filter((p) => ids.includes(p.id));
    node.innerHTML = table(
        ['Cộng tác viên', 'Liên hệ', 'Kỹ năng', 'Uy tín', 'Ca hoàn thành', 'Chuyên cần'],
        arr.map((p) => [
            '<div class="who">' +
                avatar(p) +
                '<div>' +
                button(p.name, 'person', idAttr(p.id), 'linkbtn') +
                '<small>' +
                esc(p.student_code) +
                '</small></div></div>',
            esc(p.email) + '<small>' + esc(p.phone) + '</small>',
            tags(peopleSkills(p.id)),
            badge(p.reputation + '/100', 'green'),
            p.completed,
            p.attendance == null ? '—' : p.attendance + '%',
        ]),
    );
}
export function catalogForm(type, id = 0, parent = 0) {
    const hid = { id, event_id: S.eid };
    const local = (v) =>
        String(v || '')
            .replace(' ', 'T')
            .slice(0, 16);
    if (type === 'event') {
        const e = find('events', id);
        form(
            id ? 'Sửa sự kiện' : 'Tạo sự kiện',
            'event_save',
            field('Tên sự kiện', input('name', e.name, 'text', 'required maxlength="150"')) +
                field('Địa điểm', input('location', e.location, 'text', 'required')) +
                field(
                    'Mô tả',
                    '<textarea name="description" required>' + esc(e.description) + '</textarea>',
                ) +
                '<div class="formgrid">' +
                field('Bắt đầu', input('starts_at', local(e.starts_at), 'datetime-local', 'required')) +
                field('Kết thúc', input('ends_at', local(e.ends_at), 'datetime-local', 'required')) +
                field('Hạn đăng ký', input('deadline', local(e.deadline), 'datetime-local', 'required')) +
                field(
                    'Cho phép trễ (phút)',
                    input('late_minutes', e.late_minutes ?? 10, 'number', 'min="0" max="120" required'),
                ) +
                field(
                    'Trạng thái',
                    select(
                        'status',
                        ['draft', 'open', 'closed', 'finished']
                            .map((k) => opt(k, labels[k], e.status))
                            .join(''),
                    ),
                ) +
                field(
                    'Ảnh bìa',
                    select(
                        'cover',
                        [
                            ['tech', 'Công nghệ'],
                            ['career', 'Nghề nghiệp'],
                            ['summer', 'Tình nguyện'],
                            ['sports', 'Thể thao'],
                            ['music', 'Âm nhạc'],
                        ]
                            .map(([k, v]) => opt(k, v, e.cover))
                            .join(''),
                    ),
                ) +
                '</div>',
            hid,
        );
        return;
    }
    if (type === 'shift') {
        const s = find('shifts', id),
            e = ev();
        const ids = (required) =>
            S.data.shiftSkills
                .filter((t) => same(t.shift_id, id) && Number(t.required) === required)
                .map((t) => t.skill_id);
        form(
            id ? 'Sửa ca trực' : 'Thêm ca trực',
            'shift_save',
            field('Tên ca', input('name', s.name, 'text', 'required')) +
                field(
                    'Bắt đầu',
                    input('starts_at', local(s.starts_at || e.starts_at), 'datetime-local', 'required'),
                ) +
                field(
                    'Kết thúc',
                    input('ends_at', local(s.ends_at || e.ends_at), 'datetime-local', 'required'),
                ) +
                field('Số người cần', input('capacity', s.capacity || 1, 'number', 'min="1" required')) +
                '<h3>Kỹ năng bắt buộc</h3>' +
                checkList('skills', S.data.skills, ids(1)) +
                '<h3>Kỹ năng ưu tiên</h3>' +
                checkList('optional', S.data.skills, ids(0)),
            { ...hid, position_id: parent || s.position_id },
        );
        return;
    }
    if (type === 'account') {
        const a = find('accounts', id);
        form(
            id ? 'Chỉnh sửa tài khoản' : 'Tạo tài khoản',
            'account_save',
            field('Họ tên', input('name', a.name, 'text', 'required')) +
                field('Email', input('email', a.email, 'email', 'required')) +
                field(
                    id ? 'Mật khẩu mới (tùy chọn)' : 'Mật khẩu',
                    input('password', '', 'password', 'minlength="10" ' + (id ? '' : 'required')),
                ) +
                field(
                    'Vai trò',
                    select(
                        'role',
                        ['volunteer', 'organizer', 'admin'].map((k) => opt(k, labels[k], a.role)).join(''),
                    ),
                ) +
                field(
                    'Trạng thái',
                    select('active', opt(1, 'Hoạt động', a.active ?? 1) + opt(0, 'Tạm khóa', a.active)),
                ),
            { id },
        );
        return;
    }
    const [key, label] = {
        department: ['departments', 'ban'],
        position: ['positions', 'vị trí'],
        skill: ['skills', 'kỹ năng'],
    }[type];
    form(
        (id ? 'Sửa ' : 'Thêm ') + label,
        type + '_save',
        field('Tên ' + label, input('name', find(key, id).name, 'text', 'required maxlength="80"')),
        { ...hid, department_id: parent },
    );
}
export function adminPage() {
    if (S.page === 'skills')
        return (
            head(
                'Danh mục kỹ năng',
                'Quản lý kỹ năng dùng trong hồ sơ và yêu cầu ca trực.',
                button('Thêm kỹ năng', 'skill-form', '', 'primary', 'plus-lg'),
            ) +
            section(
                'Kỹ năng',
                table(
                    ['Tên kỹ năng', 'CTV sở hữu', 'Thao tác'],
                    S.data.skills.map((s) => [
                        esc(s.name),
                        S.data.userSkills.filter((t) => same(s.id, t.skill_id)).length,
                        actionPair('skill', s.id),
                    ]),
                ),
            )
        );
    return (
        head(
            'Quản lý tài khoản',
            'Thiết lập vai trò và quyền truy cập.',
            button('Tạo tài khoản', 'account-form', '', 'primary', 'plus-lg'),
        ) +
        section(
            'Tài khoản hệ thống',
            table(
                ['Họ tên', 'Email', 'Vai trò', 'Trạng thái', ''],
                S.data.accounts.map((a) => [
                    esc(a.name),
                    esc(a.email),
                    labels[a.role],
                    badge(Number(a.active) ? 'Hoạt động' : 'Tạm khóa', Number(a.active) ? 'green' : 'red'),
                    button('Chỉnh sửa', 'account-form', idAttr(a.id), 'linkbtn'),
                ]),
            ),
        )
    );
}
