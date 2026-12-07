const { chromium } = require('playwright');
const assert = require('node:assert/strict');
// Kiểm tra trao đổi giữa hai tài khoản thực trong hai phiên trình duyệt độc lập.
async function checkOperations(browser, base) {
    const organizer = await browser.newContext();
    const volunteer = await browser.newContext();
    try {
        const p = await organizer.newPage();
        await p.goto(base);
        await p.locator('[data-demo="btc"]').click();
        await p.locator('nav [data-page="emergency"]').click();
        await p.locator('[data-act="absence-review"][data-status="approved"]').first().click();
        await p.locator('[data-act="proceed"]').click();
        const invite = p.locator('[data-act="invite"]').first();
        await invite.waitFor();
        const userId = await invite.getAttribute('data-user');
        const state = await (await p.request.get(base + 'api.php?action=workspace')).json();
        const person = state.data.people.find((u) => Number(u.id) === Number(userId));
        await invite.click();
        await p.locator('[data-act="proceed"]').click();
        await p.locator('#modal').waitFor({ state: 'hidden' });
        const v = await volunteer.newPage();
        await v.goto(base);
        await v.locator('[name="email"]').fill(person.email);
        await v.locator('[name="password"]').fill('SmartEvent@123');
        await v.locator('#login-form button').click();
        await v.locator('nav [data-page="requests"]').click();
        await v.locator('[data-act="reply"][data-status="accepted"]').first().click();
        await v.locator('[data-act="proceed"]').click();
        await v.locator('#main .tag:has-text("Đã nhận")').waitFor();
        await p.locator('nav [data-page="attendance"]').click();
        await p.locator('[data-filter="attShift"]').selectOption('1');
        const arrival = p.locator('[data-act="checkin"]').first();
        const id = await arrival.getAttribute('data-id');
        await arrival.click();
        await p.locator('[data-act="checkout"][data-id="' + id + '"]').click();
        await p.locator('[data-act="proceed"]').click();
        await p.locator('[data-act="evaluate"][data-id="' + id + '"]').click();
        await p.locator('[data-act="proceed"]').click();
        await p.locator('#main .tag:has-text("Đã đánh giá")').first().waitFor();
        console.log(
            'PASS báo vắng, đề xuất thay thế tự động, gửi và nhận lời mời, điểm danh và đánh giá qua giao diện',
        );
    } finally {
        await organizer.close();
        await volunteer.close();
    }
}
(async () => {
    const browser = await chromium.launch({
        executablePath: process.env.CHROME_PATH || undefined,
        headless: true,
        args: ['--disable-gpu', '--disable-dev-shm-usage'],
    });
    const base = process.env.SMARTEVENT_TEST_URL;
    assert(
        base && ['localhost', '127.0.0.1'].includes(new URL(base).hostname),
        'Cần SMARTEVENT_TEST_URL trỏ tới máy chủ kiểm thử cục bộ.',
    );
    const errors = [];
    try {
        for (const role of process.argv.includes('--operations-only') ? [] : ['btc', 'ctv', 'admin']) {
            const context = await browser.newContext({
                    viewport: { width: 1440, height: 1000 },
                    locale: 'vi-VN',
                }),
                p = await context.newPage();
            p.setDefaultTimeout(20000);
            p.on('pageerror', (e) => errors.push(e.message));
            await p.goto(base);
            await p.locator('[data-demo="' + role + '"]').click();
            await p.waitForSelector('#main h1');
            const navigate = async (page) => {
                await p.locator('nav [data-page="' + page + '"]').click();
                await p.waitForTimeout(130);
            };
            if (role === 'btc') {
                for (const page of [
                    'events',
                    'directory',
                    'reviews',
                    'board',
                    'attendance',
                    'emergency',
                    'reports',
                ]) {
                    await navigate(page);
                    assert(await p.locator('#main h1').isVisible(), page);
                    if (page === 'reports') await p.waitForSelector('.report-output table');
                }
                await navigate('directory');
                await p.locator('[data-search]').fill('SE24001');
                await p.waitForTimeout(500);
                assert.equal(await p.locator('#people-list tbody tr').count(), 1);
                await navigate('events');
                await p.locator('[data-act="event"]').first().click();
                for (const tab of ['structure', 'reviews', 'board', 'attendance', 'reports', 'overview']) {
                    await p.locator('[data-tab="' + tab + '"]').click();
                    await p.waitForTimeout(100);
                }
                await navigate('reviews');
                const card = p.locator('[data-drop-review="pending"] [draggable]').first();
                const rid = await card.getAttribute('data-drag-review');
                await card.dragTo(p.locator('[data-drop-review="approved"] .lane-head'));
                await p.locator('[data-act="proceed"]').click();
                await p.waitForSelector('[data-drop-review="approved"] [data-drag-review="' + rid + '"]');
                await navigate('board');
                await p.locator('[data-act="proposal"]').click();
                await p.waitForSelector('[data-pick]');
                const sid = await p.locator('[data-pick]').first().getAttribute('data-pick');
                const uid = await p.locator('.proposal-row select').first().inputValue();
                await p.locator('#modal-close').click();
                await p.locator('[data-filter="shift"]').selectOption(sid);
                await p.locator('[data-drop-shift="' + sid + '"] .shift-line').scrollIntoViewIfNeeded();
                await p.locator('.pool [data-drag-person="' + uid + '"]').scrollIntoViewIfNeeded();
                await p
                    .locator('.pool [data-drag-person="' + uid + '"] .who')
                    .dragTo(p.locator('[data-drop-shift="' + sid + '"] .shift-line'));
                await p.waitForSelector('[data-drop-shift="' + sid + '"] [data-drag-person="' + uid + '"]');
                await p.locator('[data-act="publish"]').click();
                await p.locator('[data-act="proceed"]').click();
                await p.waitForTimeout(150);
                const report = await p.request.get(base + 'api.php?action=csv&event_id=5');
                assert.equal(report.status(), 200);
                assert((await report.text()).includes('Giờ thực tế'));
                const csrf = await p.request.post(base + 'api.php?action=department_save', {
                    data: { event_id: 1, name: 'X' },
                });
                assert.equal(csrf.status(), 403);
                console.log(
                    'PASS BTC desktop, event tabs, directory AJAX, Kanban DnD, proposal preview, staffing DnD, publish, CSV, CSRF',
                );
            } else if (role === 'ctv') {
                for (const page of ['events', 'calendar', 'profile', 'requests', 'dashboard'])
                    await navigate(page);
                await navigate('events');
                await p.locator('.event-title').filter({ hasText: 'Hội thao sinh viên' }).click();
                await p.locator('[data-act="register"]').click();
                await p.locator('[data-act="proceed"]').click();
                await p.waitForSelector('#main .tag:has-text("Chờ duyệt")');
                await navigate('calendar');
                await p.locator('[data-act="confirm"]').first().click();
                await p.waitForSelector('#toast.show');
                console.log('PASS CTV gửi hồ sơ mới và xác nhận lịch đã công bố');
                const deny = await p.request.get(base + 'api.php?action=report');
                assert.equal(deny.status(), 403);
                await p.setViewportSize({ width: 390, height: 844 });
                await p.locator('#collapse').click();
                await navigate('profile');
                await p.locator('[data-act="profile-form"]').click();
                await p.waitForSelector('form[data-form="profile_save"]');
                await p.locator('#modal-close').click();
                assert(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
                console.log(
                    'PASS CTV dashboard, calendar, profile, requests, backend access, mobile navigation',
                );
            } else {
                await navigate('accounts');
                await p.locator('[data-act="account-form"]').first().click();
                await p.waitForSelector('[data-form="account_save"]');
                await p.locator('#modal-close').click();
                await navigate('skills');
                assert.equal(await p.locator('tbody tr').count(), 8);
                await p.locator('[data-act="skill-form"]').first().click();
                await p.locator('#modal [name="name"]').fill('Kỹ năng kiểm thử');
                await p.locator('#modal form button.primary').click();
                const added = p.locator('tbody tr').filter({ hasText: 'Kỹ năng kiểm thử' });
                await added.waitFor();
                await added.locator('[data-act="delete"]').click();
                await p.locator('[data-act="proceed"]').click();
                await added.waitFor({ state: 'detached' });
                console.log('PASS Admin accounts and skill create/delete');
            }
            await context.close();
        }
        await checkOperations(browser, base);
        assert.deepEqual(errors, []);
        console.log('PASS no uncaught browser exceptions');
    } finally {
        await browser.close();
    }
})().catch((e) => {
    console.error(e);
    process.exitCode = 1;
});
