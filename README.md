# SmartEvent

Ứng dụng web quản lý cộng tác viên sự kiện cho đồ án phát triển ứng dụng web. Ban tổ chức tuyển CTV, kiểm tra lịch rảnh, điều phối ca, tìm người thay thế và theo dõi kết quả tham gia. Giao diện sử dụng tiếng Việt.

## Chạy trên máy cá nhân

Cần PHP 8.0 trở lên với `pdo_mysql`, `mbstring` và PHP Session, cùng MySQL 8.0.16 trở lên có InnoDB và ràng buộc CHECK. Bootstrap, Inter, Bootstrap Icons và Chart.js đã có trong `public/assets/vendor`. Trang web có thể hoạt động ngoại tuyến sau khi cài PHP và MySQL.

### Cách nhanh: Chạy MySQL bằng Docker (khuyên dùng trên macOS)

Mở **Docker Desktop**, sau đó chạy trong thư mục `SmartEvent` để khởi tạo sẵn MySQL 8.0 ở cổng `3307` cùng schema và dữ liệu mẫu:

```sh
docker compose up -d
DB_HOST=127.0.0.1 DB_PORT=3307 DB_NAME=smartevent DB_USER=smartevent DB_PASSWORD=smartevent php -S 127.0.0.1:8000 -t public
```

Muốn nạp lại dữ liệu mẫu mới từ đầu, chạy:

```sh
docker compose down -v && docker compose up -d
```

### Cách thủ công: Dùng MySQL cài sẵn trên máy

1. Mở MySQL bằng tài khoản có quyền tạo CSDL. Tạo một cơ sở dữ liệu **mới, trống** và một tài khoản ứng dụng. Thay mật khẩu minh họa trước khi thực thi.

   ```sql
   CREATE DATABASE smartevent CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   CREATE USER 'smartevent'@'localhost' IDENTIFIED BY 'thay-bang-mat-khau-rieng';
   GRANT SELECT, INSERT, UPDATE, DELETE ON smartevent.* TO 'smartevent'@'localhost';
   ```

2. Từ thư mục chứa README này, nhập hai tệp SQL theo thứ tự bằng tài khoản có quyền tạo bảng. Dữ liệu mẫu có lịch tương đối theo ngày nhập và một ca đang diễn ra tại thời điểm nhập. Seed dùng ID cố định để tái hiện tình huống trình diễn.

   ```sh
   mysql -u root -p smartevent < database/database.sql
   mysql -u root -p smartevent < database/seed.sql
   ```

3. Khai báo cấu hình trong môi trường của tiến trình PHP. Ví dụ với zsh.

   ```sh
   export DB_HOST=127.0.0.1 DB_PORT=3306 DB_NAME=smartevent DB_USER=smartevent
   read -rs 'DB_PASSWORD?Mật khẩu MySQL của ứng dụng: '
   export DB_PASSWORD
   php -S 127.0.0.1:8000 -t public
   ```

   Khi kết nối qua Unix socket, khai báo thêm `DB_SOCKET` là đường dẫn socket. Trên máy Mac đã cài Homebrew PHP 8.4 dạng keg-only, có thể thay `php` bằng `/opt/homebrew/opt/php@8.4/bin/php`. Với Apache/XAMPP, đặt DocumentRoot hoặc VirtualHost trỏ đến **public/** và khai báo các biến môi trường cho PHP.

4. Mở [SmartEvent trên localhost](http://127.0.0.1:8000). Đăng nhập bằng biểu mẫu hoặc chọn một vai trò trong mục tài khoản mẫu.

| Vai trò | Email demo | Mật khẩu demo |
| --- | --- | --- |
| Ban tổ chức | btc@smartevent.test | SmartEvent@123 |
| Cộng tác viên | ctv@smartevent.test | SmartEvent@123 |
| Quản trị viên | admin@smartevent.test | SmartEvent@123 |

Chỉ sử dụng seed và các nút đăng nhập mẫu trong môi trường trình diễn. CSDL lưu hash bcrypt. Tài khoản thật do Admin tạo dùng `password_hash()`. Các CTV mẫu còn lại có email từ `ctv2@smartevent.test` đến `ctv30@smartevent.test`.

## Trình diễn UIT Tech Day

- Chọn **Ban tổ chức → Bảng điều phối → UIT Tech Day**. Chọn một ca để xem danh sách CTV đã duyệt. Nút **Ứng viên phù hợp** lọc cả xung đột với sự kiện khác. Thẻ có thể kéo thả hoặc dùng nút **Phân công**.
- Chọn **Đề xuất tự động**. Bỏ chọn một dòng hoặc đổi CTV rồi xác nhận. Lịch được lưu ở trạng thái nháp. **Công bố lịch** gửi thông báo tới từng CTV.
- Mở **Tái điều phối**. Dữ liệu có một báo vắng chờ xử lý và một báo vắng đã duyệt. Xem danh sách thay thế, ưu tiên dự bị, rồi gửi lời mời. Đăng nhập đúng CTV được mời để phản hồi trong **Yêu cầu và thông báo**.
- Mở **Điểm danh** ngay sau khi nhập seed. Ca Check-in đầu tiên bắt đầu trước thời điểm nhập 45 phút và kết thúc sau 90 phút. Dùng một CTV có lịch đã xác nhận để check-in, check-out và đánh giá.
- Chọn sự kiện đã kết thúc **Đêm nhạc sinh viên** trong **Báo cáo** để xem giờ làm thực tế, tỷ lệ chuyên cần, uy tín và xuất CSV.

## Cấu trúc mã nguồn

| Đường dẫn | Nội dung |
| --- | --- |
| public/index.php, public/api.php | Điểm vào giao diện, đăng nhập và API JSON/CSV |
| public/assets/js | Điều hướng, biểu mẫu, Kanban, bảng phân ca, CTV và báo cáo |
| config/database.php | PDO, transaction, kiểm tra giá trị đầu vào |
| includes/auth.php, includes/catalog.php | Session, CSRF, phân quyền, danh mục và tuyển dụng |
| includes/scheduling.php | Kiểm tra ràng buộc, Greedy, phân công và công bố lịch |
| includes/operations.php | Báo vắng, thay thế, điểm danh và uy tín |
| includes/data.php, includes/reports.php | Dữ liệu có giới hạn theo vai trò, thống kê và bộ lọc |
| database, tests, docker-compose.yml | Schema, seed, kiểm thử tự động và cấu hình Docker MySQL |

