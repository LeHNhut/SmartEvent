import {
    S,
    $,
    esc,
    icon,
    find,
    ev,
    vol,
    same,
    labels,
    initials,
    avatar,
    button,
    idAttr,
    empty,
    head,
    section,
    field,
    input,
    form,
    api,
    toast,
    modal,
    closeModal,
    route,
} from './ui.js';
import { dashboard } from './dashboard.js';
import {
    eventsPage,
    eventIntro,
    eventOverview,
    structure,
    reviews,
    directory,
    catalogForm,
    adminPage,
} from './catalog.js';
import {
    board,
    manual,
    showProposal,
    showEligible,
    personDetail,
    emergency,
    candidates,
    attendance,
} from './dispatch.js';
import { personal, profileForm, notificationList } from './personal.js';
import { reports } from './report.js';
const navigation = {
    dashboard: ['grid-1x2', 'Tổng quan'],
    events: ['calendar-event', 'Sự kiện'],
    directory: ['people', 'Cộng tác viên'],
    reviews: ['kanban', 'Xét duyệt hồ sơ'],
    board: ['diagram-3', 'Bảng điều phối'],
    attendance: ['person-check', 'Điểm danh'],
    emergency: ['lightning-charge', 'Tái điều phối'],
    reports: ['bar-chart', 'Báo cáo'],
    calendar: ['calendar-week', 'Lịch cá nhân'],
    profile: ['person-vcard', 'Hồ sơ năng lực'],
    requests: ['inbox', 'Yêu cầu và thông báo'],
    accounts: ['shield-lock', 'Tài khoản'],
    skills: ['tags', 'Danh mục kỹ năng'],
};
function groups() {
    if (vol())
        return [
            ['KHÔNG GIAN CÁ NHÂN', ['dashboard', 'events', 'calendar']],
            ['TÀI KHOẢN', ['profile', 'requests']],
        ];
    const result = [
        ['KHÔNG GIAN LÀM VIỆC', ['dashboard', 'events', 'directory', 'reviews']],
        ['VẬN HÀNH', ['board', 'attendance', 'emergency', 'reports']],
    ];
    if (S.data.user.role === 'admin') result.push(['QUẢN TRỊ', ['accounts', 'skills']]);
    return result;
}
function chrome() {
    const u = S.data.user;
    $('#nav').innerHTML = groups()
        .map(
            ([label, keys]) =>
                '<div class="navgroup"><h2>' +
                label +
                '</h2>' +
                keys
                    .map((k) => {
                        const active = S.page === k || (S.page === 'event' && k === 'events'),
                            count =
                                k === 'emergency'
                                    ? S.data.absences.filter((x) => x.status === 'pending').length
                                    : 0;
                        return (
                            '<button title="' +
                            navigation[k][1] +
                            '" class="navitem ' +
                            (active ? 'active' : '') +
                            '" data-act="nav" data-page="' +
                            k +
                            '">' +
                            icon(navigation[k][0]) +
                            '<span>' +
                            navigation[k][1] +
                            '</span>' +
                            (count ? '<b>' + count + '</b>' : '') +
                            '</button>'
                        );
                    })
                    .join('') +
                '</div>',
        )
        .join('');
    $('#account').innerHTML =
        avatar(u) +
        '<div><strong>' +
        esc(u.name) +
        '</strong><small>' +
        esc(labels[u.role]) +
        '</small></div>' +
        button('', 'logout', 'aria-label="Đăng xuất" title="Đăng xuất"', 'iconbtn', 'box-arrow-right');
    $('#breadcrumb').textContent =
        S.page === 'event' ? ev().name || 'Chi tiết sự kiện' : navigation[S.page]?.[1] || 'Tổng quan';
    $('#top-avatar').textContent = initials(u.name);
    $('#bell').classList.toggle(
        'unread',
        S.data.notifications.some((n) => !Number(n.seen)),
    );
}
async function render() {
    if (!S.data) return;
    S.charts.forEach((c) => c.destroy());
    S.charts = [];
    chrome();
    const main = $('#main');
    if (S.page === 'dashboard' && !vol()) dashboard();
    else if (['profile', 'requests', 'calendar', 'dashboard'].includes(S.page) && vol())
        main.innerHTML = personal();
    else if (S.page === 'events') eventsPage();
    else if (S.page === 'directory') await directory();
    else if (S.page === 'event') {
        if (!ev().id) {
            main.innerHTML = empty('Chưa có sự kiện.');
            return;
        }
        const tabs = {
            overview: eventOverview,
            structure: () => structure(true),
            reviews: () => reviews(true),
            board: () => board(true),
            attendance: () => attendance(true),
            reports: () => '<div id="report-content"></div>',
        };
        const tab = vol() && !['overview', 'structure'].includes(S.tab) ? 'overview' : S.tab;
        main.innerHTML = eventIntro() + (tabs[tab] || tabs.overview)();
        if (tab === 'reports') await reports(true);
    } else if (S.page === 'reports') {
        main.innerHTML = '<div id="report-content"></div>';
        await reports();
    } else if (S.page === 'board') main.innerHTML = board();
    else if (S.page === 'reviews') main.innerHTML = reviews();
    else if (S.page === 'attendance') main.innerHTML = attendance();
    else if (S.page === 'emergency') main.innerHTML = emergency();
    else if (['skills', 'accounts'].includes(S.page)) main.innerHTML = adminPage();
}
async function refresh() {
    S.data = await api('workspace');
    if (!find('events', S.eid).id) S.eid = S.data.events[0]?.id || 0;
    await render();
}
function parseRoute() {
    const [page, eid, tab] = location.hash.slice(1).split('/');
    const allowed = groups().flatMap((x) => x[1]);
    S.page = page === 'event' || allowed.includes(page) ? page : 'dashboard';
    S.eid = find('events', eid).id || S.data.events[0]?.id || 0;
    S.tab = tab || 'overview';
    S.filters = {};
    S.sid = 0;
    S.person = 0;
}
let busy = false,
    proceed = null;
