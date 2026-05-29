import json
from typing import Dict, List, Optional

class KnowledgeGraphService:
    def __init__(self, kg_path: str):
        self.kg_path = kg_path
        self.kg_data = None
        self.load_kg()
    
    def load_kg(self):
        try:
            with open(self.kg_path, 'r', encoding='utf-8') as f:
                self.kg_data = json.load(f)
            return True
        except Exception as e:
            print(f"加载知识图谱失败: {str(e)}")
            return False
    
    def get_artifact_relations(self, artifact_name: str) -> List[Dict]:
        if not self.kg_data:
            return []
        
        try:
            artifact_id = None
            for node in self.kg_data['nodes']:
                if node['name'] == artifact_name and node['type'] == 'artifact':
                    artifact_id = node['id']
                    break
            
            if not artifact_id:
                return []
            
            relations = []
            for edge in self.kg_data['edges']:
                if edge['source'] == artifact_id:
                    target_node = next((node for node in self.kg_data['nodes'] if node['id'] == edge['target']), None)
                    if target_node:
                        relations.append({
                            "relation": edge['type'],
                            "entity": target_node['name'],
                            "type": target_node['type'],
                            "details": edge.get('properties', {})
                        })
                elif edge['target'] == artifact_id:
                    source_node = next((node for node in self.kg_data['nodes'] if node['id'] == edge['source']), None)
                    if source_node:
                        relations.append({
                            "relation": edge['type'],
                            "entity": source_node['name'],
                            "type": source_node['type'],
                            "details": edge.get('properties', {})
                        })
            
            return relations
        except Exception as e:
            print(f"获取关系失败: {str(e)}")
            return []
    
    def format_kg_info(self, relations: List[Dict]) -> str:
        if not relations:
            return ""
        
        try:
            formatted_info = "📚 知识图谱补充信息：\n\n"
            
            type_groups = {}
            for rel in relations:
                entity_type = rel['type']
                if entity_type not in type_groups:
                    type_groups[entity_type] = []
                type_groups[entity_type].append(rel)
            
            type_name_map = {
                'artifact': '相关文物',
                'person': '相关人物',
                'era': '历史时期',
                'collection': '收藏/出土地点',
                'category': '文物类别'
            }
            
            relation_name_map = {
                "created_in": "创作/制作于",
                "belongs_to": "属于",
                "housed_in": "收藏于",
                "created_by": "创作者",
                "associated_with": "相关于",
                "found_in": "发现于",
                "owned_by": "拥有者",
                "collected_by": "收藏于",
                "flourished_in": "繁荣于"
            }
            
            priority_types = ['era', 'person', 'collection', 'category']
            for entity_type in priority_types:
                if entity_type in type_groups:
                    type_name = type_name_map.get(entity_type, entity_type)
                    formatted_info += f"- **{type_name}**: "
                    
                    entity_relations = []
                    for r in type_groups[entity_type]:
                        relation_name = relation_name_map.get(r['relation'], r['relation'])
                        entity_relations.append(f"{r['entity']} ({relation_name})")
                    
                    formatted_info += "、".join(entity_relations) + "\n"
            
            return formatted_info
        except Exception as e:
            print(f"格式化失败: {str(e)}")
            return ""
    
    def get_all_artifacts(self) -> List[str]:
        if not self.kg_data:
            return []
        return [node['name'] for node in self.kg_data['nodes'] if node['type'] == 'artifact']
    
    def get_timeline_data(self, artifact_name: Optional[str] = None, ai_client=None) -> Dict:
        if not self.kg_data:
            return {}
        
        eras = [node for node in self.kg_data['nodes'] if node['type'] == 'era']
        artifacts = [node for node in self.kg_data['nodes'] if node['type'] == 'artifact']
        edges = self.kg_data['edges']
        
        if artifact_name:
            artifact_node = next((a for a in artifacts if a['name'] == artifact_name), None)
            
            if not artifact_node and ai_client:
                print(f'文物 "{artifact_name}" 不在数据库中，使用AI分析创建时间线')
                ai_timeline = self._create_timeline_with_ai(artifact_name, ai_client, eras)
                if ai_timeline:
                    return ai_timeline
        
        timeline_data = {
            'eras': eras,
            'artifacts': artifacts,
            'edges': edges
        }
        
        return timeline_data
    
    def get_graph_data(self, artifact_name: Optional[str] = None, ai_client=None) -> Dict:
        if not self.kg_data:
            return {'nodes': [], 'edges': []}
        
        if not artifact_name:
            return self.kg_data
        
        artifact_id = None
        artifact_node = None
        for node in self.kg_data['nodes']:
            if node['name'] == artifact_name and node['type'] == 'artifact':
                artifact_id = node['id']
                artifact_node = node
                break
        
        if not artifact_id:
            print(f'文物 "{artifact_name}" 不在知识图谱中，使用AI分析创建节点')
            return self._create_basic_graph(artifact_name, ai_client)
        
        related_node_ids = {artifact_id}
        related_edges = []
        
        for edge in self.kg_data['edges']:
            if edge['source'] == artifact_id:
                related_node_ids.add(edge['target'])
                related_edges.append(edge)
            elif edge['target'] == artifact_id:
                related_node_ids.add(edge['source'])
                related_edges.append(edge)
        
        related_nodes = [node for node in self.kg_data['nodes'] if node['id'] in related_node_ids]
        
        return {
            'nodes': related_nodes,
            'edges': related_edges
        }
    
    def _create_basic_graph(self, artifact_name: str, ai_client=None) -> Dict:
        """为未知文物创建基本的知识图谱节点，使用AI辅助分析"""
        import hashlib
        artifact_id = 'unknown_' + hashlib.md5(artifact_name.encode()).hexdigest()[:8]
        
        nodes = [
            {
                'id': artifact_id,
                'name': artifact_name,
                'type': 'artifact',
                'properties': {'status': 'unknown'}
            }
        ]
        
        edges = []
        
        if ai_client:
            try:
                ai_info = self._analyze_artifact_with_ai(artifact_name, ai_client)
                if ai_info:
                    return self._build_graph_from_ai_analysis(artifact_id, artifact_name, ai_info)
            except Exception as e:
                print(f'AI分析失败: {str(e)}，使用默认规则')
        
        if '青铜' in artifact_name or '鼎' in artifact_name or '尊' in artifact_name:
            era_node = {'id': 'temp_era_1', 'name': '商周时期', 'type': 'era', 'start_year': -1600, 'end_year': -256}
            cat_node = {'id': 'temp_cat_1', 'name': '青铜器', 'type': 'category'}
            nodes.extend([era_node, cat_node])
            edges.append({'source': artifact_id, 'target': 'temp_era_1', 'type': 'created_in'})
            edges.append({'source': artifact_id, 'target': 'temp_cat_1', 'type': 'belongs_to'})
        elif '俱' in artifact_name or '陶' in artifact_name:
            era_node = {'id': 'temp_era_2', 'name': '秦汉时期', 'type': 'era', 'start_year': -221, 'end_year': 220}
            cat_node = {'id': 'temp_cat_2', 'name': '陶俱', 'type': 'category'}
            nodes.extend([era_node, cat_node])
            edges.append({'source': artifact_id, 'target': 'temp_era_2', 'type': 'created_in'})
            edges.append({'source': artifact_id, 'target': 'temp_cat_2', 'type': 'belongs_to'})
        elif '壁画' in artifact_name or '敦煌' in artifact_name:
            era_node = {'id': 'temp_era_3', 'name': '唐宋时期', 'type': 'era', 'start_year': 618, 'end_year': 1279}
            cat_node = {'id': 'temp_cat_3', 'name': '壁画', 'type': 'category'}
            nodes.extend([era_node, cat_node])
            edges.append({'source': artifact_id, 'target': 'temp_era_3', 'type': 'created_in'})
            edges.append({'source': artifact_id, 'target': 'temp_cat_3', 'type': 'belongs_to'})
        else:
            cat_node = {'id': 'temp_cat_0', 'name': '未分类文物', 'type': 'category'}
            nodes.append(cat_node)
            edges.append({'source': artifact_id, 'target': 'temp_cat_0', 'type': 'belongs_to'})
        
        coll_node = {'id': 'temp_coll_1', 'name': '中国国家博物馆', 'type': 'collection', 'location': '北京'}
        nodes.append(coll_node)
        edges.append({'source': artifact_id, 'target': 'temp_coll_1', 'type': 'collected_by'})
        
        return {
            'nodes': nodes,
            'edges': edges
        }
    
    def _analyze_artifact_with_ai(self, artifact_name: str, ai_client) -> Optional[Dict]:
        """使用AI分析文物属性"""
        try:
            prompt = f"""你是一位专业的中国文物专家。请分析文物「{artifact_name}」的以下信息：

1. 所属朝代（如：商朝、周朝、秦朝等）
2. 文物类别（如：青铜器、陶俱、壁画等）
3. 相关人物（如果有）
4. 收藏地点（如果知道）

请以JSON格式回答，例如：
{{
    "era": "商朝",
    "era_years": [-1600, -1046],
    "category": "青铜器",
    "person": "秦始皇",
    "collection": "中国国家博物馆"
}}

如果信息不确定，请留空。只返回JSON，不要其他解释。"""
            
            response = ai_client.chat.completions.create(
                model="ernie-4.5-turbo-128k",
                messages=[{"role": "user", "content": prompt}],
                temperature=0.1
            )
            
            content = response.choices[0].message.content.strip()
            
            import re
            import json
            json_match = re.search(r'\{[^{}]*\}', content)
            if json_match:
                ai_info = json.loads(json_match.group())
                print(f'AI分析结果: {ai_info}')
                return ai_info
            
            return None
        except Exception as e:
            print(f'AI分析异常: {str(e)}')
            return None
    
    def _build_graph_from_ai_analysis(self, artifact_id: str, artifact_name: str, ai_info: Dict) -> Dict:
        """根据AI分析结果构建知识图谱"""
        import hashlib
        
        nodes = [
            {
                'id': artifact_id,
                'name': artifact_name,
                'type': 'artifact',
                'properties': {'status': 'ai_generated'}
            }
        ]
        
        edges = []
        
        if ai_info.get('era'):
            era_id = 'ai_era_' + hashlib.md5(ai_info['era'].encode()).hexdigest()[:8]
            era_years = ai_info.get('era_years', [0, 0])
            era_node = {
                'id': era_id,
                'name': ai_info['era'],
                'type': 'era',
                'start_year': era_years[0] if len(era_years) > 0 else 0,
                'end_year': era_years[1] if len(era_years) > 1 else 0
            }
            nodes.append(era_node)
            edges.append({'source': artifact_id, 'target': era_id, 'type': 'created_in'})
        
        if ai_info.get('category'):
            cat_id = 'ai_cat_' + hashlib.md5(ai_info['category'].encode()).hexdigest()[:8]
            cat_node = {
                'id': cat_id,
                'name': ai_info['category'],
                'type': 'category'
            }
            nodes.append(cat_node)
            edges.append({'source': artifact_id, 'target': cat_id, 'type': 'belongs_to'})
        
        if ai_info.get('person'):
            person_id = 'ai_person_' + hashlib.md5(ai_info['person'].encode()).hexdigest()[:8]
            person_node = {
                'id': person_id,
                'name': ai_info['person'],
                'type': 'person'
            }
            nodes.append(person_node)
            edges.append({'source': artifact_id, 'target': person_id, 'type': 'associated_with'})
        
        if ai_info.get('collection'):
            coll_id = 'ai_coll_' + hashlib.md5(ai_info['collection'].encode()).hexdigest()[:8]
            coll_node = {
                'id': coll_id,
                'name': ai_info['collection'],
                'type': 'collection'
            }
            nodes.append(coll_node)
            edges.append({'source': artifact_id, 'target': coll_id, 'type': 'collected_by'})
        
        print(f'从 AI 分析生成了 {len(nodes)} 个节点和 {len(edges)} 条边')
        
        return {
            'nodes': nodes,
            'edges': edges
        }
    
    def _create_timeline_with_ai(self, artifact_name: str, ai_client, existing_eras: List[Dict]) -> Optional[Dict]:
        """使用AI为未知文物创建时间线"""
        try:
            prompt = f"""你是一位专业的中国文物专家。请分析文物「{artifact_name}」所属的历史朝代。

请以JSON格式回答，包含以下信息：
1. era_name: 朝代名称（如：商朝、周朝、秦朝等）
2. start_year: 起始年份（公元前用负数）
3. end_year: 结束年份
4. confidence: 置信度（0.0-1.0）
5. description: 简短描述

示例：
{{
    "era_name": "商朝",
    "start_year": -1600,
    "end_year": -1046,
    "confidence": 0.95,
    "description": "商朝是中国历史上的第二个朝代"
}}

只返回JSON，不要其他解释。"""
            
            response = ai_client.chat.completions.create(
                model="ernie-4.5-turbo-128k",
                messages=[{"role": "user", "content": prompt}],
                temperature=0.1
            )
            
            content = response.choices[0].message.content.strip()
            
            import re
            import json
            json_match = re.search(r'\{[^{}]*\}', content)
            if not json_match:
                print('AI响应中未找到JSON')
                return None
            
            ai_result = json.loads(json_match.group())
            print(f'AI分析时间线结果: {ai_result}')
            
            import hashlib
            artifact_id = 'timeline_' + hashlib.md5(artifact_name.encode()).hexdigest()[:8]
            era_id = 'ai_era_' + hashlib.md5(ai_result['era_name'].encode()).hexdigest()[:8]
            
            matching_era = next(
                (era for era in existing_eras if era['name'] == ai_result['era_name']),
                None
            )
            
            if matching_era:
                era_id = matching_era['id']
                era_node = matching_era
            else:
                era_node = {
                    'id': era_id,
                    'name': ai_result['era_name'],
                    'type': 'era',
                    'start_year': ai_result['start_year'],
                    'end_year': ai_result['end_year'],
                    'description': ai_result.get('description', '')
                }
            
            artifact_node = {
                'id': artifact_id,
                'name': artifact_name,
                'type': 'artifact',
                'properties': {
                    'ai_generated': True,
                    'confidence': ai_result.get('confidence', 0.8)
                }
            }
            
            edge = {
                'source': artifact_id,
                'target': era_id,
                'type': 'created_in'
            }
            
            all_eras = existing_eras if matching_era else existing_eras + [era_node]
            
            timeline_data = {
                'eras': all_eras,
                'artifacts': [artifact_node],
                'edges': [edge]
            }
            
            print(f'为文物 "{artifact_name}" 创建了AI时间线，朝代: {ai_result["era_name"]}')
            
            return timeline_data
            
        except Exception as e:
            print(f'AI创建时间线失败: {str(e)}')
            return None
