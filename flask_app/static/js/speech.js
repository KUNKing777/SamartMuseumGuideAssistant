// 语音朗读功能
let speechSynthesis = window.speechSynthesis;
let currentUtterance = null;
let isSpeaking = false;
let audioElement = null;
let useBaiduTTS = true; // 使用百度TTS（更拟人的语音）

// 初始化语音
function initSpeech() {
    if (useBaiduTTS) {
        return true; // 百度TTS通过API调用，总是可用
    }
    
    if (!('speechSynthesis' in window)) {
        console.warn('浏览器不支持语音合成');
        return false;
    }
    return true;
}

// 切换语音播报
function toggleSpeech() {
    if (!initSpeech()) {
        showNotification('您的浏览器不支持语音播报功能', 'error');
        return;
    }
    
    const introText = document.getElementById('introduction').textContent;
    
    if (!introText || introText === '加载中...') {
        showNotification('暂无内容可播报', 'error');
        return;
    }
    
    // 获取文物名称（用于缓存）
    const artifactNameElement = document.getElementById('recognizedArtifact');
    const artifactName = artifactNameElement ? artifactNameElement.textContent.replace('识别结果：', '').trim() : null;
    
    if (isSpeaking) {
        pauseSpeech();
    } else {
        startSpeech(introText, artifactName);
    }
}

// 开始语音播报
function startSpeech(text, artifactName = null) {
    if (useBaiduTTS) {
        startBaiduSpeech(text, artifactName);
        return;
    }
    
    // 停止之前的播报
    if (currentUtterance) {
        speechSynthesis.cancel();
    }
    
    currentUtterance = new SpeechSynthesisUtterance(text);
    
    // 设置语音参数
    currentUtterance.lang = 'zh-CN';  // 中文
    currentUtterance.rate = 1.0;      // 语速（0.1-10）
    currentUtterance.pitch = 1.0;     // 音调（0-2）
    currentUtterance.volume = 1.0;    // 音量（0-1）
    
    // 尝试使用中文语音
    const voices = speechSynthesis.getVoices();
    const chineseVoice = voices.find(voice => 
        voice.lang.includes('zh') || voice.lang.includes('CN')
    );
    if (chineseVoice) {
        currentUtterance.voice = chineseVoice;
    }
    
    // 事件监听
    currentUtterance.onstart = () => {
        isSpeaking = true;
        updateSpeechUI(true);
        console.log('开始播报');
    };
    
    currentUtterance.onend = () => {
        isSpeaking = false;
        updateSpeechUI(false);
        console.log('播报结束');
    };
    
    currentUtterance.onerror = (event) => {
        console.error('播报错误:', event);
        isSpeaking = false;
        updateSpeechUI(false);
        showNotification('语音播报失败', 'error');
    };
    
    // 开始播报
    speechSynthesis.speak(currentUtterance);
    showNotification('开始语音播报', 'success');
}

// 暂停/继续播报
function pauseSpeech() {
    if (speechSynthesis.speaking) {
        if (speechSynthesis.paused) {
            speechSynthesis.resume();
            showNotification('继续播报', 'success');
        } else {
            speechSynthesis.pause();
            showNotification('暂停播报', 'info');
        }
    }
}

// 停止播报
function stopSpeech() {
    if (audioElement) {
        audioElement.pause();
        audioElement.currentTime = 0;
        audioElement = null;
    }
    
    if (speechSynthesis.speaking) {
        speechSynthesis.cancel();
    }
    
    isSpeaking = false;
    updateSpeechUI(false);
    showNotification('已停止播报', 'info');
}

// 百度AI语音合成
async function startBaiduSpeech(text, artifactName = null) {
    try {
        showNotification('正在生成语音...', 'info');
        
        const response = await fetch('/api/tts', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ 
                text: text,
                artifact_name: artifactName,  // 关键：传入文物名称以启用缓存
                voice: 'DuXiaoYao',  // 度遥遥（情感男声，适合讲解）
                speed: 5,            // 语速（0-15，5为正常）
                pitch: 5,            // 音调（0-15，5为正常）
                volume: 9            // 音量（0-15，9为较大）
            })
        });
        
        if (!response.ok) {
            throw new Error('语音合成失败');
        }
        
        const data = await response.json();
        
        if (data.success && data.data.audio_url) {
            showNotification('语音生成成功', 'success');
            playAudio(data.data.audio_url);
        } else {
            // 降级到浏览器TTS
            console.warn('百度TTS失败，使用浏览器TTS');
            useBaiduTTS = false;
            startBrowserSpeech(text);
        }
    } catch (error) {
        console.error('百度TTS错误:', error);
        // 降级到浏览器TTS
        useBaiduTTS = false;
        startBrowserSpeech(text);
    }
}