async function save(action, data = {}, message = 'Đã lưu thay đổi.') {
    if (busy) return;
    busy = true;
    document.body.classList.add('saving');
    try {
        await api(action, data, true);
        if (action === 'logout') {
            location.href = './';
            return;
        }
        closeModal();
        await refresh();
        toast(message);
    } finally {
        busy = false;
        document.body.classList.remove('saving');
    }
}
function confirmAction(title, detail, action, data, message) {
    proceed = async () => {
        await save(action, data, message);
        if (action === 'absence_review' && data.status === 'approved') {
            await candidates(data.id);
        }
    };
    modal(
        title,
        '<p>' +
            esc(detail) +
            '</p><div class="form-foot">' +
            button('Quay lại', 'close') +
            button('Xác nhận', 'proceed', '', 'primary') +
            '</div>',
    );
}
const safe =
    (callback) =>
    async (...args) => {
        try {
            await callback(...args);
        } catch (e) {
            toast(e.message || 'Đã xảy ra lỗi.', true);
        }
    };
const actions = {
    close: closeModal,
    proceed: () => proceed?.(),
    nav: (b) => route(b.dataset.page),
    event: (b) => route('event', b.dataset.id),
    tab: (b) => route('event', S.eid, b.dataset.tab),
    'go-events': () => route('events'),
    'go-board': (b) => route('board', b.dataset.id),
    'go-review': (b) => route('reviews', b.dataset.id),
    'go-emergency': (b) => route('emergency', b.dataset.id),
    cards: () => {
        S.view = 'cards';
        return render();
    },
    list: () => {
        S.view = 'table';
        return render();
    },
    retry: refresh,
    register: (b) =>
        confirmAction(
            'Đăng ký sự kiện',
            'Gửi hồ sơ của bạn đến ban tổ chức?',
            'register',
            { event_id: b.dataset.id },
            'Đã gửi hồ sơ.',
        ),
    review: (b) => reviewChange(b.dataset.id, b.dataset.status),
    delete: (b) =>
        confirmAction(
            'Xóa mục đã chọn',
            'Hệ thống chỉ cho phép xóa khi không có dữ liệu liên quan.',
            b.dataset.type + '_delete',
            { id: b.dataset.id, event_id: b.dataset.type === 'event' ? b.dataset.id : S.eid },
            'Đã xóa.',
        ),
    person: (b) => modal('Hồ sơ cộng tác viên', personDetail(find('people', b.dataset.id))),
    'focus-shift': (b) => {
        S.sid = Number(b.dataset.id);
        S.person = 0;
        return render();
    },
    'focus-person': (b) => {
        S.person = Number(b.dataset.id);
        if (matchMedia('(max-width: 1200px)').matches)
            modal('Chi tiết cộng tác viên', personDetail(find('people', S.person)));
        else return render();
    },
    manual: (b) => manual(Number(b.dataset.id), Number(b.dataset.source || 0)),
    'direct-assign': (b) =>
        save(
            'assign',
            { event_id: S.eid, shift_id: b.dataset.shift, user_id: b.dataset.id },
            'Đã phân công CTV.',
        ),
    eligible: (b) => showEligible(b.dataset.id),
    proposal: showProposal,
    'apply-proposal': (b) =>
        save(
            'apply_proposal',
            {
                event_id: b.dataset.id,
                items: [...document.querySelectorAll('[data-pick]:checked')].map((c) => ({
                    shift_id: Number(c.dataset.pick),
                    user_id: Number(c.closest('.proposal-row').querySelector('select').value),
                })),
            },
            'Đã lưu phương án phân công.',
        ),
    publish: () =>
        confirmAction(
            'Công bố lịch trực',
            'Gửi thông báo đến CTV có phân công nháp trong sự kiện?',
            'publish',
            { event_id: S.eid },
            'Đã công bố lịch.',
        ),
    unassign: (b) =>
        confirmAction('Hủy phân công', 'Gỡ CTV khỏi ca và lưu lại lịch sử điều chỉnh?', 'unassign', {
            id: b.dataset.id,
            event_id: S.eid,
        }),
    'absence-review': (b) =>
        confirmAction(
            'Xử lý yêu cầu báo vắng',
            b.dataset.status === 'approved'
                ? 'Chấp thuận báo vắng và giải phóng vị trí trực?'
                : 'Từ chối yêu cầu báo vắng?',
            'absence_review',
            { id: b.dataset.id, status: b.dataset.status },
        ),
    candidates: (b) => candidates(b.dataset.id),
    invite: (b) =>
        confirmAction(
            'Gửi lời mời thay thế',
            'CTV sẽ nhận được yêu cầu xác nhận trước khi phân công.',
            'invite',
            { id: b.dataset.id, user_id: b.dataset.user },
            'Đã gửi lời mời.',
        ),
    reply: (b) =>
        confirmAction(
            'Phản hồi lời mời',
            b.dataset.status === 'accepted' ? 'Nhận ca thay thế này?' : 'Từ chối lời mời này?',
            'reply',
            { id: b.dataset.id, status: b.dataset.status },
        ),
    confirm: (b) => save('confirm', { id: b.dataset.id }, 'Đã xác nhận ca.'),
    'absence-form': (b) =>
        form(
            'Báo vắng',
            'absence',
            field('Lý do báo vắng', '<textarea name="reason" required maxlength="500"></textarea>'),
            { id: b.dataset.id },
            'Gửi yêu cầu',
        ),
    standby: (b) =>
        confirmAction(
            'Đăng ký dự bị',
            Number(b.dataset.on)
                ? 'Xác nhận sẵn sàng hỗ trợ sự kiện khi BTC cần?'
                : 'Rút tên khỏi danh sách dự bị?',
            'standby',
            { event_id: b.dataset.id, on: Number(b.dataset.on) },
        ),
    checkin: (b) => save('checkin', { id: b.dataset.id }, 'Đã ghi nhận giờ đến.'),
    checkout: (b) =>
        confirmAction('Check-out', 'Kết thúc ca và ghi nhận số giờ thực tế?', 'checkout', {
            id: b.dataset.id,
        }),
    mark_absent: (b) =>
        confirmAction('Ghi nhận vắng mặt', 'Xác nhận CTV đã bỏ ca này?', 'mark_absent', { id: b.dataset.id }),
    evaluate: (b) =>
        confirmAction(
            'Đánh giá kết quả ca',
            'Áp dụng quy tắc điểm uy tín cho kết quả điểm danh?',
            'evaluate',
            { id: b.dataset.id },
        ),
    'profile-form': profileForm,
    'available-form': () =>
        form(
            'Thêm lịch rảnh',
            'available_add',
            field('Từ', input('starts_at', '', 'datetime-local', 'required')) +
                field('Đến', input('ends_at', '', 'datetime-local', 'required')),
        ),
    'available-delete': (b) =>
        confirmAction('Xóa khoảng rảnh', 'Xóa khoảng thời gian đã chọn?', 'available_delete', {
            id: b.dataset.id,
        }),
    logout: () => confirmAction('Đăng xuất', 'Kết thúc phiên làm việc hiện tại?', 'logout', {}),
    seen: () => save('seen', {}, 'Đã đánh dấu đã đọc.'),
};
for (const type of ['event', 'department', 'position', 'shift', 'skill', 'account'])
    actions[type + '-form'] = (b) =>
        catalogForm(type, Number(b.dataset.id || 0), Number(b.dataset.parent || 0));
