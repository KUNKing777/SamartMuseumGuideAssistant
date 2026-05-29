-- 智慧博物馆文物讲解助手 - MySQL数据库初始化脚本

-- 创建数据库
CREATE DATABASE IF NOT EXISTS museum_guide CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE museum_guide;

-- 1. 用户表
CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(50) UNIQUE,
    email VARCHAR(100) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    
    -- API配置
    api_key VARCHAR(255) COMMENT '百度AI Studio API Key',
    
    -- 个人设置
    theme VARCHAR(20) DEFAULT 'light' COMMENT '主题设置: light/dark/auto',
    language VARCHAR(10) DEFAULT 'zh-CN' COMMENT '语言设置: zh-CN/en-US',
    
    -- 登录信息
    last_login TIMESTAMP NULL COMMENT '最后登录时间',
    login_count INT DEFAULT 0 COMMENT '登录次数',
    
    -- 时间戳
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP COMMENT '注册时间',
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
    
    -- 索引
    INDEX idx_email (email),
    INDEX idx_username (username)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='用户表';

-- 用户配置表（扩展配置）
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

-- 用户登录日志表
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

-- 2. 文物表
CREATE TABLE IF NOT EXISTS artifacts (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    material VARCHAR(50),
    description TEXT,
    historical_period VARCHAR(50),
    created_year INT,
    image_url VARCHAR(255),
    
    -- AI生成内容缓存字段（仅缓存文字内容，不缓存语音）
    ai_introduction TEXT COMMENT 'AI生成的文物简介（缓存）',
    ai_explanation TEXT COMMENT 'AI生成的详细讲解（缓存）',
    tts_audio_url VARCHAR(500) COMMENT '语音合成的音频URL（保留字段，不使用）',
    tts_generated_at TIMESTAMP NULL COMMENT '语音生成时间（保留字段，不使用）',
    cache_updated_at TIMESTAMP NULL COMMENT '文字缓存更新时间',
    
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_name (name),
    INDEX idx_period (historical_period)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='文物表（包含AI文字缓存）';

-- 3. 朝代表
CREATE TABLE IF NOT EXISTS eras (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(50) NOT NULL UNIQUE,
    start_year INT NOT NULL,
    end_year INT NOT NULL,
    description TEXT,
    INDEX idx_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. 历史人物表
CREATE TABLE IF NOT EXISTS persons (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(50) NOT NULL,
    birth_year INT,
    death_year INT,
    description TEXT,
    INDEX idx_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. 收藏地表
CREATE TABLE IF NOT EXISTS collections (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    location VARCHAR(200),
    description TEXT,
    INDEX idx_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. 文物类别表
CREATE TABLE IF NOT EXISTS categories (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(50) NOT NULL UNIQUE,
    description TEXT,
    INDEX idx_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. 文物-朝代关系表
CREATE TABLE IF NOT EXISTS artifact_era (
    id INT AUTO_INCREMENT PRIMARY KEY,
    artifact_id INT NOT NULL,
    era_id INT NOT NULL,
    FOREIGN KEY (artifact_id) REFERENCES artifacts(id) ON DELETE CASCADE,
    FOREIGN KEY (era_id) REFERENCES eras(id) ON DELETE CASCADE,
    UNIQUE KEY unique_artifact_era (artifact_id, era_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. 文物-人物关系表
CREATE TABLE IF NOT EXISTS artifact_person (
    id INT AUTO_INCREMENT PRIMARY KEY,
    artifact_id INT NOT NULL,
    person_id INT NOT NULL,
    relation_type VARCHAR(50),
    FOREIGN KEY (artifact_id) REFERENCES artifacts(id) ON DELETE CASCADE,
    FOREIGN KEY (person_id) REFERENCES persons(id) ON DELETE CASCADE,
    UNIQUE KEY unique_artifact_person (artifact_id, person_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 9. 文物-收藏地关系表
CREATE TABLE IF NOT EXISTS artifact_collection (
    id INT AUTO_INCREMENT PRIMARY KEY,
    artifact_id INT NOT NULL,
    collection_id INT NOT NULL,
    FOREIGN KEY (artifact_id) REFERENCES artifacts(id) ON DELETE CASCADE,
    FOREIGN KEY (collection_id) REFERENCES collections(id) ON DELETE CASCADE,
    UNIQUE KEY unique_artifact_collection (artifact_id, collection_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 10. 文物-类别关系表
CREATE TABLE IF NOT EXISTS artifact_category (
    id INT AUTO_INCREMENT PRIMARY KEY,
    artifact_id INT NOT NULL,
    category_id INT NOT NULL,
    FOREIGN KEY (artifact_id) REFERENCES artifacts(id) ON DELETE CASCADE,
    FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE,
    UNIQUE KEY unique_artifact_category (artifact_id, category_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 11. 上传图片记录表
CREATE TABLE IF NOT EXISTS uploaded_images (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT,
    filename VARCHAR(255) NOT NULL,
    filepath VARCHAR(500) NOT NULL,
    artifact_name VARCHAR(100),
    confidence FLOAT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_user_id (user_id),
    INDEX idx_created_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 12. 问答历史表
CREATE TABLE IF NOT EXISTS qa_history (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT,
    question TEXT NOT NULL,
    answer TEXT NOT NULL,
    artifact_name VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_user_id (user_id),
    INDEX idx_created_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 13. 文物知识文档表
CREATE TABLE IF NOT EXISTS knowledge_docs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    artifact_id INT,
    content TEXT NOT NULL,
    source VARCHAR(255),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (artifact_id) REFERENCES artifacts(id) ON DELETE CASCADE,
    INDEX idx_artifact_id (artifact_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 插入初始数据

-- 朝代数据（完整的中国历史朝代）
INSERT INTO eras (name, start_year, end_year, description) VALUES
-- 古代朝代
('夏朝', -2070, -1600, '中国历史上的第一个朝代'),
('商朝', -1600, -1046, '中国历史上的第二个朝代，以青铜器闻名'),
('西周', -1046, -771, '周朝前期，定都镐京'),
('东周', -770, -256, '周朝后期，定都洛邑'),
('春秋', -770, -476, '东周前期，诸侯争霸'),
('战国', -475, -221, '东周后期，七雄并立'),
('秦朝', -221, -206, '中国历史上第一个统一的封建王朝'),
('西汉', -202, 9, '汉朝前期，定都长安'),
('新朝', 9, 23, '王莘建立的短命朝代'),
('东汉', 25, 220, '汉朝后期，定都洛邑'),
('三国', 220, 280, '魏蜀吴三国鼎立'),
('西晋', 266, 316, '晋朝前期，定都洛阱'),
('东晋', 317, 420, '晋朝后期，定都建康'),
('南北朝', 420, 589, '南北分裂时期'),
('隋朝', 581, 618, '结束分裂，统一全国'),
('唐朝', 618, 907, '中国历史上的黄金时代'),
('五代十国', 907, 960, '唐宋之间的分裂时期'),
('北宋', 960, 1127, '宋朝前期，定都开封'),
('南宋', 1127, 1279, '宋朝后期，定都临安'),
('辽朝', 916, 1125, '契丹族建立的朝代'),
('西夏', 1038, 1227, '党项族建立的朝代'),
('金朝', 1115, 1234, '女真族建立的朝代'),
('元朝', 1271, 1368, '蒙古族建立的统一王朝'),
('明朝', 1368, 1644, '汉族复兴，定都北京'),
('清朝', 1644, 1912, '中国最后一个封建王朝'),
-- 近现代
('中华民国', 1912, 1949, '辛亥革命后建立的共和国'),
('中华人民共和国', 1949, 2025, '新中国成立至今');

-- 文物类别数据
INSERT INTO categories (name, description) VALUES
('青铜礼器', '古代用于祭祀和礼仪的青铜器'),
('陶俑', '用陶土制作的人物或动物俑'),
('壁画', '绘制在墙壁或岩壁上的画'),
('彩陶', '表面施彩的陶器'),
('兵器', '古代战争使用的武器'),
('甲骨', '刻有文字的龟甲或兽骨'),
('绘画', '传统绘画作品');

-- 收藏地数据
INSERT INTO collections (name, location, description) VALUES
('中国国家博物馆', '北京市东城区', '中国最大的综合性博物馆'),
('秦始皇兵马俑博物馆', '陕西省西安市临潼区', '世界第八大奇迹'),
('敦煌莫高窟', '甘肃省敦煌市', '世界文化遗产'),
('湖北省博物馆', '湖北省武汉市', '收藏曾侯乙编钟等珍贵文物'),
('故宫博物院', '北京市东城区', '中国最大的古代文化艺术博物馆');

-- 历史人物数据
INSERT INTO persons (name, birth_year, death_year, description) VALUES
('秦始皇', -259, -210, '中国历史上第一个统一王朝的皇帝'),
('越王勾践', -520, -465, '春秋时期越国国君'),
('曾侯乙', -475, -433, '战国早期曾国国君'),
('张择端', 1085, 1145, '北宋著名画家');

-- 文物数据
INSERT INTO artifacts (name, material, description, historical_period, created_year) VALUES
('青铜器', '青铜', '中国古代文明的重要标志', '商周', -1500),
('兵马俑', '陶土', '秦始皇陵的陪葬品', '秦朝', -210),
('敦煌壁画', '矿物颜料', '佛教艺术瑰宝', '唐朝', 700),
('唐三彩', '陶土', '唐代彩色陶器', '唐朝', 700),
('越王勾践剑', '青铜', '春秋时期名剑', '周朝', -500),
('甲骨文', '龟甲兽骨', '中国最早的文字', '商朝', -1300),
('四羊方尊', '青铜', '商代青铜礼器', '商朝', -1200),
('汉长信宫灯', '青铜', '汉代宫灯', '汉朝', -150),
('曾侯乙编钟', '青铜', '战国时期乐器', '周朝', -433),
('清明上河图', '绢本', '北宋风俗画', '宋朝', 1120);
