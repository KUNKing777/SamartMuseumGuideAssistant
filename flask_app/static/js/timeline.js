// 年份格式化函数：将整数年份转换为友好格式
function formatYear(year) {
    if (!year && year !== 0) return '';
    if (year < 0) {
        return `公元前${Math.abs(year)}年`;
    } else if (year > 0) {
        return `公元${year}年`;
    } else {
        return '公元元年';
    }
}

document.addEventListener('DOMContentLoaded', function() {
    initTimeline();
});

async function initTimeline() {
    await loadTimelineArtifacts();
    await loadTimelineData();
    
    // 响应式：窗口大小改变时重绘
    let resizeTimer;
    window.addEventListener('resize', () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => {
            const canvas = document.getElementById('timelineCanvas');
            if (canvas && canvas._lastData) {
                drawTimeline('timelineCanvas', canvas._lastData, canvas._lastHighlight);
            }
        }, 250);
    });
    
    document.getElementById('timelineArtifactSelect').addEventListener('change', (e) => {
        const artifactName = e.target.value;
        if (artifactName) {
            document.getElementById('customArtifactInput').value = '';
        }
        loadTimelineData(artifactName);
        loadFullKnowledgeGraph(artifactName);
    });
    
    document.getElementById('analyzeTimelineBtn').addEventListener('click', async () => {
        const customArtifact = document.getElementById('customArtifactInput').value.trim();
        if (!customArtifact) {
            showNotification('请输入文物名称', 'error');
            return;
        }
        
        document.getElementById('timelineArtifactSelect').value = '';
        
        showLoading();
        try {
            await loadTimelineData(customArtifact);
            await loadFullKnowledgeGraph(customArtifact);
            showNotification(`已为 "${customArtifact}" 生成AI时间线`, 'success');
        } catch (error) {
            showNotification('生成时间线失败: ' + error.message, 'error');
        } finally {
            hideLoading();
        }
    });
    
    document.getElementById('customArtifactInput').addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            document.getElementById('analyzeTimelineBtn').click();
        }
    });
}