function reviewChange(id, status) {
    confirmAction('Cập nhật hồ sơ', 'Chuyển hồ sơ sang trạng thái “' + labels[status] + '”?', 'review', {
        id,
        status,
    });
}
document.addEventListener(
    'click',
    safe(async (e) => {
        const b = e.target.closest('[data-act]');
        if (!b || busy) return;
        if (b.dataset.act === 'nav') document.body.classList.remove('mobile-nav');
        await actions[b.dataset.act]?.(b);
    }),
);
$('#modal-close').onclick = closeModal;
$('#collapse').onclick = () =>
    document.body.classList.toggle(matchMedia('(max-width: 800px)').matches ? 'mobile-nav' : 'collapsed');
$('#bell').onclick = () =>
    modal(
        'Thông báo',
        notificationList() + button('Đánh dấu tất cả đã đọc', 'seen', '', 'secondary', 'check2-all'),
    );
document.addEventListener(
    'submit',
    safe(async (e) => {
        const f = e.target.closest('[data-form]');
        if (!f) return;
        e.preventDefault();
        const data = {};
        for (const [k, v] of new FormData(f)) {
            if (k.endsWith('[]')) (data[k.slice(0, -2)] ??= []).push(v);
            else data[k] = v;
        }
        await save(f.dataset.form, data);
    }),
);
document.addEventListener(
    'change',
    safe(async (e) => {
        const k = e.target.dataset.filter;
        if (!k) return;
        if (k === 'event') {
            route(S.page, e.target.value, S.tab);
            return;
        }
        if (k === 'shift') {
            S.sid = Number(e.target.value);
            S.person = 0;
        } else S.filters[k] = e.target.type === 'checkbox' ? (e.target.checked ? '1' : '') : e.target.value;
        if (k === 'reportEvent') delete S.filters.department;
        await render();
    }),
);
let searchTimer;
document.addEventListener('input', (e) => {
    if (!e.target.matches('[data-search]')) return;
    const value = e.target.value;
    S.filters.q = value;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(
        safe(async () => {
            await render();
            const n = $('[data-search]');
            if (n) {
                n.focus();
                n.setSelectionRange(value.length, value.length);
            }
        }),
        200,
    );
});
document.addEventListener('dragstart', (e) => {
    const el = e.target.closest('[data-drag-person],[data-drag-review]');
    if (!el) return;
    const payload = el.dataset.dragReview
        ? { review: el.dataset.dragReview }
        : { user_id: el.dataset.dragPerson, source_id: el.dataset.source || 0 };
    e.dataTransfer.setData('application/smartevent', JSON.stringify(payload));
    e.dataTransfer.effectAllowed = 'move';
});
const zone = '[data-drop-shift],[data-drop-pool],[data-drop-review]';
document.addEventListener('dragover', (e) => {
    const z = e.target.closest(zone);
    if (z && e.dataTransfer.types.includes('application/smartevent')) {
        e.preventDefault();
        z.classList.add('over');
    }
});
document.addEventListener('dragleave', (e) => {
    const z = e.target.closest(zone);
    if (z && !z.contains(e.relatedTarget)) z.classList.remove('over');
});
document.addEventListener('dragend', () =>
    document.querySelectorAll('.over').forEach((z) => z.classList.remove('over')),
);
document.addEventListener(
    'drop',
    safe(async (e) => {
        const z = e.target.closest(zone);
        if (!z) return;
        e.preventDefault();
        z.classList.remove('over');
        const raw = e.dataTransfer.getData('application/smartevent');
        if (!raw) return;
        const d = JSON.parse(raw);
        if (d.review && z.dataset.dropReview) {
            reviewChange(d.review, z.dataset.dropReview);
            return;
        }
        if (!d.user_id) return;
        if (z.hasAttribute('data-drop-pool') && Number(d.source_id))
            confirmAction('Hủy phân công', 'Gỡ CTV khỏi ca đã chọn?', 'unassign', {
                id: d.source_id,
                event_id: S.eid,
            });
        if (z.dataset.dropShift) {
            const payload = { ...d, event_id: S.eid, shift_id: z.dataset.dropShift };
            if (Number(d.source_id))
                confirmAction('Chuyển ca', 'Hủy phân công cũ và phân công vào ca mới?', 'assign', payload);
            else await save('assign', payload, 'Đã phân công vào ca.');
        }
    }),
);
window.addEventListener(
    'hashchange',
    safe(async () => {
        if (!S.data) return;
        parseRoute();
        closeModal();
        await render();
        window.scrollTo(0, 0);
    }),
);
async function start() {
    try {
        S.data = await api('workspace');
        parseRoute();
        await render();
    } catch (e) {
        $('#main').innerHTML =
            empty('Không tải được dữ liệu. ' + e.message) + button('Thử lại', 'retry', '', 'secondary');
    }
}
start();
