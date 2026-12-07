-- Nạp vào một cơ sở dữ liệu trống. Tất cả bảng dùng InnoDB.
SET NAMES utf8mb4;
CREATE TABLE users (
 id INT PRIMARY KEY AUTO_INCREMENT, name VARCHAR(100) NOT NULL, email VARCHAR(190) NOT NULL UNIQUE,
 password_hash VARCHAR(255) NOT NULL, role ENUM('admin','organizer','volunteer') NOT NULL,
 student_code VARCHAR(30) UNIQUE, phone VARCHAR(24) NOT NULL DEFAULT '',
 reputation TINYINT UNSIGNED NOT NULL DEFAULT 70 CHECK (reputation <= 100),
 active BOOLEAN NOT NULL DEFAULT TRUE
) ENGINE=InnoDB;
CREATE TABLE skills (id INT PRIMARY KEY AUTO_INCREMENT, name VARCHAR(80) NOT NULL UNIQUE) ENGINE=InnoDB;
CREATE TABLE user_skills (
 user_id INT NOT NULL, skill_id INT NOT NULL,
 PRIMARY KEY(user_id,skill_id), FOREIGN KEY(user_id) REFERENCES users(id), FOREIGN KEY(skill_id) REFERENCES skills(id)
) ENGINE=InnoDB;
CREATE TABLE events (
 id INT PRIMARY KEY AUTO_INCREMENT, owner_id INT NOT NULL, name VARCHAR(150) NOT NULL, location VARCHAR(180) NOT NULL,
 description TEXT NOT NULL, cover ENUM('tech','career','summer','sports','music') NOT NULL DEFAULT 'tech',
 starts_at DATETIME NOT NULL, ends_at DATETIME NOT NULL, deadline DATETIME NOT NULL,
 status ENUM('draft','open','closed','finished') NOT NULL DEFAULT 'draft',
 late_minutes INT UNSIGNED NOT NULL DEFAULT 10, FOREIGN KEY(owner_id) REFERENCES users(id),
 CHECK(starts_at < ends_at AND deadline <= ends_at)
) ENGINE=InnoDB;
CREATE TABLE event_departments (
 id INT PRIMARY KEY AUTO_INCREMENT, event_id INT NOT NULL, name VARCHAR(80) NOT NULL,
 UNIQUE(event_id,name), FOREIGN KEY(event_id) REFERENCES events(id)
) ENGINE=InnoDB;
CREATE TABLE positions (
 id INT PRIMARY KEY AUTO_INCREMENT, department_id INT NOT NULL, name VARCHAR(90) NOT NULL,
 UNIQUE(department_id,name), FOREIGN KEY(department_id) REFERENCES event_departments(id)
) ENGINE=InnoDB;
CREATE TABLE event_shifts (
 id INT PRIMARY KEY AUTO_INCREMENT, position_id INT NOT NULL, name VARCHAR(90) NOT NULL,
 starts_at DATETIME NOT NULL, ends_at DATETIME NOT NULL, capacity INT UNSIGNED NOT NULL,
 FOREIGN KEY(position_id) REFERENCES positions(id), CHECK(starts_at < ends_at AND capacity > 0)
) ENGINE=InnoDB;
CREATE TABLE shift_skills (
 shift_id INT NOT NULL, skill_id INT NOT NULL, required BOOLEAN NOT NULL DEFAULT TRUE,
 PRIMARY KEY(shift_id,skill_id), FOREIGN KEY(shift_id) REFERENCES event_shifts(id), FOREIGN KEY(skill_id) REFERENCES skills(id)
) ENGINE=InnoDB;
CREATE TABLE registrations (
 id INT PRIMARY KEY AUTO_INCREMENT, user_id INT NOT NULL, event_id INT NOT NULL,
 status ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending', created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(user_id,event_id), FOREIGN KEY(user_id) REFERENCES users(id), FOREIGN KEY(event_id) REFERENCES events(id)
) ENGINE=InnoDB;
CREATE TABLE availability (
 id INT PRIMARY KEY AUTO_INCREMENT, user_id INT NOT NULL, starts_at DATETIME NOT NULL, ends_at DATETIME NOT NULL,
 INDEX(user_id,starts_at,ends_at), FOREIGN KEY(user_id) REFERENCES users(id), CHECK(starts_at < ends_at)
) ENGINE=InnoDB;
CREATE TABLE assignments (
 id INT PRIMARY KEY AUTO_INCREMENT, shift_id INT NOT NULL, user_id INT NOT NULL,
 status ENUM('draft','published','confirmed','cancelled','done','absent') NOT NULL DEFAULT 'draft',
 active_user INT GENERATED ALWAYS AS (CASE WHEN status='cancelled' THEN NULL ELSE user_id END) STORED,
 check_in DATETIME, check_out DATETIME, late BOOLEAN NOT NULL DEFAULT FALSE,
 UNIQUE(shift_id,active_user), INDEX(user_id,status),
 FOREIGN KEY(shift_id) REFERENCES event_shifts(id), FOREIGN KEY(user_id) REFERENCES users(id)
) ENGINE=InnoDB;
CREATE TABLE standby_registrations (
 event_id INT NOT NULL,user_id INT NOT NULL, PRIMARY KEY(event_id,user_id),
 FOREIGN KEY(event_id) REFERENCES events(id), FOREIGN KEY(user_id) REFERENCES users(id)
) ENGINE=InnoDB;
CREATE TABLE absence_requests (
 id INT PRIMARY KEY AUTO_INCREMENT, assignment_id INT NOT NULL UNIQUE, reason VARCHAR(500) NOT NULL,
 status ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending', created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(assignment_id) REFERENCES assignments(id)
) ENGINE=InnoDB;
CREATE TABLE replacement_requests (
 id INT PRIMARY KEY AUTO_INCREMENT, absence_id INT NOT NULL, user_id INT NOT NULL,
 status ENUM('pending','accepted','declined','closed') NOT NULL DEFAULT 'pending', created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(absence_id,user_id), FOREIGN KEY(absence_id) REFERENCES absence_requests(id), FOREIGN KEY(user_id) REFERENCES users(id)
) ENGINE=InnoDB;
CREATE TABLE reputation_history (
 id INT PRIMARY KEY AUTO_INCREMENT, assignment_id INT NOT NULL UNIQUE, reviewer_id INT NOT NULL,
 delta SMALLINT NOT NULL, reason VARCHAR(150) NOT NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(assignment_id) REFERENCES assignments(id), FOREIGN KEY(reviewer_id) REFERENCES users(id)
) ENGINE=InnoDB;
CREATE TABLE notifications (
 id INT PRIMARY KEY AUTO_INCREMENT, user_id INT NOT NULL, message VARCHAR(300) NOT NULL, seen BOOLEAN NOT NULL DEFAULT FALSE,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY(user_id) REFERENCES users(id)
) ENGINE=InnoDB;
-- Khóa chung cho các giao dịch ghi. Phù hợp quy mô đồ án, kể cả hai sự kiện khác nhau.
CREATE TABLE write_lock (id TINYINT PRIMARY KEY) ENGINE=InnoDB;
INSERT INTO write_lock VALUES(1);
