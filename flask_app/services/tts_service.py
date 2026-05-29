# 百度语音合成服务
import requests
import json
import time
from typing import Optional, Dict

class TTSService:
    def __init__(self, app_id: str, api_key: str, secret_key: str):
        self.app_id = app_id
        self.api_key = api_key
        self.secret_key = secret_key
        self.access_token = None
        self.token_expires_at = 0
    
    def get_access_token(self) -> str:
        """获取Access Token"""
        if self.access_token and time.time() < self.token_expires_at:
            return self.access_token
        
        url = "https://aip.baidubce.com/oauth/2.0/token"
        params = {
            "grant_type": "client_credentials",
            "client_id": self.api_key,
            "client_secret": self.secret_key
        }
        
        try:
            response = requests.post(url, params=params)
            result = response.json()
            
            if 'access_token' in result:
                self.access_token = result['access_token']
                # Token有效期30天，提前1天刷新
                self.token_expires_at = time.time() + (29 * 24 * 3600)
                return self.access_token
            else:
                print(f"获取Access Token失败: {result}")
                return None
        except Exception as e:
            print(f"获取Access Token异常: {str(e)}")
            return None
    
    def create_tts_task(self, text: str, voice: int = 5118, speed: int = 5, 
                       pitch: int = 5, volume: int = 5) -> Optional[str]:
        """
        创建语音合成任务
        
        Args:
            text: 待合成的文本
            voice: 音库选择
                - 5118: 度小鹿（精品，温柔女声）推荐
                - 4: 度丫丫（基础，情感女声）
                - 5: 度小娇（精品，情感女声）
                - 4189: 度涵竹（大模型，自然女声）
                - 4194: 度嫣然（大模型，知性女声）
            speed: 语速 0-15，默认5
            pitch: 音调 0-15，默认5
            volume: 音量 0-15，默认5
        
        Returns:
            task_id: 任务ID
        """
        access_token = self.get_access_token()
        if not access_token:
            return None
        
        url = f"https://aip.baidubce.com/rpc/2.0/tts/v1/create?access_token={access_token}"
        
        # 将文本分段（每段不超过200字）
        text_segments = self._split_text(text, max_length=200)
        
        payload = {
            "text": text_segments,
            "format": "mp3-16k",
            "voice": voice,
            "lang": "zh",
            "speed": speed,
            "pitch": pitch,
            "volume": volume
        }
        
        try:
            response = requests.post(url, json=payload)
            result = response.json()
            
            if 'task_id' in result:
                print(f"TTS任务创建成功: {result['task_id']}")
                return result['task_id']
            else:
                print(f"TTS任务创建失败: {result}")
                return None
        except Exception as e:
            print(f"TTS任务创建异常: {str(e)}")
            return None
    
    def query_tts_result(self, task_id: str, max_retries: int = 10) -> Optional[str]:
        """
        查询语音合成结果
        
        Args:
            task_id: 任务ID
            max_retries: 最大重试次数
        
        Returns:
            speech_url: 音频下载链接
        """
        access_token = self.get_access_token()
        if not access_token:
            return None
        
        url = f"https://aip.baidubce.com/rpc/2.0/tts/v1/query?access_token={access_token}"
        
        payload = {
            "task_ids": [task_id]
        }
        
        for i in range(max_retries):
            try:
                response = requests.post(url, json=payload)
                result = response.json()
                
                if 'tasks_info' in result and len(result['tasks_info']) > 0:
                    task_info = result['tasks_info'][0]
                    status = task_info.get('task_status')
                    
                    if status == 'Success':
                        speech_url = task_info.get('task_result', {}).get('speech_url')
                        if speech_url:
                            print(f"TTS任务完成: {speech_url}")
                            return speech_url
                    elif status == 'Failed':
                        print(f"TTS任务失败: {task_info}")
                        return None
                    elif status == 'Running':
                        print(f"TTS任务进行中，等待2秒后重试... ({i+1}/{max_retries})")
                        time.sleep(2)
                    else:
                        print(f"未知任务状态: {status}")
                        return None
                else:
                    print(f"查询结果异常: {result}")
                    return None
            except Exception as e:
                print(f"查询TTS结果异常: {str(e)}")
                return None
        
        print("TTS任务超时")
        return None
    
    def synthesize(self, text: str, voice: int = 5118, speed: int = 5,
                   pitch: int = 5, volume: int = 5) -> Optional[str]:
        """
        一键语音合成（创建任务+查询结果）
        
        Returns:
            speech_url: 音频下载链接
        """
        # 创建任务
        task_id = self.create_tts_task(text, voice, speed, pitch, volume)
        if not task_id:
            return None
        
        # 查询结果
        speech_url = self.query_tts_result(task_id)
        return speech_url
    
    def _split_text(self, text: str, max_length: int = 200) -> list:
        """将长文本分段"""
        if len(text) <= max_length:
            return [text]
        
        segments = []
        current = ""
        
        # 按句子分割
        sentences = text.replace('。', '。\n').replace('！', '！\n').replace('？', '？\n').split('\n')
        
        for sentence in sentences:
            sentence = sentence.strip()
            if not sentence:
                continue
            
            if len(current) + len(sentence) <= max_length:
                current += sentence
            else:
                if current:
                    segments.append(current)
                current = sentence
        
        if current:
            segments.append(current)
        
        return segments if segments else [text]