async function loadTimelineArtifacts() {
    try {
        const response = await fetch('/api/artifacts');
        const data = await response.json();
        
        if (data.success) {
            const select = document.getElementById('timelineArtifactSelect');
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

async function loadTimelineData(highlightArtifact = null) {
    try {
        const url = highlightArtifact 
            ? `/api/timeline?artifact_name=${encodeURIComponent(highlightArtifact)}`
            : '/api/timeline';
        
        const response = await fetch(url);
        const data = await response.json();
        
        console.log('Timeline data:', data);
        
        if (data.success) {
            drawTimeline('timelineCanvas', data.data, highlightArtifact);
        } else {
            console.error('Timeline API error:', data.message);
            showNotification(data.message || '加载时间线失败', 'error');
        }
    } catch (error) {
        console.error('加载时间线数据失败:', error);
        showNotification('加载时间线失败', 'error');
    }
}

function drawTimeline(canvasId, data, highlightArtifact) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) {
        console.error('Timeline canvas not found');
        return;
    }
    
    // 保存数据以便响应式重绘
    canvas._lastData = data;
    canvas._lastHighlight = highlightArtifact;
    
    const ctx = canvas.getContext('2d');
    const container = canvas.parentElement;
    const containerWidth = container.clientWidth;
    
    // 响应式 Canvas 尺寸
    const isMobile = containerWidth < 768;
    const isTablet = containerWidth >= 768 && containerWidth < 1024;
    
    if (isMobile) {
        canvas.width = containerWidth - 20;
        canvas.height = 500;
    } else if (isTablet) {
        canvas.width = containerWidth - 30;
        canvas.height = 550;
    } else {
        canvas.width = Math.max(containerWidth - 40, 1200);
        canvas.height = 600;
    }
    
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    ctx.font = '14px "Noto Sans SC", "Source Han Sans SC", "Microsoft YaHei", sans-serif';
    
    const eras = data.eras || [];
    if (eras.length === 0) {
        ctx.fillStyle = '#999';
        ctx.font = '16px "Noto Sans SC", "Source Han Sans SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('暂无时间线数据', canvas.width / 2, canvas.height / 2);
        return;
    }
    
    eras.sort((a, b) => a.start_year - b.start_year);
    
    const minYear = Math.min(...eras.map(e => e.start_year));
    const maxYear = Math.max(...eras.map(e => e.end_year));
    const yearRange = maxYear - minYear;
    
    // 响应式布局参数
    const padding = isMobile ? 40 : (isTablet ? 80 : 120);
    const topPadding = isMobile ? 100 : 150;
    const timelineY = canvas.height / 2 + (isMobile ? 20 : 30);
    const barHeight = isMobile ? 60 : (isTablet ? 70 : 80);
    
    // 响应式标题字体
    const titleSize = isMobile ? 18 : (isTablet ? 22 : 28);
    const subtitleSize = isMobile ? 12 : (isTablet ? 14 : 18);
    
    // 绘制标题装饰
    ctx.fillStyle = '#8B4513';
    ctx.font = `bold ${titleSize}px "Noto Serif SC", "Source Han Serif SC", "Songti SC", serif`;
    ctx.textAlign = 'center';
    ctx.fillText('中国历史朝代演进', canvas.width / 2, isMobile ? 25 : 35);
    
    ctx.fillStyle = '#666';
    ctx.font = `${subtitleSize}px "Noto Sans SC", "Source Han Sans SC", "Microsoft YaHei", sans-serif`;
    const yearSpan = `${minYear < 0 ? '公元前' + Math.abs(minYear) : '公元' + minYear}年 - ${maxYear < 0 ? '公元前' + Math.abs(maxYear) : '公元' + maxYear}年`;
    ctx.fillText(yearSpan, canvas.width / 2, isMobile ? 45 : 65);
    
    drawTimeAxis(ctx, canvas, padding, timelineY, minYear, maxYear, yearRange);
    
    // 中国传统色系（莫兰迪色）- 体现历史厚重感
    const colors = [
        '#983634', // 殷红 - 商
        '#cc7832', // 赭石 - 周
        '#2c3e50', // 黛蓝 - 秦
        '#b03a2e', // 朱砂 - 汉
        '#d4a574', // 缃色 - 魏晋南北朝
        '#d7b365', // 盛世金 - 唐
        '#688e6e', // 柳绿 - 宋（青绿山水）
        '#4a4a4a', // 墨灰 - 元
        '#a64036', // 砖红 - 明
        '#c9a86a'  // 沉香 - 清
    ];
    
    const eraElements = [];
    
    eras.forEach((era, index) => {
        const startX = padding + ((era.start_year - minYear) / yearRange) * (canvas.width - 2 * padding);
        const endX = padding + ((era.end_year - minYear) / yearRange) * (canvas.width - 2 * padding);
        // 严格根据持续时间映射宽度，避免人为放大导致遮挡
        const actualWidth = endX - startX;
        const width = Math.max(actualWidth, 8); // 保证至少有一个可见宽度像素
        // 方块整体位于数轴正下方，留出一定间距
        const y = timelineY + 30;
        
        const color = colors[index % colors.length];
        
        // 主渐变背景
        const gradient = ctx.createLinearGradient(startX, y, startX, y + barHeight);
        gradient.addColorStop(0, adjustBrightness(color, 10));
        gradient.addColorStop(0.5, color);
        gradient.addColorStop(1, adjustBrightness(color, -25));
        
        ctx.fillStyle = gradient;
        ctx.shadowColor = 'rgba(0, 0, 0, 0.4)';
        ctx.shadowBlur = 12;
        ctx.shadowOffsetX = 3;
        ctx.shadowOffsetY = 3;
        
        roundRect(ctx, startX, y, width, barHeight, 10);
        ctx.fill();
        
        ctx.shadowColor = 'transparent';
        ctx.shadowBlur = 0;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 0;
        
        // 光泽效果
        const glossGradient = ctx.createLinearGradient(startX, y, startX, y + barHeight / 2);
        glossGradient.addColorStop(0, 'rgba(255, 255, 255, 0.3)');
        glossGradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = glossGradient;
        roundRect(ctx, startX, y, width, barHeight / 2, 10);
        ctx.fill();
        
        // 边框
        ctx.strokeStyle = adjustBrightness(color, -40);
        ctx.lineWidth = 3;
        roundRect(ctx, startX, y, width, barHeight, 10);
        ctx.stroke();
        
        // 内边框高光
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
        ctx.lineWidth = 1;
        roundRect(ctx, startX + 2, y + 2, width - 4, barHeight - 4, 8);
        ctx.stroke();
        
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 16px "Noto Sans SC", "Source Han Sans SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        
        const eraName = era.name || '未知';
        
        // 根据宽度调整文字显示（文字相对方块本身居中）
        ctx.fillStyle = '#FFFFFF';
        ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
        ctx.shadowBlur = 3;
        const midY = y + barHeight / 2;
        const shortName = eraName.replace('朝', '').replace('国', '');

        if (width > 120) {
            // 宽度足够，显示名称 + 年数，两行排版
            ctx.font = 'bold 16px "Noto Sans SC", "Source Han Sans SC", "Microsoft YaHei", sans-serif';
            ctx.fillText(shortName, startX + width / 2, midY);
        } else if (width > 70) {
            // 中等宽度，只显示简化名称，垂直居中
            ctx.font = 'bold 14px "Noto Sans SC", "Source Han Sans SC", "Microsoft YaHei", sans-serif';
            ctx.fillText(shortName, startX + width / 2, midY);
        } else {
            // 宽度很小，竖向显示简化名称，仍然以方块中心为原点
            ctx.font = 'bold 12px "Noto Sans SC", "Source Han Sans SC", "Microsoft YaHei", sans-serif';
            ctx.fillText(shortName, startX + width / 2, midY);
        }
        
        ctx.shadowColor = 'transparent';
        ctx.shadowBlur = 0;
        
        eraElements.push({
            era: era,
            x: startX,
            y: y,
            width: width,
            height: barHeight,
            color: color
        });
    });
    
    canvas._eraElements = eraElements;
    canvas._timelineData = { minYear, maxYear, yearRange, padding, timelineY, barHeight };
    
    if (highlightArtifact && data.artifacts && data.edges) {
        const artifact = data.artifacts.find(a => a.name === highlightArtifact);
        if (artifact) {
            const artifactEras = data.edges
                .filter(e => e.source === artifact.id && e.type === 'created_in')
                .map(e => data.eras.find(era => era.id === e.target))
                .filter(Boolean);
            
            artifactEras.forEach(era => {
                const midYear = (era.start_year + era.end_year) / 2;
                const x = padding + ((midYear - minYear) / yearRange) * (canvas.width - 2 * padding);
                
                ctx.shadowColor = 'rgba(231, 76, 60, 0.5)';
                ctx.shadowBlur = 15;
                
                ctx.fillStyle = '#E74C3C';
                ctx.beginPath();
                ctx.arc(x, timelineY - barHeight - 30, 12, 0, Math.PI * 2);
                ctx.fill();
                
                ctx.shadowColor = 'transparent';
                ctx.shadowBlur = 0;
                
                ctx.strokeStyle = '#FFFFFF';
                ctx.lineWidth = 3;
                ctx.beginPath();
                ctx.arc(x, timelineY - barHeight - 30, 12, 0, Math.PI * 2);
                ctx.stroke();
                
                ctx.fillStyle = '#E74C3C';
                ctx.strokeStyle = '#FFFFFF';
                ctx.lineWidth = 2;
                ctx.font = 'bold 14px "Noto Sans SC", "Source Han Sans SC", "Microsoft YaHei", sans-serif';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'bottom';
                
                ctx.strokeText(highlightArtifact, x, timelineY - barHeight - 45);
                ctx.fillText(highlightArtifact, x, timelineY - barHeight - 45);
                
                ctx.setLineDash([5, 5]);
                ctx.strokeStyle = '#E74C3C';
                ctx.lineWidth = 2;
                ctx.beginPath();
                // 从圆点底部开始，一直画到时间轴主轴线位置
                ctx.moveTo(x, timelineY - barHeight - 18);
                ctx.lineTo(x, timelineY);
                ctx.stroke();
                ctx.setLineDash([]);
            });
        }
    }
    
    // 保存一份静态快照，用于 hover 高亮和入场动画的重绘
    try {
        canvas._baseImage = ctx.getImageData(0, 0, canvas.width, canvas.height);
    } catch (e) {
        console.warn('获取时间线快照失败:', e);
        canvas._baseImage = null;
    }
    
    // 启动时间轴主线的入场动画
    startTimelineIntroAnimation(canvas);
    
    addTimelineInteraction(canvas, ctx);
}

function drawTimeAxis(ctx, canvas, padding, timelineY, minYear, maxYear, yearRange) {
    // 绘制背景装饰线
    ctx.strokeStyle = 'rgba(139, 69, 19, 0.1)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 5; i++) {
        const y = 50 + i * 100;
        ctx.beginPath();
        ctx.moveTo(padding, y);
        ctx.lineTo(canvas.width - padding, y);
        ctx.stroke();
    }
    
    // 主时间轴 - 渐变效果
    const gradient = ctx.createLinearGradient(padding, 0, canvas.width - padding, 0);
    gradient.addColorStop(0, '#8B4513');
    gradient.addColorStop(0.3, '#A0522D');
    gradient.addColorStop(0.5, '#CD853F');
    gradient.addColorStop(0.7, '#A0522D');
    gradient.addColorStop(1, '#8B4513');
    
    // 主轴线
    ctx.strokeStyle = gradient;
    ctx.lineWidth = 4;
    ctx.shadowColor = 'rgba(139, 69, 19, 0.3)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 2;
    ctx.beginPath();
    ctx.moveTo(padding, timelineY);
    ctx.lineTo(canvas.width - padding, timelineY);
    ctx.stroke();
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    
    // 左侧箭头
    ctx.fillStyle = '#8B4513';
    ctx.shadowColor = 'rgba(139, 69, 19, 0.4)';
    ctx.shadowBlur = 6;
    ctx.beginPath();
    ctx.moveTo(padding - 12, timelineY);
    ctx.lineTo(padding, timelineY - 6);
    ctx.lineTo(padding, timelineY + 6);
    ctx.closePath();
    ctx.fill();
    
    // 右侧箭头
    ctx.beginPath();
    ctx.moveTo(canvas.width - padding + 12, timelineY);
    ctx.lineTo(canvas.width - padding, timelineY - 6);
    ctx.lineTo(canvas.width - padding, timelineY + 6);
    ctx.closePath();
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    
    // 时间刻度
    const tickCount = 10;
    const tickStep = yearRange / tickCount;
    
    ctx.strokeStyle = '#8B4513';
    ctx.lineWidth = 2;
    ctx.fillStyle = '#555';
    ctx.font = 'bold 12px "Noto Sans SC", "Source Han Sans SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    
    for (let i = 0; i <= tickCount; i++) {
        const year = Math.round(minYear + tickStep * i);
        const x = padding + (i / tickCount) * (canvas.width - 2 * padding);
        
        // 刻度线
        ctx.beginPath();
        ctx.moveTo(x, timelineY - 8);
        ctx.lineTo(x, timelineY + 8);
        ctx.stroke();
        
        // 刻度圆点
        ctx.fillStyle = '#8B4513';
        ctx.beginPath();
        ctx.arc(x, timelineY, 4, 0, Math.PI * 2);
        ctx.fill();
        
        // 年份文字
        ctx.fillStyle = '#555';
        const yearText = year < 0 ? `公元前${Math.abs(year)}` : `公元${year}`;
        
        // 文字背景
        const textWidth = ctx.measureText(yearText).width;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
        ctx.fillRect(x - textWidth / 2 - 5, timelineY + 12, textWidth + 10, 20);
        
        ctx.fillStyle = '#555';
        ctx.fillText(yearText, x, timelineY + 15);
    }
}

