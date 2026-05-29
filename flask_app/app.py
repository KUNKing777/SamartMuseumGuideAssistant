import os
import warnings
warnings.filterwarnings("ignore", category=UserWarning, module='jieba')
import logging
import warnings
from datetime import datetime
from flask import Flask, render_template, request, jsonify, session, redirect, url_for
from flask_cors import CORS
from config import config
from models import db
from models.models import User, Artifact, Era, Person, Collection, Category, UploadedImage, QAHistory, KnowledgeDoc
from services.ai_service import AIService
from services.rag_service import RAGService
from services.kg_service import KnowledgeGraphService
from services.tts_service import TTSService
from utils.helpers import save_uploaded_file, success_response, error_response
from functools import wraps

# 配置日志级别，减少不必要的输出
logging.basicConfig(
    level=logging.WARNING,  # 只显示警告和错误
    format='%(asctime)s [%(levelname)s] %(name)s: %(message)s'
)

# 关闭 SQLAlchemy 详细日志
logging.getLogger('sqlalchemy.engine').setLevel(logging.WARNING)
logging.getLogger('sqlalchemy.pool').setLevel(logging.WARNING)

# 过滤 jieba 和其他第三方库的警告
warnings.filterwarnings('ignore', category=UserWarning, module='jieba')
warnings.filterwarnings('ignore', message='.*pkg_resources.*')

def login_required(f):
    @wraps(f)
    def decorated_function(*args, **kwargs):
        if 'user_id' not in session:
            return redirect(url_for('login'))
        return f(*args, **kwargs)
    return decorated_function

def api_login_required(f):
    @wraps(f)
    def decorated_function(*args, **kwargs):
        if 'user_id' not in session:
            return jsonify(error_response('请先登录', 401)), 401
        return f(*args, **kwargs)
    return decorated_function

def normalize_artifact_name(name):
    """标准化文物名称：去除括号内容"""
    import re
    if not name:
        return name
    # 去除中文括号及其内容
    name = re.sub(r'[（）【】《》「」].*?[（）【】《》「」]', '', name)
    # 去除英文括号及其内容
    name = re.sub(r'[\(\)].*?[\(\)]', '', name)
    return name.strip()

def find_artifact_by_name(name):
    """查找文物，支持精确匹配和模糊匹配"""
    if not name:
        return None
    
    # 1. 精确匹配
    artifact = Artifact.query.filter_by(name=name).first()
    if artifact:
        return artifact
    
    # 2. 模糊匹配：使用标准化名称
    normalized_name = normalize_artifact_name(name)
    if normalized_name:
        artifact = Artifact.query.filter(
            Artifact.name.like(f'%{normalized_name}%')
        ).first()
        if artifact:
            return artifact
    
    return None