// 播放音频
function playAudio(audioUrl) {
    if (audioElement) {
        audioElement.pause();
    }
    
    audioElement = new Audio(audioUrl);
    
    audioElement.onplay = () => {
        isSpeaking = true;
        updateSpeechUI(true);
        showNotification('开始语音播报', 'success');
    };
    
    audioElement.onended = () => {
        isSpeaking = false;
        updateSpeechUI(false);
        audioElement = null;
    };
    
    audioElement.onerror = () => {
        isSpeaking = false;
        updateSpeechUI(false);
        showNotification('音频播放失败', 'error');
        audioElement = null;
    };
    
    audioElement.play();
}

// 浏览器原生TTS（降级方案）
function startBrowserSpeech(text) {
    if (currentUtterance) {
        speechSynthesis.cancel();
    }
    
    currentUtterance = new SpeechSynthesisUtterance(text);
    currentUtterance.lang = 'zh-CN';
    currentUtterance.rate = 0.9;  // 略慢一些，更清晰
    currentUtterance.pitch = 1.1; // 略高一些，更有亲和力
    currentUtterance.volume = 1.0;
    
    // 等待语音加载
    if (speechSynthesis.getVoices().length === 0) {
        speechSynthesis.addEventListener('voiceschanged', () => {
            setVoice(currentUtterance);
        }, { once: true });
    } else {
        setVoice(currentUtterance);
    }
    
    function setVoice(utterance) {
        const voices = speechSynthesis.getVoices();
        
        // 优先选择更好的中文语音
        const preferredVoices = [
            'Microsoft Huihui',     // Windows 中文女声
            'Microsoft Kangkang',   // Windows 中文男声
            'Google 普通话（中国大陆）',
            'Ting-Ting',           // macOS 中文女声
            'Sin-Ji',              // macOS 中文女声
        ];
        
        for (const preferred of preferredVoices) {
            const voice = voices.find(v => v.name.includes(preferred));
            if (voice) {
                utterance.voice = voice;
                console.log('使用语音:', voice.name);
                return;
            }
        }
        
        // 如果没有找到优先语音，选择任意中文语音
        const chineseVoice = voices.find(voice => 
            voice.lang.includes('zh') || voice.lang.includes('CN')
        );
        if (chineseVoice) {
            utterance.voice = chineseVoice;
            console.log('使用语音:', chineseVoice.name);
        }
    }
    
    currentUtterance.onstart = () => {
        isSpeaking = true;
        updateSpeechUI(true);
    };
    
    currentUtterance.onend = () => {
        isSpeaking = false;
        updateSpeechUI(false);
    };
    
    currentUtterance.onerror = () => {
        isSpeaking = false;
        updateSpeechUI(false);
        showNotification('语音播报失败', 'error');
    };
    
    speechSynthesis.speak(currentUtterance);
    showNotification('开始语音播报', 'success');
}

// 更新UI状态
function updateSpeechUI(speaking) {
    const speechBtn = document.getElementById('speechBtn');
    const stopBtn = document.getElementById('stopSpeechBtn');
    
    if (!speechBtn || !stopBtn) return;
    
    if (speaking) {
        speechBtn.classList.add('speaking');
        speechBtn.innerHTML = '<i class="fas fa-pause"></i>';
        speechBtn.title = '暂停播报';
        stopBtn.style.display = 'flex';
    } else {
        speechBtn.classList.remove('speaking');
        speechBtn.innerHTML = '<i class="fas fa-volume-up"></i>';
        speechBtn.title = '语音播报';
        stopBtn.style.display = 'none';
    }
}

// 页面卸载时停止播报
window.addEventListener('beforeunload', () => {
    if (speechSynthesis.speaking) {
        speechSynthesis.cancel();
    }
});

// 切换section时停止播报
document.addEventListener('sectionChange', () => {
    if (speechSynthesis.speaking) {
        speechSynthesis.cancel();
        isSpeaking = false;
        updateSpeechUI(false);
    }
});

console.log('语音朗读功能已加载');
