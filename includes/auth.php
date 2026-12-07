<?php
require_once __DIR__ . '/../config/database.php';
function startSession(): void
{
    ini_set('session.use_strict_mode', '1');
    session_set_cookie_params([
        'httponly' => true,
        'secure' => !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off',
        'samesite' => 'Lax',
        'path' => '/',
    ]);
    session_start();
    $_SESSION['csrf'] ??= bin2hex(random_bytes(32));
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    header('X-Frame-Options: DENY');
}
function currentUser(): array
{
    $u = row('SELECT id,name,email,role,student_code,phone,reputation FROM users WHERE id=? AND active=1', [
        $_SESSION['uid'] ?? 0,
    ]);
    if (!$u) {
        fail('Vui lòng đăng nhập.', 401);
    }
    return $u;
}
function role(array $u, string ...$roles): void
{
    if (!in_array($u['role'], $roles, true)) {
        fail('Bạn không có quyền thực hiện thao tác này.', 403);
    }
}
function csrf(): void
{
    if (!hash_equals($_SESSION['csrf'], (string) ($_SERVER['HTTP_X_CSRF_TOKEN'] ?? ($_POST['csrf'] ?? '')))) {
        fail('Phiên làm việc không hợp lệ. Vui lòng tải lại trang.', 403);
    }
}
function ownEvent(array $u, int $event): array
{
    role($u, 'organizer', 'admin');
    $e = row('SELECT * FROM events WHERE id=?', [$event]);
    if (!$e || ($u['role'] === 'organizer' && $u['id'] != $e['owner_id'])) {
        fail('Không có quyền truy cập sự kiện.', 403);
    }
    return $e;
}
function h($s): string
{
    return htmlspecialchars((string) $s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}
