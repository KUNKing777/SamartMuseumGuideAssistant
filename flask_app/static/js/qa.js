document.addEventListener('DOMContentLoaded', function() {
    initQA();
    loadArtifacts();
});

function initQA() {
    const sendBtn = document.getElementById('sendBtn');
    const questionInput = document.getElementById('questionInput');
    const quickQuestionBtns = document.querySelectorAll('.quick-question-btn');
    
    sendBtn.addEventListener('click', () => {
        const question = questionInput.value.trim();
        if (question) {
            askQuestion(question);
            questionInput.value = '';
        }
    });
    
    questionInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            const question = questionInput.value.trim();
            if (question) {
                askQuestion(question);
                questionInput.value = '';
            }
        }
    });
    
    quickQuestionBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const question = btn.getAttribute('data-question');
            askQuestion(question);
        });
    });
}

async function loadArtifacts() {
    try {
        const response = await fetch('/api/artifacts');
        const data = await response.json();
        
        if (data.success) {
            const select = document.getElementById('artifactSelect');
            data.data.forEach(artifact => {
                const option = document.createElement('option');
                option.value = artifact.name;
                option.textContent = artifact.name;
                select.appendChild(option);
            });
        }
    } catch (error) {
        console.error('加载文物列表失败:', error);
    }
}

async function askQuestion(question) {
    const chatContainer = document.getElementById('chatContainer');
    const artifactName = document.getElementById('artifactSelect').value;
    
    const welcomeMsg = chatContainer.querySelector('.chat-welcome');
    if (welcomeMsg) {
        welcomeMsg.remove();
    }
    
    addMessage(question, 'user');
    
    const loadingMsg = addMessage('<i class="fas fa-spinner fa-spin"></i> 思考中...', 'assistant');
    
    try {
        const response = await fetch('/api/qa', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                question: question,
                artifact_name: artifactName || null
            })
        });
        
        const data = await response.json();
        
        loadingMsg.remove();
        
        if (data.success) {
            addMessage(data.data.answer, 'assistant');
        } else {
            addMessage('抱歉，回答问题时出现错误。', 'assistant');
        }
    } catch (error) {
        loadingMsg.remove();
        addMessage('抱歉，网络连接出现问题。', 'assistant');
    }
}

function addMessage(content, type) {
    const chatContainer = document.getElementById('chatContainer');
    const messageDiv = document.createElement('div');
    messageDiv.className = `chat-message ${type}`;
    
    const bubbleDiv = document.createElement('div');
    bubbleDiv.className = 'message-bubble';
    bubbleDiv.innerHTML = content.replace(/\n/g, '<br>');
    
    messageDiv.appendChild(bubbleDiv);
    chatContainer.appendChild(messageDiv);
    
    chatContainer.scrollTop = chatContainer.scrollHeight;
    
    return messageDiv;
}
