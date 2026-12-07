<?php
declare(strict_types=1);
date_default_timezone_set('Asia/Ho_Chi_Minh');
function db(): PDO
{
    static $pdo;
    if (!$pdo) {
        $socket = getenv('DB_SOCKET');
        $server = $socket
            ? "unix_socket=$socket"
            : 'host=' . (getenv('DB_HOST') ?: '127.0.0.1') . ';port=' . (getenv('DB_PORT') ?: '3306');
        $pdo = new PDO(
            'mysql:' . $server . ';dbname=' . (getenv('DB_NAME') ?: 'smartevent') . ';charset=utf8mb4',
            getenv('DB_USER') ?: 'smartevent',
            getenv('DB_PASSWORD') ?: '',
            [
                PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                PDO::ATTR_EMULATE_PREPARES => false,
            ],
        );
        $pdo->exec("SET time_zone = '+07:00'");
    }
    return $pdo;
}
function query(string $sql, array $params = []): PDOStatement
{
    $q = db()->prepare($sql);
    $q->execute($params);
    return $q;
}
function rows(string $sql, array $params = []): array
{
    return query($sql, $params)->fetchAll();
}
function row(string $sql, array $params = []): array
{
    return query($sql, $params)->fetch() ?: [];
}
function scalar(string $sql, array $params = [])
{
    return query($sql, $params)->fetchColumn();
}
function fail(string $message, int $code = 422): void
{
    throw new DomainException($message, $code);
}
function atomic(callable $work)
{
    $pdo = db();
    $pdo->exec('SET TRANSACTION ISOLATION LEVEL READ COMMITTED');
    $pdo->beginTransaction();
    try {
        query('SELECT id FROM write_lock WHERE id=1 FOR UPDATE')->fetch();
        $value = $work();
        $pdo->commit();
        return $value;
    } catch (Throwable $e) {
        $pdo->rollBack();
        throw $e;
    }
}
function notifyUser(int $uid, string $message): void
{
    query('INSERT INTO notifications(user_id,message) VALUES(?,?)', [$uid, $message]);
}
function cleanText(array $data, string $key, int $max = 150): string
{
    $v = trim((string) ($data[$key] ?? ''));
    if ($v === '' || mb_strlen($v) > $max) {
        fail('Nội dung trống hoặc quá dài.');
    }
    return $v;
}
function dateValue(array $data, string $key): string
{
    $v = str_replace('T', ' ', (string) ($data[$key] ?? ''));
    if (strlen($v) === 16) {
        $v .= ':00';
    }
    $date = DateTimeImmutable::createFromFormat('!Y-m-d H:i:s', $v);
    if (!$date || $date->format('Y-m-d H:i:s') !== $v) {
        fail('Ngày hoặc giờ không hợp lệ.');
    }
    return $v;
}
function numberValue(array $data, string $key, int $min = 1, int $max = 10000): int
{
    $v = filter_var($data[$key] ?? null, FILTER_VALIDATE_INT);
    if ($v === false || $v < $min || $v > $max) {
        fail('Giá trị số không hợp lệ.');
    }
    return $v;
}
function choice($v, array $allowed): string
{
    if (!in_array($v, $allowed, true)) {
        fail('Lựa chọn không hợp lệ.');
    }
    return $v;
}
