export const S = {
    data: null,
    page: 'dashboard',
    eid: 0,
    tab: 'overview',
    sid: 0,
    person: 0,
    filters: {},
    view: 'cards',
    charts: [],
    version: 0,
};
export const $ = (selector) => document.querySelector(selector);
export const esc = (v) =>
    String(v ?? '').replace(
        /[&<>"']/g,
        (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );
export const icon = (n) => '<i aria-hidden="true" class="bi bi-' + esc(n) + '"></i>';
export const find = (key, id) => S.data[key].find((x) => Number(x.id) === Number(id)) || {};
export const ev = () => find('events', S.eid);
export const vol = () => S.data.user.role === 'volunteer';
export const same = (a, b) => Number(a) === Number(b);
export const forEvent = (key) => S.data[key].filter((x) => same(x.event_id, S.eid));
export const peopleSkills = (id) =>
    S.data.userSkills.filter((t) => same(t.user_id, id)).map((t) => find('skills', t.skill_id).name);
export const shiftName = (id) => {
    const s = find('shifts', id);
    return (s.department || '') + ' · ' + (s.name || '');
};
const formatter = (v, opts) =>
    v
        ? new Intl.DateTimeFormat('vi-VN', { ...opts, timeZone: 'Asia/Ho_Chi_Minh' }).format(
              new Date(v.replace(' ', 'T') + '+07:00'),
          )
        : '—';
export const day = (v) => formatter(v, { day: '2-digit', month: '2-digit', year: 'numeric' });
export const shortDay = (v) => formatter(v, { day: '2-digit', month: '2-digit' });
export const time = (v) => formatter(v, { hour: '2-digit', minute: '2-digit' });
export const when = (v) => day(v) + ' · ' + time(v);
export const percent = (a, b) => (b ? Math.round((100 * a) / b) : 0);
export const total = (arr, key) => arr.reduce((n, x) => n + Number(x[key] || 0), 0);
export const labels = {
    draft: 'Bản nháp',
    open: 'Đang tuyển',
    closed: 'Đã chốt',
    finished: 'Hoàn thành',
    pending: 'Chờ duyệt',
    approved: 'Đã duyệt',
    rejected: 'Từ chối',
    published: 'Chờ xác nhận',
    confirmed: 'Đã xác nhận',
    cancelled: 'Đã hủy',
    done: 'Hoàn thành',
    absent: 'Vắng mặt',
    accepted: 'Đã nhận',
    declined: 'Đã từ chối',
    admin: 'Quản trị viên',
    organizer: 'Ban tổ chức',
    volunteer: 'Cộng tác viên',
};
export const badge = (name, type = '') => '<span class="tag ' + esc(type) + '">' + esc(name) + '</span>';
export const status = (key) =>
    badge(
        labels[key] || key,
        {
            open: 'green',
            approved: 'green',
            confirmed: 'green',
            done: 'green',
            pending: 'amber',
            published: 'blue',
            rejected: 'red',
            absent: 'red',
            accepted: 'green',
            declined: 'red',
        }[key] || '',
    );
export const eventStatus = (e) =>
    e.starts_at <= S.data.now && e.ends_at >= S.data.now && e.status !== 'finished'
        ? badge('Đang diễn ra', 'green')
        : status(e.status);
export const initials = (name) =>
    (name || '?')
        .trim()
        .split(/\s+/)
        .slice(-2)
        .map((x) => x[0])
        .join('');
export const avatar = (p, small = false) =>
    '<span class="avatar tone' +
    (Number(p.id || 0) % 5) +
    (small ? ' tiny' : '') +
    '">' +
    esc(initials(p.name)) +
    '</span>';
export const button = (name, act, attrs = '', type = 'secondary', ico = '') =>
    '<button type="button" class="' +
    type +
    '" data-act="' +
    act +
    '" ' +
    attrs +
    '>' +
    (ico ? icon(ico) : '') +
    esc(name) +
    '</button>';
export const idAttr = (id) => 'data-id="' + Number(id) + '"';
export const empty = (text) => '<div class="empty">' + icon('inbox') + '<span>' + esc(text) + '</span></div>';
export const progress = (a, b) =>
    '<div class="progressline"><span style="width:' + Math.min(100, percent(a, b)) + '%"></span></div>';
export const section = (title, body, aside = '') =>
    '<section class="panel"><div class="panel-head"><h2>' +
    esc(title) +
    '</h2>' +
    aside +
    '</div>' +
    body +
    '</section>';
export const head = (title, subtitle, actions = '') =>
    '<div class="page-head"><div><h1>' +
    esc(title) +
    '</h1><p>' +
    esc(subtitle) +
    '</p></div><div class="actions">' +
    actions +
    '</div></div>';
export const opt = (v, label, sel) =>
    '<option value="' +
    esc(v) +
    '" ' +
    (String(v) === String(sel) ? 'selected' : '') +
    '>' +
    esc(label) +
    '</option>';
export const opts = (arr, sel) => arr.map((x) => opt(x.id, x.name, sel)).join('');
export const select = (name, options) => '<select name="' + name + '">' + options + '</select>';
export const input = (name, value = '', type = 'text', extra = '') =>
    '<input name="' + name + '" type="' + type + '" value="' + esc(value) + '" ' + extra + '>';
export const field = (label, html) => '<label>' + esc(label) + html + '</label>';
export const tags = (arr) => arr.map((x) => badge(x)).join(' ');
export const eventSelect = () =>
    '<label class="event-select">' +
    icon('calendar-event') +
    '<select aria-label="Chọn sự kiện" data-filter="event">' +
    opts(S.data.events, S.eid) +
    '</select></label>';
export function metrics(cards) {
    return (
        '<div class="metrics">' +
        cards
            .map(
                ([title, val, desc, ico, color]) =>
                    '<article class="metric"><div class="metric-top"><span>' +
                    esc(title) +
                    '</span><span class="metric-icon ' +
                    color +
                    '">' +
                    icon(ico) +
                    '</span></div><b>' +
                    esc(val) +
                    '</b><small>' +
                    esc(desc) +
                    '</small></article>',
            )
            .join('') +
        '</div>'
    );
}
export function table(headers, rows) {
    return rows.length
        ? '<div class="table-scroll"><table><thead><tr>' +
              headers.map((h) => '<th>' + esc(h) + '</th>').join('') +
              '</tr></thead><tbody>' +
              rows
                  .map((cells) => '<tr>' + cells.map((c) => '<td>' + c + '</td>').join('') + '</tr>')
                  .join('') +
              '</tbody></table></div>'
        : empty('Chưa có dữ liệu phù hợp.');
}
export async function api(action, params = {}, post = false) {
    const url = 'api.php?' + new URLSearchParams({ action, ...(post ? {} : params) });
    const options = post
        ? {
              method: 'POST',
              headers: {
                  'Content-Type': 'application/json',
                  'X-CSRF-Token': $('meta[name=csrf-token]').content,
              },
              body: JSON.stringify(params),
          }
        : {};
    const res = await fetch(url, options);
    if (res.status === 401) {
        location.reload();
        throw Error('Phiên đã hết hạn.');
    }
    let json;
    try {
        json = await res.json();
    } catch {
        throw Error('Máy chủ phản hồi không hợp lệ.');
    }
    if (!res.ok || !json.ok) throw Error(json.error || 'Không thể kết nối máy chủ.');
    return json.data;
}
export function modal(title, body) {
    $('#modal-title').textContent = title;
    $('#modal-body').innerHTML = body;
    if (!$('#modal').open) $('#modal').showModal();
}
export function closeModal() {
    $('#modal').close();
}
export function toast(msg, bad = false) {
    const t = $('#toast');
    t.textContent = msg;
    const previous = $('#modal .dialog-error');
    if (previous) previous.remove();
    if (bad && $('#modal').open) {
        const notice = document.createElement('p');
        notice.className = 'dialog-error';
        notice.setAttribute('role', 'alert');
        notice.textContent = msg;
        $('#modal-body').prepend(notice);
    }
    t.className = bad ? 'show bad' : 'show';
    clearTimeout(t.timer);
    t.timer = setTimeout(() => (t.className = ''), 4200);
}
export function form(title, action, fields, values = {}, submit = 'Lưu thay đổi') {
    const hidden = Object.entries(values)
        .map(([k, v]) => input(k, v, 'hidden'))
        .join('');
    modal(
        title,
        '<form data-form="' +
            action +
            '">' +
            hidden +
            fields +
            '<div class="form-foot">' +
            button('Hủy', 'close') +
            '<button class="primary">' +
            esc(submit) +
            '</button></div></form>',
    );
}
export const checkList = (name, arr, ids = []) =>
    '<div class="checks">' +
    arr
        .map(
            (x) =>
                '<label><input type="checkbox" name="' +
                name +
                '[]" value="' +
                Number(x.id) +
                '" ' +
                (ids.map(Number).includes(Number(x.id)) ? 'checked' : '') +
                '>' +
                esc(x.name) +
                '</label>',
        )
        .join('') +
    '</div>';
export function route(page, eid = S.eid, tab = 'overview') {
    const hash = [page, eid || '', tab].join('/');
    if (location.hash.slice(1) === hash) window.dispatchEvent(new Event('hashchange'));
    else location.hash = hash;
}
export function eventCard(e, full = false) {
    return (
        '<article class="event-card"><button class="cover ' +
        esc(e.cover) +
        '" data-act="event" ' +
        idAttr(e.id) +
        ' aria-label="Mở ' +
        esc(e.name) +
        '"><img src="assets/images/' +
        esc(e.cover) +
        '.svg" alt="">' +
        eventStatus(e) +
        '</button><div class="event-info"><button class="event-title" data-act="event" ' +
        idAttr(e.id) +
        '>' +
        esc(e.name) +
        '</button><div class="meta">' +
        icon('calendar3') +
        day(e.starts_at) +
        (full ? ' – ' + day(e.ends_at) : '') +
        '<span>·</span>' +
        icon('geo-alt') +
        esc(e.location) +
        '</div>' +
        (full
            ? '<p class="card-description">' +
              esc(e.description) +
              '</p><div class="meta">' +
              icon('hourglass-split') +
              'Hạn ' +
              when(e.deadline) +
              '<span>·</span>' +
              e.registered +
              ' đăng ký</div>'
            : '') +
        '<div class="fill-label"><span>Nhân sự đã phân</span><strong>' +
        e.filled +
        '/' +
        e.capacity +
        '</strong></div>' +
        progress(e.filled, e.capacity) +
        '</div></article>'
    );
}
export function chart(canvas, config) {
    if (canvas && window.Chart) {
        S.charts.push(new Chart(canvas, config));
    }
}
export const hours = (a) =>
    a.status === 'done' && a.check_in && a.check_out
        ? Math.round(
              (Date.parse(a.check_out.replace(' ', 'T') + '+07:00') -
                  Date.parse(a.check_in.replace(' ', 'T') + '+07:00')) /
                  36000,
          ) / 100
        : 0;
