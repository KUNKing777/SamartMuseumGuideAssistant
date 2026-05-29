import base64
import os
import re
from openai import OpenAI
from typing import Tuple, Optional

class AIService:
    def __init__(self, api_key: str, base_url: str, models: dict):
        self.api_key = api_key
        self.base_url = base_url
        self.models = models
        self.client = None
        if api_key:
            self.client = OpenAI(api_key=api_key, base_url=base_url)
    
    def _clean_markdown(self, text: str) -> str:
        """清理Markdown格式符号，转换为纯文本"""
        if not text:
            return text
        
        text = re.sub(r'#{1,6}\s*', '', text)
        text = re.sub(r'\*\*(.+?)\*\*', r'\1', text)
        text = re.sub(r'\*(.+?)\*', r'\1', text)
        text = re.sub(r'__(.+?)__', r'\1', text)
        text = re.sub(r'_(.+?)_', r'\1', text)
        text = re.sub(r'~~(.+?)~~', r'\1', text)
        text = re.sub(r'`(.+?)`', r'\1', text)
        text = re.sub(r'^\s*[-*+]\s+', '', text, flags=re.MULTILINE)
        text = re.sub(r'^\s*\d+\.\s+', '', text, flags=re.MULTILINE)
        text = re.sub(r'\[(.+?)\]\(.+?\)', r'\1', text)
        text = re.sub(r'^>\s+', '', text, flags=re.MULTILINE)
        text = re.sub(r'\n{3,}', '\n\n', text)
        
        return text.strip()
    
    def classify_artifact(self, image_path: str, artifact_names: list) -> Tuple[str, float]:
        if not self.client:
            return "未知文物", 0.0
        
        try:
            with open(image_path, "rb") as image_file:
                base64_image = base64.b64encode(image_file.read()).decode('utf-8')
            
            artifact_list = "、".join(artifact_names)
            
            prompt = f"""你是一位专业的中国古代文物识别专家。请分析这张图片中的文物，并告诉我：
1. 这是什么文物？（如：{artifact_list}等）
2. 你的识别置信度（0.0-1.0之间的数值）

只需简单回答：文物名称，置信度。例如：
青铜器，0.95"""
            
            messages = [
                {
                    'role': 'user',
                    'content': [
                        {"type": "text", "text": prompt},
                        {
                            "type": "image_url",
                            "image_url": {"url": f"data:image/jpeg;base64,{base64_image}"}
                        }
                    ]
                }
            ]
            
            completion = self.client.chat.completions.create(
                model=self.models["vision"],
                messages=messages,
                temperature=0.1,
            )
            
            response = completion.choices[0].message.content
            
            artifact_name = "未知文物"
            confidence = 0.5
            
            try:
                response = response.strip().replace('，', ',').replace('：', ':')
                
                if ',' in response:
                    parts = response.split(',', 1)
                    artifact_name = parts[0].strip()
                    conf_matches = re.findall(r'0\.\d+', parts[1])
                    if conf_matches:
                        confidence = float(conf_matches[0])
                else:
                    artifact_name = response.strip()
            except:
                pass
            
            return artifact_name, confidence
            
        except Exception as e:
            print(f"文物识别失败: {str(e)}")
            return "未知文物", 0.0
    
    def generate_introduction(self, artifact_name: str, context: str, kg_info: str) -> str:
        if not self.client:
            return "无法生成介绍，请检查API配置"
        
        prompt = f"""你是一位专业的博物馆讲解员，请为"{artifact_name}"生成一段生动有趣的介绍。

参考资料：
{context}

{kg_info}

请从以下几个方面进行介绍：
1. 历史背景：这件文物产生的时代背景
2. 艺术特点：这件文物的艺术价值和特色
3. 文化价值：这件文物在中国文化中的地位和意义
4. 重要意义：这件文物对后世的影响

重要：
- 请用通俗易懂、生动有趣的语言进行讲解
- 不要使用Markdown格式（如###、**、*等符号）
- 直接输出纯文本内容，使用自然段落分隔"""
        
        try:
            completion = self.client.chat.completions.create(
                model=self.models["text"],
                messages=[{"role": "user", "content": prompt}],
                temperature=0.7,
            )
            content = completion.choices[0].message.content
            return self._clean_markdown(content)
        except Exception as e:
            return f"生成介绍失败: {str(e)}"
    
    def answer_question(self, question: str, context: str, kg_info: str) -> str:
        if not self.client:
            return "无法回答问题，请检查API配置"
        
        prompt = f"""你是一位专业的博物馆文物专家，请根据以下参考资料回答用户的问题。

参考资料：
{context}

{kg_info}

用户问题：{question}

请给出准确、专业且易于理解的回答。

重要：
- 不要使用Markdown格式（如###、**、*等符号）
- 直接输出纯文本内容
- 如果参考资料中没有相关信息，请根据你的专业知识回答，但要说明这是基于一般性知识的回答"""
        
        try:
            completion = self.client.chat.completions.create(
                model=self.models["text"],
                messages=[{"role": "user", "content": prompt}],
                temperature=0.7,
            )
            content = completion.choices[0].message.content
            return self._clean_markdown(content)
        except Exception as e:
            return f"回答问题失败: {str(e)}"
