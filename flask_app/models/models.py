from datetime import datetime
from werkzeug.security import generate_password_hash, check_password_hash
from . import db

class User(db.Model):
    __tablename__ = 'users'
    
    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(50), unique=True, index=True)
    email = db.Column(db.String(100), unique=True, nullable=False, index=True)
    password_hash = db.Column(db.String(255), nullable=False)
    
    # API配置
    api_key = db.Column(db.String(255), comment='百度AI Studio API Key')
    
    # 个人设置
    theme = db.Column(db.String(20), default='light', comment='主题设置: light/dark/auto')
    language = db.Column(db.String(10), default='zh-CN', comment='语言设置: zh-CN/en-US')
    
    # 登录信息
    last_login = db.Column(db.DateTime, comment='最后登录时间')
    login_count = db.Column(db.Integer, default=0, comment='登录次数')
    
    # 时间戳
    created_at = db.Column(db.DateTime, default=datetime.now, comment='注册时间')
    updated_at = db.Column(db.DateTime, default=datetime.now, onupdate=datetime.now, comment='更新时间')
    
    # 关联
    uploaded_images = db.relationship('UploadedImage', backref='user', lazy='dynamic')
    qa_history = db.relationship('QAHistory', backref='user', lazy='dynamic')
    
    def set_password(self, password):
        self.password_hash = generate_password_hash(password)
    
    def check_password(self, password):
        return check_password_hash(self.password_hash, password)
    
    def to_dict(self):
        return {
            'id': self.id,
            'username': self.username,
            'email': self.email,
            'api_key': self.api_key,
            'theme': self.theme,
            'language': self.language,
            'last_login': self.last_login.isoformat() if self.last_login else None,
            'login_count': self.login_count,
            'created_at': self.created_at.isoformat() if self.created_at else None
        }

class Artifact(db.Model):
    __tablename__ = 'artifacts'
    
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(100), nullable=False, index=True)
    material = db.Column(db.String(50))
    description = db.Column(db.Text)
    historical_period = db.Column(db.String(50), index=True)
    created_year = db.Column(db.Integer)
    image_url = db.Column(db.String(255))
    
    # AI生成内容缓存字段
    ai_introduction = db.Column(db.Text, comment='AI生成的文物简介')
    ai_explanation = db.Column(db.Text, comment='AI生成的详细讲解')
    tts_audio_url = db.Column(db.String(500), comment='语音合成的音频URL')
    tts_generated_at = db.Column(db.DateTime, comment='语音生成时间')
    cache_updated_at = db.Column(db.DateTime, comment='缓存更新时间')
    
    created_at = db.Column(db.DateTime, default=datetime.now)
    updated_at = db.Column(db.DateTime, default=datetime.now, onupdate=datetime.now)
    
    eras = db.relationship('Era', secondary='artifact_era', backref='artifacts')
    persons = db.relationship('Person', secondary='artifact_person', backref='artifacts')
    collections = db.relationship('Collection', secondary='artifact_collection', backref='artifacts')
    categories = db.relationship('Category', secondary='artifact_category', backref='artifacts')
    knowledge_docs = db.relationship('KnowledgeDoc', backref='artifact', lazy='dynamic')
    
    def to_dict(self, include_cache=False):
        result = {
            'id': self.id,
            'name': self.name,
            'material': self.material,
            'description': self.description,
            'historical_period': self.historical_period,
            'created_year': self.created_year,
            'image_url': self.image_url,
            'eras': [era.name for era in self.eras],
            'persons': [person.name for person in self.persons],
            'collections': [col.name for col in self.collections],
            'categories': [cat.name for cat in self.categories]
        }
        
        # 可选包含缓存字段
        if include_cache:
            result.update({
                'ai_introduction': self.ai_introduction,
                'ai_explanation': self.ai_explanation,
                'tts_audio_url': self.tts_audio_url,
                'has_cache': bool(self.ai_explanation),
                'has_audio': bool(self.tts_audio_url)
            })
        
        return result

class Era(db.Model):
    __tablename__ = 'eras'
    
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(50), unique=True, nullable=False, index=True)
    start_year = db.Column(db.Integer, nullable=False)
    end_year = db.Column(db.Integer, nullable=False)
    description = db.Column(db.Text)
    
    def to_dict(self):
        return {
            'id': self.id,
            'name': self.name,
            'start_year': self.start_year,
            'end_year': self.end_year,
            'description': self.description
        }

