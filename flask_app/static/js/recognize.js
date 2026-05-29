document.addEventListener('DOMContentLoaded', function() {
    initImageUpload();
});

function initImageUpload() {
    const uploadBox = document.getElementById('uploadBox');
    const imageInput = document.getElementById('imageInput');
    const imagePreview = document.getElementById('imagePreview');
    const previewImg = document.getElementById('previewImg');
    const recognizeBtn = document.getElementById('recognizeBtn');
    
    uploadBox.addEventListener('click', () => {
        imageInput.click();
    });
    
    uploadBox.addEventListener('dragover', (e) => {
        e.preventDefault();
        uploadBox.style.background = 'rgba(210, 105, 30, 0.2)';
    });
    
    uploadBox.addEventListener('dragleave', () => {
        uploadBox.style.background = '';
    });
    
    uploadBox.addEventListener('drop', (e) => {
        e.preventDefault();
        uploadBox.style.background = '';
        const files = e.dataTransfer.files;
        if (files.length > 0) {
            handleImageSelect(files[0]);
        }
    });
    
    imageInput.addEventListener('change', (e) => {
        if (e.target.files.length > 0) {
            handleImageSelect(e.target.files[0]);
        }
    });
    
    recognizeBtn.addEventListener('click', () => {
        recognizeImage();
    });
}

function handleImageSelect(file) {
    if (!file.type.startsWith('image/')) {
        showNotification('请选择图片文件', 'error');
        return;
    }
    
    const reader = new FileReader();
    reader.onload = (e) => {
        document.getElementById('previewImg').src = e.target.result;
        document.getElementById('uploadBox').style.display = 'none';
        document.getElementById('imagePreview').style.display = 'block';
        document.getElementById('resultArea').style.display = 'none';
    };
    reader.readAsDataURL(file);
    
    window.currentImageFile = file;
}

async function recognizeImage() {
    if (!window.currentImageFile) {
        showNotification('请先上传图片', 'error');
        return;
    }
    
    showLoading();
    
    const formData = new FormData();
    formData.append('image', window.currentImageFile);
    
    try {
        const response = await fetch('/api/upload', {
            method: 'POST',
            body: formData
        });
        
        const data = await response.json();
        
        if (data.success) {
            displayRecognitionResult(data.data);
            await generateIntroduction(data.data.artifact_name);
        } else {
            showNotification(data.message, 'error');
        }
    } catch (error) {
        showNotification('识别失败: ' + error.message, 'error');
    } finally {
        hideLoading();
    }
}

function displayRecognitionResult(data) {
    document.getElementById('artifactName').textContent = data.artifact_name;
    document.getElementById('confidence').textContent = (data.confidence * 100).toFixed(1) + '%';
    document.getElementById('resultArea').style.display = 'flex';
}

async function generateIntroduction(artifactName) {
    document.getElementById('introduction').innerHTML = '<i class="fas fa-spinner fa-spin"></i> 正在生成讲解...';
    
    try {
        const response = await fetch('/api/introduction', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ artifact_name: artifactName })
        });
        
        const data = await response.json();
        
        if (data.success) {
            document.getElementById('introduction').innerHTML = data.data.introduction.replace(/\n/g, '<br>');
            
            console.log('Calling visualizeKnowledgeGraph for:', artifactName);
            visualizeKnowledgeGraph(artifactName);
        } else {
            document.getElementById('introduction').innerHTML = '生成讲解失败';
        }
    } catch (error) {
        document.getElementById('introduction').innerHTML = '生成讲解失败: ' + error.message;
    }
}

async function visualizeKnowledgeGraph(artifactName) {
    try {
        const response = await fetch(`/api/knowledge-graph?artifact_name=${encodeURIComponent(artifactName)}`);
        const data = await response.json();
        
        console.log('Knowledge graph data:', data);
        
        if (data.success) {
            if (!window.drawKnowledgeGraph) {
                console.error('drawKnowledgeGraph function not found');
                return;
            }
            
            const canvas = document.getElementById('kgCanvas');
            if (!canvas) {
                console.error('Canvas element not found');
                return;
            }
            
            setTimeout(() => {
                try {
                    window.drawKnowledgeGraph('kgCanvas', data.data);
                    console.log('Knowledge graph drawn successfully');
                } catch (err) {
                    console.error('Error drawing knowledge graph:', err);
                    const container = canvas.parentElement;
                    if (container) {
                        container.innerHTML = '<p style="text-align:center; color:#999; padding:50px;">知识图谱加载失败</p>';
                    }
                }
            }, 100);
        } else {
            console.error('Failed to fetch knowledge graph data:', data.message);
        }
    } catch (error) {
        console.error('知识图谱可视化失败:', error);
        const canvas = document.getElementById('kgCanvas');
        if (canvas && canvas.parentElement) {
            canvas.parentElement.innerHTML = '<p style="text-align:center; color:#999; padding:50px;">知识图谱加载失败</p>';
        }
    }
}
