-- 为现有users表添加新字段的迁移脚本
-- 如果users表已存在但缺少新字段，运行此脚本

USE museum_guide;

-- 添加主题设置字段
ALTER TABLE users ADD COLUMN IF NOT EXISTS theme VARCHAR(20) DEFAULT 'light' COMMENT '主题设置: light/dark/auto';

-- 添加语言设置字段
ALTER TABLE users ADD COLUMN IF NOT EXISTS language VARCHAR(10) DEFAULT 'zh-CN' COMMENT '语言设置: zh-CN/en-US';

-- 添加最后登录时间字段
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login TIMESTAMP NULL COMMENT '最后登录时间';

-- 添加登录次数字段
ALTER TABLE users ADD COLUMN IF NOT EXISTS login_count INT DEFAULT 0 COMMENT '登录次数';

-- 修改username字段为可空（因为现在主要使用邮箱登录）
ALTER TABLE users MODIFY COLUMN username VARCHAR(50) UNIQUE;

-- 创建用户配置表（如果不存在）
CREATE TABLE IF NOT EXISTS user_configs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    config_key VARCHAR(50) NOT NULL COMMENT '配置键',
    config_value TEXT COMMENT '配置值',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    UNIQUE KEY unique_user_config (user_id, config_key),
    INDEX idx_user_id (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='用户配置表';

-- 创建登录日志表（如果不存在）
CREATE TABLE IF NOT EXISTS login_logs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT,
    login_time TIMESTAMP DEFAULT CURRENT_TIMESTAMP COMMENT '登录时间',
    ip_address VARCHAR(50) COMMENT 'IP地址',
    user_agent TEXT COMMENT '浏览器信息',
    login_status ENUM('success', 'failed') DEFAULT 'success' COMMENT '登录状态',
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_user_id (user_id),
    INDEX idx_login_time (login_time)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='登录日志表';

-- 查看users表结构
DESC users;

-- 查看所有表
SHOW TABLES;