function roundRect(ctx, x, y, width, height, radius) {
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + width - radius, y);
    ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
    ctx.lineTo(x + width, y + height - radius);
    ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
    ctx.lineTo(x + radius, y + height);
    ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
}

function adjustBrightness(color, percent) {
    const num = parseInt(color.replace('#', ''), 16);
    const amt = Math.round(2.55 * percent);
    const R = (num >> 16) + amt;
    const G = (num >> 8 & 0x00FF) + amt;
    const B = (num & 0x0000FF) + amt;
    return '#' + (
        0x1000000 +
        (R < 255 ? (R < 1 ? 0 : R) : 255) * 0x10000 +
        (G < 255 ? (G < 1 ? 0 : G) : 255) * 0x100 +
        (B < 255 ? (B < 1 ? 0 : B) : 255)
    ).toString(16).slice(1);
}

// 时间轴主线入场动画：从左到右缓慢点亮，营造历史流动感
function startTimelineIntroAnimation(canvas) {
    const meta = canvas._timelineData;
    if (!meta) return;
    
    const ctx = canvas.getContext('2d');
    const { padding, timelineY } = meta;
    const axisStartX = padding;
    const axisEndX = canvas.width - padding;
    const duration = 2500; // 2.5s 叙事节奏
    const startTime = performance.now();
    
    function step(now) {
        const t = Math.min(1, Math.max(0, (now - startTime) / duration));
        
        // 恢复静态快照，再叠加当前动画
        if (canvas._baseImage) {
            try {
                ctx.putImageData(canvas._baseImage, 0, 0);
            } catch (e) {}
        }
        
        const currentX = axisStartX + (axisEndX - axisStartX) * t;
        
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = 'rgba(205, 133, 63, 0.9)';
        ctx.lineWidth = 4;
        ctx.shadowColor = 'rgba(205, 133, 63, 0.8)';
        ctx.shadowBlur = 14;
        
        ctx.beginPath();
        ctx.moveTo(axisStartX, timelineY);
        ctx.lineTo(currentX, timelineY);
        ctx.stroke();
        
        // 末端流光点
        ctx.fillStyle = '#F4A460';
        ctx.beginPath();
        ctx.arc(currentX, timelineY, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        
        if (t < 1) {
            requestAnimationFrame(step);
        } else if (canvas._baseImage) {
            // 动画结束后恢复静态画面，避免残影
            try {
                ctx.putImageData(canvas._baseImage, 0, 0);
            } catch (e) {}
        }
    }
    
    requestAnimationFrame(step);
}

// 高亮某个朝代对应的时间轴段和方块边框
function highlightEraSegment(ctx, canvas, elem) {
    const meta = canvas._timelineData;
    if (!meta) return;
    const { timelineY } = meta;
    
    ctx.save();
    
    // 轴线上该朝代的一段加粗高亮
    ctx.strokeStyle = 'rgba(210, 105, 30, 0.9)';
    ctx.lineWidth = 5;
    ctx.shadowColor = 'rgba(210, 105, 30, 0.7)';
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.moveTo(elem.x, timelineY);
    ctx.lineTo(elem.x + elem.width, timelineY);
    ctx.stroke();
    
    // 中心圆点
    ctx.fillStyle = '#F4A460';
    ctx.beginPath();
    ctx.arc(elem.x + elem.width / 2, timelineY, 5, 0, Math.PI * 2);
    ctx.fill();
    
    // 朝代方块外围一圈淡色描边
    ctx.strokeStyle = 'rgba(255, 248, 220, 0.95)';
    ctx.lineWidth = 3;
    roundRect(ctx, elem.x - 2, elem.y - 2, elem.width + 4, elem.height + 4, 12);
    ctx.stroke();
    
    ctx.restore();
}

function addTimelineInteraction(canvas, ctx) {
    let tooltip = document.getElementById('timelineTooltip');
    if (!tooltip) {
        tooltip = document.createElement('div');
        tooltip.id = 'timelineTooltip';
        tooltip.style.cssText = `
            position: absolute;
            background: rgba(0, 0, 0, 0.85);
            color: white;
            padding: 10px 15px;
            border-radius: 8px;
            font-size: 13px;
            pointer-events: none;
            display: none;
            z-index: 1000;
            box-shadow: 0 4px 12px rgba(0,0,0,0.3);
            max-width: 250px;
            line-height: 1.6;
        `;
        document.body.appendChild(tooltip);
    }
    
    canvas.addEventListener('mousemove', (e) => {
        const rect = canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        
        if (!canvas._eraElements) return;
        
        // 每次移动先恢复静态时间线
        if (canvas._baseImage) {
            try {
                ctx.putImageData(canvas._baseImage, 0, 0);
            } catch (err) {}
        }
        
        let activeElem = null;
        for (const elem of canvas._eraElements) {
            if (x >= elem.x && x <= elem.x + elem.width &&
                y >= elem.y && y <= elem.y + elem.height) {
                activeElem = elem;
                break;
            }
        }
        
        if (activeElem) {
            const era = activeElem.era;
            const duration = era.end_year - era.start_year;
            const startText = era.start_year < 0 ? `公元前${Math.abs(era.start_year)}年` : `公元${era.start_year}年`;
            const endText = era.end_year < 0 ? `公元前${Math.abs(era.end_year)}年` : `公元${era.end_year}年`;
            
            tooltip.innerHTML = `
                <div style="font-weight: bold; margin-bottom: 5px; font-size: 14px;">${era.name}</div>
                <div>起始：${startText}</div>
                <div>终止：${endText}</div>
                <div>持续：${duration}年</div>
                ${era.description ? `<div style=\"margin-top: 5px; font-size: 12px; opacity: 0.9;\">${era.description}</div>` : ''}
            `;
            
            tooltip.style.display = 'block';
            tooltip.style.left = (e.clientX + 15) + 'px';
            tooltip.style.top = (e.clientY + 15) + 'px';
            
            canvas.style.cursor = 'pointer';
            
            // 在主轴和方块上叠加古风高亮
            highlightEraSegment(ctx, canvas, activeElem);
        } else {
            tooltip.style.display = 'none';
            canvas.style.cursor = 'default';
        }
    });
    
    canvas.addEventListener('mouseleave', () => {
        tooltip.style.display = 'none';
        canvas.style.cursor = 'default';
        
        if (canvas._baseImage) {
            try {
                ctx.putImageData(canvas._baseImage, 0, 0);
            } catch (err) {}
        }
    });
    
    // 添加点击事件：点击朝代色块后加载文物列表
    canvas.addEventListener('click', (e) => {
        const rect = canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        
        if (!canvas._eraElements) return;
        
        let clickedElem = null;
        for (const elem of canvas._eraElements) {
            if (x >= elem.x && x <= elem.x + elem.width &&
                y >= elem.y && y <= elem.y + elem.height) {
                clickedElem = elem;
                break;
            }
        }
        
        if (clickedElem) {
            // 高亮放大动效
            highlightAndScaleEra(ctx, canvas, clickedElem);
            // 加载该朝代的文物列表
            loadEraArtifacts(clickedElem.era);
        }
    });
}

// 高亮放大朝代色块动效
function highlightAndScaleEra(ctx, canvas, elem) {
    const meta = canvas._timelineData;
    if (!meta) return;
    
    // 恢复静态画面
    if (canvas._baseImage) {
        try {
            ctx.putImageData(canvas._baseImage, 0, 0);
        } catch (err) {}
    }
    
    // 高亮该朝代
    highlightEraSegment(ctx, canvas, elem);
    
    // 放大动效：边框脉冲
    let pulseFrame = 0;
    const pulseAnimation = setInterval(() => {
        if (canvas._baseImage) {
            try {
                ctx.putImageData(canvas._baseImage, 0, 0);
            } catch (err) {}
        }
        
        highlightEraSegment(ctx, canvas, elem);
        
        const scale = 1 + Math.sin(pulseFrame * 0.2) * 0.05;
        const offset = (elem.width * scale - elem.width) / 2;
        
        ctx.save();
        ctx.strokeStyle = `rgba(255, 215, 0, ${0.6 + Math.sin(pulseFrame * 0.2) * 0.3})`;
        ctx.lineWidth = 4;
        ctx.shadowColor = 'rgba(255, 215, 0, 0.8)';
        ctx.shadowBlur = 15;
        roundRect(ctx, elem.x - offset, elem.y - offset, 
                  elem.width * scale, elem.height * scale, 12);
        ctx.stroke();
        ctx.restore();
        
        pulseFrame++;
        if (pulseFrame > 30) {
            clearInterval(pulseAnimation);
            // 恢复静态画面
            if (canvas._baseImage) {
                try {
                    ctx.putImageData(canvas._baseImage, 0, 0);
                } catch (err) {}
            }
            highlightEraSegment(ctx, canvas, elem);
        }
    }, 50);
}

// 加载朝代文物列表
async function loadEraArtifacts(era) {
    // 创建或获取文物列表容器
    let artifactPanel = document.getElementById('eraArtifactPanel');
    if (!artifactPanel) {
        artifactPanel = document.createElement('div');
        artifactPanel.id = 'eraArtifactPanel';
        artifactPanel.style.cssText = `
            position: fixed;
            right: 20px;
            top: 120px;
            width: 400px;
            max-height: 70vh;
            background: white;
            border-radius: 15px;
            box-shadow: 0 10px 40px rgba(0,0,0,0.2);
            padding: 20px;
            overflow-y: auto;
            z-index: 2000;
            animation: slideInRight 0.3s ease-out;
        `;
        document.body.appendChild(artifactPanel);
        
        // 添加关闭按钮
        const closeBtn = document.createElement('button');
        closeBtn.innerHTML = '×';
        closeBtn.style.cssText = `
            position: absolute;
            right: 10px;
            top: 10px;
            background: none;
            border: none;
            font-size: 28px;
            color: #999;
            cursor: pointer;
            padding: 0;
            width: 30px;
            height: 30px;
            line-height: 1;
        `;
        closeBtn.onclick = () => {
            artifactPanel.style.animation = 'slideOutRight 0.3s ease-out';
            setTimeout(() => artifactPanel.remove(), 300);
        };
        artifactPanel.appendChild(closeBtn);
        
        // 添加动画
        const style = document.createElement('style');
        style.textContent = `
            @keyframes slideInRight {
                from { transform: translateX(100%); opacity: 0; }
                to { transform: translateX(0); opacity: 1; }
            }
            @keyframes slideOutRight {
                from { transform: translateX(0); opacity: 1; }
                to { transform: translateX(100%); opacity: 0; }
            }
        `;
        document.head.appendChild(style);
    }
    
    // 显示加载中
    artifactPanel.innerHTML = `
        <button style="position: absolute; right: 10px; top: 10px; background: none; border: none; font-size: 28px; color: #999; cursor: pointer; padding: 0; width: 30px; height: 30px; line-height: 1;" onclick="this.parentElement.remove()">×</button>
        <h3 style="color: #8B4513; margin-bottom: 15px; padding-right: 30px;">${era.name} 文物</h3>
        <div style="text-align: center; padding: 40px 0; color: #999;">
            <i class="fas fa-spinner fa-spin" style="font-size: 32px;"></i>
            <p style="margin-top: 15px;">加载中...</p>
        </div>
    `;
    
    try {
        const response = await fetch(`/api/era-artifacts?era_name=${encodeURIComponent(era.name)}`);
        const data = await response.json();
        
        if (!data.success) {
            throw new Error(data.message || '加载失败');
        }
        
        const artifacts = data.data.artifacts;
        const source = data.data.source;
        
        let html = `
            <button style="position: absolute; right: 10px; top: 10px; background: none; border: none; font-size: 28px; color: #999; cursor: pointer; padding: 0; width: 30px; height: 30px; line-height: 1;" onclick="this.parentElement.remove()">×</button>
            <h3 style="color: #8B4513; margin-bottom: 10px; padding-right: 30px;">${era.name} 文物</h3>
            <p style="font-size: 12px; color: #999; margin-bottom: 20px;">
                ${source === 'database' ? '数据库记录' : 'AI 生成并已保存'}
            </p>
        `;
        
        if (artifacts && artifacts.length > 0) {
            artifacts.forEach(artifact => {
                html += `
                    <div style="background: #f9f9f9; border-radius: 10px; padding: 15px; margin-bottom: 15px; border-left: 4px solid #D2691E;">
                        <h4 style="color: #8B4513; margin: 0 0 8px 0; font-size: 16px;">${artifact.name}</h4>
                        ${artifact.material ? `<p style="margin: 5px 0; font-size: 13px; color: #666;"><strong>材质：</strong>${artifact.material}</p>` : ''}
                        ${artifact.created_year ? `<p style="margin: 5px 0; font-size: 13px; color: #666;"><strong>年份：</strong>${formatYear(artifact.created_year)}</p>` : ''}
                        ${artifact.description ? `<p style="margin: 8px 0 0 0; font-size: 13px; color: #555; line-height: 1.6;">${artifact.description}</p>` : ''}
                    </div>
                `;
            });
        } else {
            html += '<p style="text-align: center; color: #999; padding: 40px 0;">暂无文物记录</p>';
        }
        
        artifactPanel.innerHTML = html;
        
    } catch (error) {
        console.error('加载朝代文物失败:', error);
        artifactPanel.innerHTML = `
            <button style="position: absolute; right: 10px; top: 10px; background: none; border: none; font-size: 28px; color: #999; cursor: pointer; padding: 0; width: 30px; height: 30px; line-height: 1;" onclick="this.parentElement.remove()">×</button>
            <h3 style="color: #8B4513; margin-bottom: 15px; padding-right: 30px;">${era.name} 文物</h3>
            <div style="text-align: center; padding: 40px 0; color: #E74C3C;">
                <i class="fas fa-exclamation-circle" style="font-size: 32px;"></i>
                <p style="margin-top: 15px;">${error.message}</p>
            </div>
        `;
    }
}

async function loadFullKnowledgeGraph(artifactName = null) {
    try {
        const url = artifactName 
            ? `/api/knowledge-graph?artifact_name=${encodeURIComponent(artifactName)}`
            : '/api/knowledge-graph';
        
        const response = await fetch(url);
        const data = await response.json();
        
        if (data.success && window.drawKnowledgeGraph) {
            window.drawKnowledgeGraph('fullKgCanvas', data.data);
        }
    } catch (error) {
        console.error('加载知识图谱失败:', error);
    }
}