class Person(db.Model):
    __tablename__ = 'persons'
    
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(50), nullable=False, index=True)
    birth_year = db.Column(db.Integer)
    death_year = db.Column(db.Integer)
    description = db.Column(db.Text)
    
    def to_dict(self):
        return {
            'id': self.id,
            'name': self.name,
            'birth_year': self.birth_year,
            'death_year': self.death_year,
            'description': self.description
        }

class Collection(db.Model):
    __tablename__ = 'collections'
    
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(100), nullable=False, index=True)
    location = db.Column(db.String(200))
    description = db.Column(db.Text)
    
    def to_dict(self):
        return {
            'id': self.id,
            'name': self.name,
            'location': self.location,
            'description': self.description
        }

class Category(db.Model):
    __tablename__ = 'categories'
    
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(50), unique=True, nullable=False, index=True)
    description = db.Column(db.Text)
    
    def to_dict(self):
        return {
            'id': self.id,
            'name': self.name,
            'description': self.description
        }

artifact_era = db.Table('artifact_era',
    db.Column('id', db.Integer, primary_key=True),
    db.Column('artifact_id', db.Integer, db.ForeignKey('artifacts.id', ondelete='CASCADE'), nullable=False),
    db.Column('era_id', db.Integer, db.ForeignKey('eras.id', ondelete='CASCADE'), nullable=False),
    db.UniqueConstraint('artifact_id', 'era_id', name='unique_artifact_era')
)

artifact_person = db.Table('artifact_person',
    db.Column('id', db.Integer, primary_key=True),
    db.Column('artifact_id', db.Integer, db.ForeignKey('artifacts.id', ondelete='CASCADE'), nullable=False),
    db.Column('person_id', db.Integer, db.ForeignKey('persons.id', ondelete='CASCADE'), nullable=False),
    db.Column('relation_type', db.String(50)),
    db.UniqueConstraint('artifact_id', 'person_id', name='unique_artifact_person')
)

artifact_collection = db.Table('artifact_collection',
    db.Column('id', db.Integer, primary_key=True),
    db.Column('artifact_id', db.Integer, db.ForeignKey('artifacts.id', ondelete='CASCADE'), nullable=False),
    db.Column('collection_id', db.Integer, db.ForeignKey('collections.id', ondelete='CASCADE'), nullable=False),
    db.UniqueConstraint('artifact_id', 'collection_id', name='unique_artifact_collection')
)

artifact_category = db.Table('artifact_category',
    db.Column('id', db.Integer, primary_key=True),
    db.Column('artifact_id', db.Integer, db.ForeignKey('artifacts.id', ondelete='CASCADE'), nullable=False),
    db.Column('category_id', db.Integer, db.ForeignKey('categories.id', ondelete='CASCADE'), nullable=False),
    db.UniqueConstraint('artifact_id', 'category_id', name='unique_artifact_category')
)

class UploadedImage(db.Model):
    __tablename__ = 'uploaded_images'
    
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('users.id', ondelete='SET NULL'))
    filename = db.Column(db.String(255), nullable=False)
    filepath = db.Column(db.String(500), nullable=False)
    artifact_name = db.Column(db.String(100))
    confidence = db.Column(db.Float)
    created_at = db.Column(db.DateTime, default=datetime.now, index=True)
    
    def to_dict(self):
        return {
            'id': self.id,
            'filename': self.filename,
            'artifact_name': self.artifact_name,
            'confidence': self.confidence,
            'created_at': self.created_at.isoformat() if self.created_at else None
        }

class QAHistory(db.Model):
    __tablename__ = 'qa_history'
    
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('users.id', ondelete='SET NULL'))
    question = db.Column(db.Text, nullable=False)
    answer = db.Column(db.Text, nullable=False)
    artifact_name = db.Column(db.String(100))
    created_at = db.Column(db.DateTime, default=datetime.now, index=True)
    
    def to_dict(self):
        return {
            'id': self.id,
            'question': self.question,
            'answer': self.answer,
            'artifact_name': self.artifact_name,
            'created_at': self.created_at.isoformat() if self.created_at else None
        }

class KnowledgeDoc(db.Model):
    __tablename__ = 'knowledge_docs'
    
    id = db.Column(db.Integer, primary_key=True)
    artifact_id = db.Column(db.Integer, db.ForeignKey('artifacts.id', ondelete='CASCADE'), index=True)
    content = db.Column(db.Text, nullable=False)
    source = db.Column(db.String(255))
    created_at = db.Column(db.DateTime, default=datetime.now)
    updated_at = db.Column(db.DateTime, default=datetime.now, onupdate=datetime.now)
    
    def to_dict(self):
        return {
            'id': self.id,
            'artifact_id': self.artifact_id,
            'content': self.content,
            'source': self.source
        }
