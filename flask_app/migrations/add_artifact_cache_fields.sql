-- 为 artifacts 表添加 AI 缓存字段的迁移脚本
-- 用于优化文物识别性能，缓存 AI 生成的文字内容
-- 注意：语音不缓存，每次都重新生成

USE museum_guide;

-- 添加 AI 生成内容缓存字段
ALTER TABLE artifacts 
ADD COLUMN IF NOT EXISTS ai_introduction TEXT COMMENT 'AI生成的文物简介（缓存）' AFTER image_url,
ADD COLUMN IF NOT EXISTS ai_explanation TEXT COMMENT 'AI生成的详细讲解（缓存）' AFTER ai_introduction,
ADD COLUMN IF NOT EXISTS tts_audio_url VARCHAR(500) COMMENT '语音URL（保留字段，不使用）' AFTER ai_explanation,
ADD COLUMN IF NOT EXISTS tts_generated_at TIMESTAMP NULL COMMENT '语音时间（保留字段，不使用）' AFTER tts_audio_url,
ADD COLUMN IF NOT EXISTS cache_updated_at TIMESTAMP NULL COMMENT '文字缓存更新时间' AFTER tts_generated_at;

-- 查看表结构
DESC artifacts;

-- 说明
SELECT '✅ artifacts 表已添加 AI 缓存字段' AS status;
SELECT '📝 新增字段：ai_introduction, ai_explanation, tts_audio_url, tts_generated_at, cache_updated_at' AS info;
