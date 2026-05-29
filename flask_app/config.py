import os
from datetime import timedelta


class Config:
    SECRET_KEY = os.environ.get('SECRET_KEY') or 'dev-secret-key-change-in-production'

    SQLALCHEMY_DATABASE_URI = os.environ.get('DATABASE_URL') or \
        'mysql+pymysql://root:password@localhost:3306/museum_guide?charset=utf8mb4'
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    SQLALCHEMY_ECHO = False

    UPLOAD_FOLDER = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'uploaded_images')
    MAX_CONTENT_LENGTH = 16 * 1024 * 1024
    ALLOWED_EXTENSIONS = {'png', 'jpg', 'jpeg', 'gif'}

    # ERNIE API (百度智能云)
    AI_STUDIO_API_KEY = os.environ.get('AI_STUDIO_API_KEY') or ''
    AI_STUDIO_BASE_URL = 'https://aistudio.baidu.com/llm/lmapi/v3'

    # 百度 TTS 配置
    BAIDU_TTS_APP_ID = os.environ.get('BAIDU_TTS_APP_ID') or ''
    BAIDU_TTS_API_KEY = os.environ.get('BAIDU_TTS_API_KEY') or ''
    BAIDU_TTS_SECRET_KEY = os.environ.get('BAIDU_TTS_SECRET_KEY') or ''

    AVAILABLE_MODELS = {
        'vision': 'ernie-4.5-turbo-vl-32k',
        'text': 'ernie-4.5-turbo-128k',
        'thinking': 'ernie-5.0-thinking-preview'
    }

    VECTOR_DB_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'vector_db')
    KNOWLEDGE_GRAPH_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'museum_kg.json')

    SESSION_COOKIE_SECURE = False
    SESSION_COOKIE_HTTPONLY = True
    SESSION_COOKIE_SAMESITE = 'Lax'
    PERMANENT_SESSION_LIFETIME = timedelta(days=7)

    JSON_AS_ASCII = False


class DevelopmentConfig(Config):
    DEBUG = True
    SQLALCHEMY_ECHO = False
    SQLALCHEMY_RECORD_QUERIES = False


class ProductionConfig(Config):
    DEBUG = False
    SESSION_COOKIE_SECURE = True


config = {
    'development': DevelopmentConfig,
    'production': ProductionConfig,
    'default': DevelopmentConfig
}
