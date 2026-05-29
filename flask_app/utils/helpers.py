import os
import hashlib
from datetime import datetime
from werkzeug.utils import secure_filename
from flask import current_app

def allowed_file(filename):
    return '.' in filename and \
           filename.rsplit('.', 1)[1].lower() in current_app.config['ALLOWED_EXTENSIONS']

def save_uploaded_file(file, upload_folder):
    if file and allowed_file(file.filename):
        timestamp = datetime.now().strftime("%Y%m%d%H%M%S")
        unique_id = hashlib.md5((timestamp + file.filename).encode()).hexdigest()
        extension = file.filename.rsplit('.', 1)[1].lower()
        filename = f"{unique_id}.{extension}"
        
        os.makedirs(upload_folder, exist_ok=True)
        filepath = os.path.join(upload_folder, filename)
        file.save(filepath)
        
        return filepath, filename
    return None, None

def format_datetime(dt):
    if dt:
        return dt.strftime('%Y-%m-%d %H:%M:%S')
    return ''

def success_response(data=None, message='操作成功'):
    response = {
        'success': True,
        'message': message
    }
    if data is not None:
        response['data'] = data
    return response

def error_response(message='操作失败', code=400):
    return {
        'success': False,
        'message': message,
        'code': code
    }