def create_app(config_name='development'):
    app = Flask(__name__)
    app.config.from_object(config[config_name])
    
    db.init_app(app)
    CORS(app)
    
    rag_service = RAGService(app.config['VECTOR_DB_PATH'])
    kg_service = KnowledgeGraphService(app.config['KNOWLEDGE_GRAPH_PATH'])
    tts_service = TTSService(
        app_id=app.config['BAIDU_TTS_APP_ID'],
        api_key=app.config['BAIDU_TTS_API_KEY'],
        secret_key=app.config['BAIDU_TTS_SECRET_KEY']
    )
    
    def get_ai_service():
        """获取当前用户的AI服务"""
        api_key = None
        
        user_id = session.get('user_id')
        if user_id:
            user = User.query.get(user_id)
            if user and user.api_key:
                api_key = user.api_key
        
        if not api_key:
            api_key = session.get('api_key')
        
        if not api_key:
            api_key = app.config.get('AI_STUDIO_API_KEY')
        
        return AIService(
            api_key=api_key,
            base_url=app.config['AI_STUDIO_BASE_URL'],
            models=app.config['AVAILABLE_MODELS']
        )
    
    with app.app_context():
        db.create_all()
    
    @app.route('/')
    def index():
        if 'user_id' not in session:
            return render_template('welcome.html')
        return render_template('index.html')
    
    @app.route('/home')
    @login_required
    def home():
        return render_template('index.html')
    
    @app.route('/login')
    def login():
        return render_template('login.html')
    
    @app.route('/register')
    def register():
        return render_template('register.html')
    
    @app.route('/profile')
    def profile():
        if 'user_id' not in session:
            return redirect(url_for('login'))
        return render_template('profile.html')
    
    @app.route('/api/artifacts', methods=['GET'])
    def get_artifacts():
        try:
            artifacts = Artifact.query.all()
            return jsonify(success_response([a.to_dict() for a in artifacts]))
        except Exception as e:
            return jsonify(error_response(str(e))), 500
    
    @app.route('/api/artifacts/<int:artifact_id>', methods=['GET'])
    def get_artifact(artifact_id):
        try:
            artifact = Artifact.query.get_or_404(artifact_id)
            return jsonify(success_response(artifact.to_dict()))
        except Exception as e:
            return jsonify(error_response(str(e))), 500
    
    @app.route('/api/upload', methods=['POST'])
    @api_login_required
    def upload_image():
        try:
            if 'image' not in request.files:
                return jsonify(error_response('没有上传文件')), 400
            
            file = request.files['image']
            if file.filename == '':
                return jsonify(error_response('文件名为空')), 400
            
            filepath, filename = save_uploaded_file(file, app.config['UPLOAD_FOLDER'])
            if not filepath:
                return jsonify(error_response('文件类型不支持')), 400
            
            ai_service = get_ai_service()
            artifact_names = kg_service.get_all_artifacts()
            artifact_name, confidence = ai_service.classify_artifact(filepath, artifact_names)
            
            user_id = session.get('user_id')
            uploaded_image = UploadedImage(
                user_id=user_id,
                filename=filename,
                filepath=filepath,
                artifact_name=artifact_name,
                confidence=confidence
            )
            db.session.add(uploaded_image)
            db.session.commit()
            
            return jsonify(success_response({
                'id': uploaded_image.id,
                'artifact_name': artifact_name,
                'confidence': confidence,
                'filename': filename
            }))
        except Exception as e:
            return jsonify(error_response(str(e))), 500
    
    @app.route('/api/introduction', methods=['POST'])
    @api_login_required
    def generate_introduction():
        try:
            data = request.get_json()
            artifact_name = data.get('artifact_name')
            force_refresh = data.get('force_refresh', False)  # 是否强制刷新
            
            if not artifact_name:
                return jsonify(error_response('缺少文物名称')), 400
            
            # 1. 查找文物（支持精确匹配和模糊匹配）
            artifact = find_artifact_by_name(artifact_name)
            
            if artifact and artifact.ai_introduction and not force_refresh:
                print(f'✅ 使用缓存的讲解内容: {artifact_name}')
                relations = kg_service.get_artifact_relations(artifact_name)
                return jsonify(success_response({
                    'introduction': artifact.ai_introduction,
                    'kg_relations': relations,
                    'from_cache': True
                }))
            
            # 2. 缓存不存在，调用 AI 生成
            print(f' AI 生成讲解内容: {artifact_name}')
            ai_service = get_ai_service()
            similar_docs = rag_service.search_similar_docs(artifact_name, top_k=2)
            context = "\n\n".join([doc['content'][:500] for doc in similar_docs])
            
            relations = kg_service.get_artifact_relations(artifact_name)
            kg_info = kg_service.format_kg_info(relations)
            
            introduction = ai_service.generate_introduction(artifact_name, context, kg_info)
            
            # 3. 保存到数据库缓存
            if artifact:
                artifact.ai_introduction = introduction
                artifact.cache_updated_at = datetime.now()
            else:
                # 创建新文物记录
                artifact = Artifact(
                    name=artifact_name,
                    ai_introduction=introduction,
                    cache_updated_at=datetime.now()
                )
                db.session.add(artifact)
            
            db.session.commit()
            print(f'✅ 缓存已保存: {artifact_name}')
            
            return jsonify(success_response({
                'introduction': introduction,
                'kg_relations': relations,
                'from_cache': False
            }))
        except Exception as e:
            db.session.rollback()
            print(f'❌ 生成讲解失败: {str(e)}')
            return jsonify(error_response(str(e))), 500
    
    @app.route('/api/qa', methods=['POST'])
    @api_login_required
    def answer_question():
        try:
            data = request.get_json()
            question = data.get('question')
            artifact_name = data.get('artifact_name')
            force_refresh = data.get('force_refresh', False)
            
            if not question:
                return jsonify(error_response('缺少问题')), 400
            
            # 判断是否是详细讲解类问题
            is_detail_request = any(keyword in question for keyword in ['详细讲解', '详细介绍', '具体讲解', '全面介绍'])
            
            # 1. 如果是详细讲解且有文物名，优先查询缓存
            if is_detail_request and artifact_name and not force_refresh:
                artifact = find_artifact_by_name(artifact_name)
                
                if artifact and artifact.ai_explanation:
                    print(f'✅ 使用缓存的详细讲解: {artifact_name}')
                    answer = artifact.ai_explanation
                    
                    # 记录问答历史
                    user_id = session.get('user_id')
                    qa_record = QAHistory(
                        user_id=user_id,
                        question=question,
                        answer=answer,
                        artifact_name=artifact_name
                    )
                    db.session.add(qa_record)
                    db.session.commit()
                    
                    return jsonify(success_response({
                        'answer': answer,
                        'from_cache': True
                    }))
            
            # 2. 缓存不存在，调用 AI 生成
            print(f'🤖 AI 生成答案: {question[:30]}...')
            ai_service = get_ai_service()
            similar_docs = rag_service.search_similar_docs(question, top_k=3)
            context = "\n\n".join([doc['content'] for doc in similar_docs])
            
            relations = kg_service.get_artifact_relations(artifact_name) if artifact_name else []
            kg_info = kg_service.format_kg_info(relations)
            
            answer = ai_service.answer_question(question, context, kg_info)
            
            # 3. 如果是详细讲解，保存到缓存
            if is_detail_request and artifact_name:
                artifact = find_artifact_by_name(artifact_name)
                if artifact:
                    artifact.ai_explanation = answer
                    artifact.cache_updated_at = datetime.now()
                else:
                    artifact = Artifact(
                        name=artifact_name,
                        ai_explanation=answer,
                        cache_updated_at=datetime.now()
                    )
                    db.session.add(artifact)
                
                db.session.commit()
                print(f'✅ 详细讲解缓存已保存: {artifact_name}')
            
            # 4. 记录问答历史
            user_id = session.get('user_id')
            qa_record = QAHistory(
                user_id=user_id,
                question=question,
                answer=answer,
                artifact_name=artifact_name
            )
            db.session.add(qa_record)
            db.session.commit()
            
            return jsonify(success_response({
                'answer': answer,
                'from_cache': False
            }))
        except Exception as e:
            db.session.rollback()
            print(f'❌ 问答失败: {str(e)}')
            return jsonify(error_response(str(e))), 500
    
    @app.route('/api/timeline', methods=['GET'])
    @api_login_required
    def get_timeline():
        try:
            ai_service = get_ai_service()
            artifact_name = request.args.get('artifact_name')
            timeline_data = kg_service.get_timeline_data(artifact_name, ai_service.client)
            return jsonify(success_response(timeline_data))
        except Exception as e:
            return jsonify(error_response(str(e))), 500
    
    @app.route('/api/knowledge-graph', methods=['GET'])
    @api_login_required
    def get_knowledge_graph():
        try:
            ai_service = get_ai_service()
            artifact_name = request.args.get('artifact_name')
            graph_data = kg_service.get_graph_data(artifact_name, ai_service.client)
            return jsonify(success_response(graph_data))
        except Exception as e:
            return jsonify(error_response(str(e))), 500
    
    @app.route('/api/eras', methods=['GET'])
    def get_eras():
        try:
            eras = Era.query.all()
            return jsonify(success_response([e.to_dict() for e in eras]))
        except Exception as e:
            return jsonify(error_response(str(e))), 500
    
    @app.route('/api/era-artifacts', methods=['GET'])
    @api_login_required
    def get_era_artifacts():
        """获取指定朝代的文物列表
        参数：era_id 或 era_name
        返回：该朝代的所有文物列表
        如果数据库没有，则调用AI生成并存储
        """
        try:
            era_id = request.args.get('era_id')
            era_name = request.args.get('era_name')
            
            # 查找朝代
            if era_id:
                era = Era.query.get(era_id)
            elif era_name:
                era = Era.query.filter_by(name=era_name).first()
            else:
                return jsonify(error_response('请提供 era_id 或 era_name 参数')), 400
            
            if not era:
                return jsonify(error_response('朝代不存在')), 404
            
            # 从数据库查询该朝代的文物（通过多对多关系）
            from sqlalchemy.orm import joinedload
            artifacts = Artifact.query.join(Artifact.eras).filter(Era.id == era.id).all()
            
            # 如果数据库有文物，直接返回
            if artifacts and len(artifacts) > 0:
                return jsonify(success_response({
                    'era': era.to_dict(),
                    'artifacts': [a.to_dict() for a in artifacts],
                    'source': 'database'
                }))
            
            # 数据库没有文物，调用AI生成
            ai_service = get_ai_service()
            if not ai_service:
                return jsonify(error_response('请先配置API Key')), 400
            
            # 使用AI生成该朝代的代表性文物
            prompt = f"""请为{era.name}（{era.start_year}年-{era.end_year}年）生成5-8个代表性文物。
对于每个文物，请提供：
1. 名称：文物的完整名称
2. 材质：主要材质（如青铜、陶瓷、玉器等）
3. 描述：100-200字的简要介绍，包括历史意义和艺术价值
4. 制作年份：大致年份（整数）

请以JSON格式返回，格式如下：
[
  {{
    "name": "文物名称",
    "material": "材质",
    "description": "描述",
    "created_year": 年份
  }}
]

请确保所有文物都是{era.name}的真实代表性文物。"""
            
            try:
                import json
                response = ai_service.client.chat.completions.create(
                    model="ernie-4.5-turbo-128k",
                    messages=[{"role": "user", "content": prompt}]
                )
                
                ai_content = response.choices[0].message.content
                # 提取JSON部分
                if '```json' in ai_content:
                    ai_content = ai_content.split('```json')[1].split('```')[0].strip()
                elif '```' in ai_content:
                    ai_content = ai_content.split('```')[1].split('```')[0].strip()
                
                artifacts_data = json.loads(ai_content)
                
                # 将AI生成的文物存入数据库
                created_artifacts = []
                for artifact_data in artifacts_data:
                    artifact = Artifact(
                        name=artifact_data.get('name'),
                        material=artifact_data.get('material'),
                        description=artifact_data.get('description'),
                        historical_period=era.name,
                        created_year=artifact_data.get('created_year')
                    )
                    db.session.add(artifact)
                    db.session.flush()  # 获取artifact.id
                    
                    # 建立文物-朝代关系
                    artifact.eras.append(era)
                    created_artifacts.append(artifact)
                
                db.session.commit()
                
                return jsonify(success_response({
                    'era': era.to_dict(),
                    'artifacts': [a.to_dict() for a in created_artifacts],
                    'source': 'ai_generated'
                }))
                
            except json.JSONDecodeError as e:
                print(f'AI返回JSON解析失败: {str(e)}')
                print(f'AI返回内容: {ai_content}')
                return jsonify(error_response(f'AI返回数据格式错误: {str(e)}')), 500
            except Exception as e:
                db.session.rollback()
                print(f'AI生成文物失败: {str(e)}')
                import traceback
                traceback.print_exc()
                return jsonify(error_response(f'AI生成失败: {str(e)}')), 500
                
        except Exception as e:
            print(f'获取朝代文物失败: {str(e)}')
            import traceback
            traceback.print_exc()
            return jsonify(error_response(str(e))), 500
    
    @app.route('/api/qa-history', methods=['GET'])
    def get_qa_history():
        try:
            user_id = session.get('user_id')
            if not user_id:
                return jsonify(success_response([]))
            
            history = QAHistory.query.filter_by(user_id=user_id).order_by(QAHistory.created_at.desc()).limit(20).all()
            return jsonify(success_response([h.to_dict() for h in history]))
        except Exception as e:
            return jsonify(error_response(str(e))), 500
    
    @app.route('/api/upload-history', methods=['GET'])
    def get_upload_history():
        try:
            user_id = session.get('user_id')
            if not user_id:
                return jsonify(success_response([]))
            
            history = UploadedImage.query.filter_by(user_id=user_id).order_by(UploadedImage.created_at.desc()).limit(20).all()
            return jsonify(success_response([h.to_dict() for h in history]))
        except Exception as e:
            return jsonify(error_response(str(e))), 500
    
    @app.route('/api/register', methods=['POST'])
    def api_register():
        try:
            data = request.get_json()
            email = data.get('email')
            password = data.get('password')
            api_key = data.get('api_key', '')
            
            print(f'注册请求: email={email}, api_key={api_key[:10] if api_key else "None"}...')
            
            if not email or not password:
                return jsonify(error_response('邮箱和密码不能为空')), 400
            
            existing_user = User.query.filter_by(email=email).first()
            if existing_user:
                return jsonify(error_response('邮箱已被注册')), 400
            
            from werkzeug.security import generate_password_hash
            
            user = User()
            user.email = email
            user.password_hash = generate_password_hash(password)
            user.api_key = api_key if api_key else None
            user.theme = 'light'
            user.language = 'zh-CN'
            user.login_count = 0
            
            print(f'创建用户对象: {user.email}')
            
            db.session.add(user)
            db.session.flush()
            
            print(f'用户已添加到session, id={user.id}')
            
            db.session.commit()
            
            print(f'注册成功: {user.email}')
            
            return jsonify(success_response(message='注册成功'))
        except Exception as e:
            db.session.rollback()
            print(f'注册失败: {str(e)}')
            import traceback
            traceback.print_exc()
            return jsonify(error_response(f'注册失败: {str(e)}')), 500
    
    @app.route('/api/login', methods=['POST'])
    def api_login():
        try:
            data = request.get_json()
            email = data.get('email')
            password = data.get('password')
            remember = data.get('remember', False)
            
            if not email or not password:
                return jsonify(error_response('邮箱和密码不能为空')), 400
            
            user = User.query.filter_by(email=email).first()
            if not user:
                return jsonify(error_response('用户不存在')), 404
            
            from werkzeug.security import check_password_hash
            if not check_password_hash(user.password_hash, password):
                return jsonify(error_response('密码错误')), 401
            
            session['user_id'] = user.id
            session['email'] = user.email
            if remember:
                session.permanent = True
            
            user.last_login = datetime.now()
            user.login_count = (user.login_count or 0) + 1
            db.session.commit()
            
            return jsonify(success_response({
                'message': '登录成功',
                'user': {
                    'email': user.email,
                    'has_api_key': bool(user.api_key)
                }
            }))
        except Exception as e:
            return jsonify(error_response(str(e))), 500
    
    @app.route('/api/logout', methods=['POST'])
    def api_logout():
        session.clear()
        return jsonify(success_response(message='已退出登录'))
    
    @app.route('/api/user/info', methods=['GET'])
    def get_user_info():
        try:
            user_id = session.get('user_id')
            if not user_id:
                return jsonify(error_response('未登录')), 401
            
            user = User.query.get(user_id)
            if not user:
                return jsonify(error_response('用户不存在')), 404
            
            upload_count = UploadedImage.query.filter_by(user_id=user_id).count()
            qa_count = QAHistory.query.filter_by(user_id=user_id).count()
            
            return jsonify(success_response({
                'email': user.email,
                'api_key': user.api_key or '',
                'theme': user.theme or 'light',
                'language': user.language or 'zh-CN',
                'upload_count': upload_count,
                'qa_count': qa_count,
                'last_login': user.last_login.strftime('%Y-%m-%d %H:%M') if user.last_login else '-'
            }))
        except Exception as e:
            return jsonify(error_response(str(e))), 500
    
    @app.route('/api/user/config', methods=['POST'])
    def update_user_config():
        try:
            user_id = session.get('user_id')
            if not user_id:
                return jsonify(error_response('未登录')), 401
            
            data = request.get_json()
            user = User.query.get(user_id)
            if not user:
                return jsonify(error_response('用户不存在')), 404
            
            if 'api_key' in data:
                user.api_key = data['api_key']
            
            if 'theme' in data:
                user.theme = data['theme']
            
            if 'language' in data:
                user.language = data['language']
            
            db.session.commit()
            
            return jsonify(success_response(message='配置保存成功'))
        except Exception as e:
            db.session.rollback()
            return jsonify(error_response(str(e))), 500
    
    @app.route('/api/user/password', methods=['POST'])
    def change_password():
        try:
            user_id = session.get('user_id')
            if not user_id:
                return jsonify(error_response('未登录')), 401
            
            data = request.get_json()
            old_password = data.get('old_password')
            new_password = data.get('new_password')
            
            if not old_password or not new_password:
                return jsonify(error_response('密码不能为空')), 400
            
            user = User.query.get(user_id)
            if not user:
                return jsonify(error_response('用户不存在')), 404
            
            from werkzeug.security import check_password_hash, generate_password_hash
            if not check_password_hash(user.password_hash, old_password):
                return jsonify(error_response('当前密码错误')), 401
            
            user.password_hash = generate_password_hash(new_password)
            db.session.commit()
            
            return jsonify(success_response(message='密码修改成功'))
        except Exception as e:
            db.session.rollback()
            return jsonify(error_response(str(e))), 500
    
    @app.route('/api/tts', methods=['POST'])
    @api_login_required
    def text_to_speech():
        try:
            data = request.get_json()
            text = data.get('text')
            voice_name = data.get('voice', 'DuXiaoLu')
            speed = data.get('speed', 5)
            pitch = data.get('pitch', 5)
            volume = data.get('volume', 5)
            
            if not text:
                return jsonify(error_response('缺少文本内容')), 400
            
            # 每次都重新生成语音（不使用缓存）
            voice_map = {
                # 基础音库
                'DuXiaoMei': 0,   # 度小美 - 标准女主播
                'DuXiaoYu': 1,    # 度小宇 - 亲切男声
                'DuXiaoYao': 3,   # 度遥遥 - 情感男声（推荐讲解）
                'DuYaYa': 4,      # 度丫丫 - 童声
                # 精品音库
                'DuXiaoJiao': 5,  # 度小娇 - 情感女声
                'DuXiaoLu': 5118, # 度小鹿 - 温柔女声
                # 大模型发音人
                'DuHanZhu': 4189, # 度涵竹 - 自然女声
                'DuYanRan': 4194  # 度嫣然 - 知性女声
            }
            
            voice_id = voice_map.get(voice_name, 3)
            print(f'🎤 TTS生成: 文本长度={len(text)}, 语音={voice_name}({voice_id})')
            
            # 调用百度TTS（每次都重新生成）
            speech_url = tts_service.synthesize(text, voice_id, speed, pitch, volume)
            
            if speech_url:
                return jsonify(success_response({
                    'audio_url': speech_url,
                    'voice': voice_name
                }))
            else:
                # TTS失败，返回降级指示
                return jsonify({
                    'success': False,
                    'message': '语音合成失败，请使用浏览器语音'
                })
            
        except Exception as e:
            print(f'TTS异常: {str(e)}')
            import traceback
            traceback.print_exc()
            return jsonify(error_response(str(e))), 500
    
    @app.route('/api/config', methods=['POST'])
    def update_config():
        try:
            data = request.get_json()
            api_key = data.get('api_key')
            
            if api_key:
                session['api_key'] = api_key
                return jsonify(success_response(message='API Key已更新'))
            
            return jsonify(error_response('缺API Key')), 400
        except Exception as e:
            return jsonify(error_response(str(e))), 500
    
    @app.errorhandler(404)
    def not_found(error):
        return jsonify(error_response('资源未找到', 404)), 404
    
    @app.errorhandler(500)
    def internal_error(error):
        return jsonify(error_response('服务器内部错误', 500)), 500
    
    return app

if __name__ == '__main__':
    app = create_app()
    app.run(host='0.0.0.0', port=5000, debug=True)
