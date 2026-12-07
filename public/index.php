<?php
require_once __DIR__.'/../includes/auth.php';
startSession();
$error='';
if($_SERVER['REQUEST_METHOD']==='POST'){
    try {
        csrf();
        $user=row('SELECT * FROM users WHERE email=? AND active=1',[trim($_POST['email']??'')]);
        if(!$user || !password_verify($_POST['password']??'', $user['password_hash'])) fail('Email hoặc mật khẩu chưa đúng.');
        session_regenerate_id(true); $_SESSION['uid']=$user['id']; $_SESSION['csrf']=bin2hex(random_bytes(32));
        header('Location: ./'); exit;
    } catch(DomainException $e){ $error=$e->getMessage(); }
    catch(Throwable $e){ error_log($e->getMessage()); $error='Chưa kết nối được cơ sở dữ liệu. Vui lòng thử lại.'; }
}
$user=null;
if(isset($_SESSION['uid'])){
    try {$user=currentUser();} catch(DomainException $e){unset($_SESSION['uid']);}
    catch(Throwable $e){$error='Chưa kết nối được cơ sở dữ liệu.';}
}
?>
<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="csrf-token" content="<?= h($_SESSION['csrf']) ?>"><meta name="theme-color" content="#14263e">
<link rel="icon" href="assets/images/brand.svg" type="image/svg+xml"><title>SmartEvent · Điều phối nhân sự sự kiện</title>
<link rel="stylesheet" href="assets/vendor/bootstrap.min.css"><link rel="stylesheet" href="assets/vendor/bootstrap-icons.min.css">
<link rel="stylesheet" href="assets/vendor/inter.css"><link rel="stylesheet" href="assets/css/app.css"></head><body>
<?php if(!$user): ?><main class="login">
<section class="login-art"><div class="brand"><span class="brand-mark"><i class="bi bi-layers-half"></i></span>SmartEvent</div>
<div class="login-feature"><div class="login-kicker"><span class="signal"></span> ĐIỀU PHỐI NHÂN SỰ SỰ KIỆN</div><h1>Mỗi vị trí,<br>đúng một <em>đồng đội.</em></h1>
<div class="ticket"><div class="ticket-art"></div><div class="ticket-foot"><div><small>SỰ KIỆN SINH VIÊN</small><strong>UIT Tech Day</strong></div><span class="barcode"></span></div></div></div>
<div class="login-footer"><i class="bi bi-people"></i> Không gian làm việc của ban tổ chức và cộng tác viên</div></section>
<section class="login-form"><div><div class="eyebrow">KHÔNG GIAN LÀM VIỆC</div><h2>Chào mừng trở lại</h2><p class="muted">Đăng nhập để tiếp tục với SmartEvent.</p>
<?php if($error): ?><p class="error-note" role="alert"><?=h($error)?></p><?php endif ?>
<form method="post" id="login-form"><input type="hidden" name="csrf" value="<?=h($_SESSION['csrf'])?>">
<label>Email<input required type="email" name="email" placeholder="ban@truong.edu.vn" autocomplete="username"></label>
<label>Mật khẩu<input required type="password" name="password" placeholder="Nhập mật khẩu" autocomplete="current-password"></label>
<button class="primary full">Đăng nhập</button></form>
<div class="divider"><span>Trải nghiệm tài khoản mẫu</span></div><div class="demo-roles">
<?php foreach(['btc'=>['diagram-3','Ban tổ chức'],'ctv'=>['person-badge','Cộng tác viên'],'admin'=>['shield-check','Quản trị viên']] as $key=>$demo): ?>
<button type="button" data-demo="<?=h($key)?>"><i class="bi bi-<?=h($demo[0])?>"></i><?=h($demo[1])?></button><?php endforeach;?></div></div></section></main>
<script src="assets/js/login.js"></script>
<?php else: ?>
<div class="layout"><aside id="sidebar"><div class="brand"><span class="brand-mark"><i class="bi bi-layers-half"></i></span><span>SmartEvent</span></div><nav id="nav"></nav><div id="account"></div></aside>
<div class="maincol"><header><button class="iconbtn" id="collapse" aria-label="Thu gọn hoặc mở thanh bên"><i class="bi bi-layout-sidebar"></i></button><span class="crumb">Không gian làm việc</span><i class="bi bi-chevron-right crumb"></i><strong id="breadcrumb">Tổng quan</strong><span class="header-right"></span><button class="iconbtn bell" id="bell" aria-label="Thông báo"><i class="bi bi-bell"></i></button><span class="avatar" id="top-avatar"></span></header>
<main id="main" tabindex="-1"><div class="empty">Đang tải không gian làm việc…</div></main></div></div>
<dialog id="modal"><div class="modal-head"><h2 id="modal-title"></h2><button class="iconbtn" id="modal-close" aria-label="Đóng"><i class="bi bi-x-lg"></i></button></div><div id="modal-body"></div></dialog>
<div id="toast" role="status" aria-live="polite"></div>
<script src="assets/vendor/chart.umd.js"></script><script type="module" src="assets/js/app.js"></script>
<?php endif ?></body></html>
