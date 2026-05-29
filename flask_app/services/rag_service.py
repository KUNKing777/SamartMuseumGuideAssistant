import os
import json
import numpy as np
import jieba
import faiss
from typing import List, Dict, Optional

class RAGService:
    def __init__(self, vector_db_path: str):
        self.vector_db_path = vector_db_path
        self.index = None
        self.documents = []
        self.embedding_model = None
        self.load_vector_db()
    
    def load_embedding_model(self):
        try:
            from paddlenlp.embeddings import TokenEmbedding
            self.embedding_model = TokenEmbedding("w2v.baidu_encyclopedia.target.word-word.dim300")
            return True
        except Exception as e:
            print(f"加载词嵌入模型失败: {str(e)}")
            return False
    
    def embed_text(self, text: str) -> np.ndarray:
        if self.embedding_model is None:
            self.load_embedding_model()
        
        if self.embedding_model is None:
            return np.random.randn(300).astype('float32')
        
        try:
            words = list(jieba.cut(text))
            word_embeddings = self.embedding_model.search(words)
            
            if len(word_embeddings) > 0:
                return np.mean(word_embeddings, axis=0).astype('float32')
            else:
                return np.zeros(300).astype('float32')
        except Exception as e:
            return np.zeros(300).astype('float32')
    
    def load_vector_db(self):
        index_file = os.path.join(self.vector_db_path, "faiss.index")
        docs_file = os.path.join(self.vector_db_path, "documents.json")
        
        if os.path.exists(index_file) and os.path.exists(docs_file):
            try:
                self.index = faiss.read_index(index_file)
                with open(docs_file, 'r', encoding='utf-8') as f:
                    self.documents = json.load(f)
                return True
            except Exception as e:
                print(f"加载向量数据库失败: {str(e)}")
        return False
    
    def build_vector_db(self, documents: List[Dict]):
        if not self.embedding_model:
            self.load_embedding_model()
        
        embeddings = []
        for doc in documents:
            vector = self.embed_text(doc["content"])
            if vector is not None and vector.size > 0:
                embeddings.append(vector)
        
        if not embeddings:
            return False
        
        embeddings_np = np.array(embeddings).astype('float32')
        
        if len(embeddings_np.shape) < 2:
            if embeddings_np.size > 0:
                embeddings_np = embeddings_np.reshape(1, -1)
            else:
                return False
        
        dimension = embeddings_np.shape[1]
        self.index = faiss.IndexFlatL2(dimension)
        self.index.add(embeddings_np)
        self.documents = documents
        
        os.makedirs(self.vector_db_path, exist_ok=True)
        faiss.write_index(self.index, os.path.join(self.vector_db_path, "faiss.index"))
        with open(os.path.join(self.vector_db_path, "documents.json"), 'w', encoding='utf-8') as f:
            json.dump(documents, f, ensure_ascii=False, indent=2)
        
        return True
    
    def search_similar_docs(self, query: str, top_k: int = 3) -> List[Dict]:
        if self.index is None or not self.documents:
            return []
        
        try:
            query_embedding = self.embed_text(query)
            query_embedding = np.array([query_embedding]).astype('float32')
            distances, indices = self.index.search(query_embedding, top_k)
            
            results = []
            for i, idx in enumerate(indices[0]):
                if idx != -1 and idx < len(self.documents):
                    similarity = 1.0 / (1.0 + float(distances[0][i]))
                    results.append({
                        "content": self.documents[idx]["content"],
                        "metadata": self.documents[idx]["metadata"],
                        "score": similarity
                    })
            
            return results
        except Exception as e:
            print(f"搜索失败: {str(e)}")
            return []
