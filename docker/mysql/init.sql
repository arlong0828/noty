SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS users (
    u_mail VARCHAR(255) PRIMARY KEY,
    password VARCHAR(255) NOT NULL,
    create_at DATETIME NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS set_type (
    set_type_id VARCHAR(50) PRIMARY KEY,
    set_type_name VARCHAR(100) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO set_type (set_type_id, set_type_name) VALUES
    ('work', '工作'), ('study', '學習'), ('life', '生活');

CREATE TABLE IF NOT EXISTS note_books (
    nb_id VARCHAR(255) PRIMARY KEY,
    nb_name VARCHAR(255) NOT NULL,
    create_by VARCHAR(255) NOT NULL,
    create_time DATETIME NOT NULL,
    set_type_id VARCHAR(50) NULL,
    color VARCHAR(32) NULL,
    auto_type_name VARCHAR(100) NULL,
    last_update_time DATETIME NOT NULL,
    isdelete TINYINT(1) NOT NULL DEFAULT 0,
    INDEX idx_notebooks_owner (create_by),
    CONSTRAINT fk_notebooks_user FOREIGN KEY (create_by) REFERENCES users (u_mail) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notes (
    note_id VARCHAR(255) PRIMARY KEY,
    note_name VARCHAR(255) NOT NULL,
    content LONGTEXT NOT NULL,
    create_by VARCHAR(255) NOT NULL,
    book_id VARCHAR(255) NULL,
    create_time DATETIME NOT NULL,
    last_update_time DATETIME NOT NULL,
    isdelete TINYINT(1) NOT NULL DEFAULT 0,
    myfavorite TINYINT(1) NOT NULL DEFAULT 0,
    INDEX idx_notes_owner (create_by),
    INDEX idx_notes_book (book_id),
    CONSTRAINT fk_notes_user FOREIGN KEY (create_by) REFERENCES users (u_mail) ON DELETE CASCADE,
    CONSTRAINT fk_notes_book FOREIGN KEY (book_id) REFERENCES note_books (nb_id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS favorites (
    fav_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    u_mail VARCHAR(255) NOT NULL,
    item_type ENUM('note', 'notebook') NOT NULL,
    item_id VARCHAR(255) NOT NULL,
    create_time DATETIME NOT NULL,
    UNIQUE KEY uq_favorite (u_mail, item_type, item_id),
    CONSTRAINT fk_favorites_user FOREIGN KEY (u_mail) REFERENCES users (u_mail) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS trash_bin (
    tb_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    item_type ENUM('note', 'notebook') NOT NULL,
    item_id VARCHAR(255) NOT NULL,
    item_name VARCHAR(255) NOT NULL,
    deleted_by VARCHAR(255) NOT NULL,
    deleted_time DATETIME NOT NULL,
    book_id VARCHAR(255) NULL,
    set_type_id VARCHAR(50) NULL,
    INDEX idx_trash_owner (deleted_by)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS shares (
    token CHAR(32) PRIMARY KEY,
    item_type ENUM('note', 'notebook') NOT NULL,
    item_id VARCHAR(255) NOT NULL,
    created_by VARCHAR(255) NOT NULL,
    expires_at DATETIME NULL,
    INDEX idx_shares_item (item_type, item_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS collaborators (
    item_type ENUM('note', 'notebook') NOT NULL,
    item_id VARCHAR(255) NOT NULL,
    u_mail VARCHAR(255) NOT NULL,
    role VARCHAR(30) NOT NULL DEFAULT 'editor',
    PRIMARY KEY (item_type, item_id, u_mail),
    CONSTRAINT fk_collaborators_user FOREIGN KEY (u_mail) REFERENCES users (u_mail) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
