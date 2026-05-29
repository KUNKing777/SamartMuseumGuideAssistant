// 增强版知识图谱可视化
// 支持缩放、平移、拖拽、搜索等交互功能

class KnowledgeGraphViewer {
    constructor(canvasId, graphData) {
        this.canvas = document.getElementById(canvasId);
        if (!this.canvas) {
            console.error('Canvas not found:', canvasId);
            return;
        }
        
        this.ctx = this.canvas.getContext('2d');
        this.container = this.canvas.parentElement;
        
        // 设置Canvas尺寸
        this.canvas.width = Math.max(this.container.clientWidth - 40, 400);
        this.canvas.height = 500;
        
        // 数据
        this.nodes = graphData.nodes || [];
        this.edges = graphData.edges || [];
        
        // 状态
        this.state = {
            scale: 1,
            offsetX: 0,
            offsetY: 0,
            isDragging: false,
            dragNode: null,
            dragStartX: 0,
            dragStartY: 0,
            isPanning: false,
            panStartX: 0,
            panStartY: 0,
            hoveredNode: null,
            selectedNode: null,
            searchTerm: ''
        };
        
        // 节点位置
        this.nodePositions = {};
        
        // 初始化
        this.init();
    }
    
    init() {
        if (this.nodes.length === 0) {
            this.showEmptyMessage();
            return;
        }
        
        this.calculateNodePositions();
        this.addControls();
        this.addEventListeners();
        this.render();
    }
    
    calculateNodePositions() {
        const centerX = this.canvas.width / 2;
        const centerY = this.canvas.height / 2;
        const radius = Math.min(this.canvas.width, this.canvas.height) / 2.8;
        
        // 找到文物节点
        const artifactNodes = this.nodes.filter(n => n.type === 'artifact');
        const otherNodes = this.nodes.filter(n => n.type !== 'artifact');
        
        // 文物在中心
        artifactNodes.forEach((node, i) => {
            const angle = (i / artifactNodes.length) * Math.PI * 2;
            this.nodePositions[node.id] = {
                x: centerX + Math.cos(angle) * 30,
                y: centerY + Math.sin(angle) * 30,
                fixed: false
            };
        });
        
        // 其他节点围绕
        const typeGroups = {};
        otherNodes.forEach(node => {
            if (!typeGroups[node.type]) {
                typeGroups[node.type] = [];
            }
            typeGroups[node.type].push(node);
        });
        
        const types = Object.keys(typeGroups);
        const angleStep = (Math.PI * 2) / types.length;
        
        types.forEach((type, typeIndex) => {
            const nodes = typeGroups[type];
            const baseAngle = angleStep * typeIndex - Math.PI / 2;
            const arcLength = Math.PI / 3;
            
            nodes.forEach((node, i) => {
                const angle = baseAngle + (i - nodes.length / 2) * (arcLength / nodes.length);
                this.nodePositions[node.id] = {
                    x: centerX + Math.cos(angle) * radius,
                    y: centerY + Math.sin(angle) * radius,
                    fixed: false
                };
            });
        });
    }
    
    addControls() {
        // 创建控制面板
        const controls = document.createElement('div');
        controls.className = 'kg-controls';
        controls.style.cssText = `
            position: absolute;
            top: 10px;
            left: 10px;
            background: rgba(255, 255, 255, 0.95);
            border-radius: 8px;
            padding: 10px;
            box-shadow: 0 2px 10px rgba(0,0,0,0.1);
            z-index: 100;
        `;
        
        controls.innerHTML = `
            <div style="margin-bottom: 8px;">
                <button class="kg-btn" onclick="kgInstances['${this.canvas.id}'].zoomIn()" title="放大">
                    <i class="fas fa-plus"></i>
                </button>
                <button class="kg-btn" onclick="kgInstances['${this.canvas.id}'].zoomOut()" title="缩小">
                    <i class="fas fa-minus"></i>
                </button>
                <button class="kg-btn" onclick="kgInstances['${this.canvas.id}'].resetView()" title="重置">
                    <i class="fas fa-home"></i>
                </button>
            </div>
            <div style="font-size: 12px; color: #666;">
                缩放: <span id="kg-zoom-${this.canvas.id}">100%</span>
            </div>
        `;
        
        // 添加搜索框
        const searchBox = document.createElement('input');
        searchBox.type = 'text';
        searchBox.placeholder = '搜索节点...';
        searchBox.className = 'kg-search';
        searchBox.style.cssText = `
            position: absolute;
            top: 10px;
            right: 10px;
            padding: 8px 12px;
            border: 2px solid #ddd;
            border-radius: 20px;
            font-size: 14px;
            width: 200px;
            z-index: 100;
        `;
        
        searchBox.addEventListener('input', (e) => {
            this.state.searchTerm = e.target.value.toLowerCase();
            this.render();
            
            if (this.state.searchTerm) {
                const matched = this.nodes.find(n => 
                    n.name.toLowerCase().includes(this.state.searchTerm)
                );
                if (matched) {
                    this.focusNode(matched);
                }
            }
        });
        
        this.container.style.position = 'relative';
        this.container.appendChild(controls);
        this.container.appendChild(searchBox);
        
        // 保存实例引用
        if (!window.kgInstances) {
            window.kgInstances = {};
        }
        window.kgInstances[this.canvas.id] = this;
    }
    
    addEventListeners() {
        // 鼠标滚轮缩放
        this.canvas.addEventListener('wheel', (e) => {
            e.preventDefault();
            const delta = e.deltaY > 0 ? 0.9 : 1.1;
            const newScale = Math.max(0.5, Math.min(3, this.state.scale * delta));
            
            const rect = this.canvas.getBoundingClientRect();
            const mouseX = e.clientX - rect.left;
            const mouseY = e.clientY - rect.top;
            
            this.state.offsetX = mouseX - (mouseX - this.state.offsetX) * (newScale / this.state.scale);
            this.state.offsetY = mouseY - (mouseY - this.state.offsetY) * (newScale / this.state.scale);
            this.state.scale = newScale;
            
            this.updateZoomDisplay();
            this.render();
        });
        
        // 鼠标按下
        this.canvas.addEventListener('mousedown', (e) => {
            const rect = this.canvas.getBoundingClientRect();
            const x = (e.clientX - rect.left - this.state.offsetX) / this.state.scale;
            const y = (e.clientY - rect.top - this.state.offsetY) / this.state.scale;
            
            const clickedNode = this.findNodeAt(x, y);
            
            if (clickedNode) {
                this.state.isDragging = true;
                this.state.dragNode = clickedNode;
                this.state.dragStartX = x - this.nodePositions[clickedNode.id].x;
                this.state.dragStartY = y - this.nodePositions[clickedNode.id].y;
                this.canvas.style.cursor = 'grabbing';
            } else {
                this.state.isPanning = true;
                this.state.panStartX = e.clientX - this.state.offsetX;
                this.state.panStartY = e.clientY - this.state.offsetY;
                this.canvas.style.cursor = 'grabbing';
            }
        });
        
        // 鼠标移动
        this.canvas.addEventListener('mousemove', (e) => {
            const rect = this.canvas.getBoundingClientRect();
            const x = (e.clientX - rect.left - this.state.offsetX) / this.state.scale;
            const y = (e.clientY - rect.top - this.state.offsetY) / this.state.scale;
            
            if (this.state.isDragging && this.state.dragNode) {
                this.nodePositions[this.state.dragNode.id].x = x - this.state.dragStartX;
                this.nodePositions[this.state.dragNode.id].y = y - this.state.dragStartY;
                this.nodePositions[this.state.dragNode.id].fixed = true;
                this.hideTooltip();
                this.render();
            } else if (this.state.isPanning) {
                this.state.offsetX = e.clientX - this.state.panStartX;
                this.state.offsetY = e.clientY - this.state.panStartY;
                this.hideTooltip();
                this.render();
            } else {
                const hoveredNode = this.findNodeAt(x, y);
                if (hoveredNode !== this.state.hoveredNode) {
                    this.state.hoveredNode = hoveredNode;
                    this.canvas.style.cursor = hoveredNode ? 'pointer' : 'default';
                    
                    if (hoveredNode) {
                        this.showTooltip(hoveredNode, e.clientX, e.clientY);
                    } else {
                        this.hideTooltip();
                    }
                    
                    this.render();
                }
            }
        });
        
        // 鼠标抬起
        this.canvas.addEventListener('mouseup', () => {
            this.state.isDragging = false;
            this.state.dragNode = null;
            this.state.isPanning = false;
            this.canvas.style.cursor = 'default';
        });
        
        // 鼠标离开
        this.canvas.addEventListener('mouseleave', () => {
            this.state.hoveredNode = null;
            this.state.isDragging = false;
            this.state.isPanning = false;
            this.canvas.style.cursor = 'default';
            this.hideTooltip();
            this.render();
        });
        
        // 点击
        this.canvas.addEventListener('click', (e) => {
            const rect = this.canvas.getBoundingClientRect();
            const x = (e.clientX - rect.left - this.state.offsetX) / this.state.scale;
            const y = (e.clientY - rect.top - this.state.offsetY) / this.state.scale;
            
            const clickedNode = this.findNodeAt(x, y);
            if (clickedNode) {
                this.state.selectedNode = clickedNode;
                this.showNodeInfo(clickedNode);
                this.render();
            }
        });
    }
    
    findNodeAt(x, y) {
        for (const node of this.nodes) {
            const pos = this.nodePositions[node.id];
            if (!pos) continue;
            
            const radius = node.type === 'artifact' ? 35 : 25;
            const dx = x - pos.x;
            const dy = y - pos.y;
            
            if (dx * dx + dy * dy <= radius * radius) {
                return node;
            }
        }
        return null;
    }
    
    render() {
        this.ctx.save();
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        
        this.ctx.translate(this.state.offsetX, this.state.offsetY);
        this.ctx.scale(this.state.scale, this.state.scale);
        
        this.drawEdges();
        this.drawNodes();
        
        this.ctx.restore();
        
        this.drawLegend();
    }
    
    drawEdges() {
        this.edges.forEach(edge => {
            const sourcePos = this.nodePositions[edge.source];
            const targetPos = this.nodePositions[edge.target];
            
            if (!sourcePos || !targetPos) return;
            
            const isHighlighted = this.state.hoveredNode && 
                (edge.source === this.state.hoveredNode.id || edge.target === this.state.hoveredNode.id);
            
            this.ctx.strokeStyle = isHighlighted ? '#E74C3C' : '#ddd';
            this.ctx.lineWidth = isHighlighted ? 3 : 1;
            this.ctx.globalAlpha = isHighlighted ? 1 : 0.6;
            
            this.ctx.beginPath();
            this.ctx.moveTo(sourcePos.x, sourcePos.y);
            this.ctx.lineTo(targetPos.x, targetPos.y);
            this.ctx.stroke();
            
            this.ctx.globalAlpha = 1;
        });
    }
    
    drawNodes() {
        const typeColors = {
            'artifact': '#E74C3C',
            'era': '#F39C12',
            'person': '#3498DB',
            'collection': '#2ECC71',
            'category': '#9B59B6'
        };
        
        this.nodes.forEach(node => {
            const pos = this.nodePositions[node.id];
            if (!pos) return;
            
            const isHighlighted = this.state.hoveredNode === node || this.state.selectedNode === node;
            const isSearchMatch = this.state.searchTerm && 
                node.name.toLowerCase().includes(this.state.searchTerm);
            
            const baseRadius = node.type === 'artifact' ? 35 : 25;
            const radius = isHighlighted ? baseRadius * 1.2 : baseRadius;
            
            // 搜索匹配高亮
            if (isSearchMatch) {
                this.ctx.shadowColor = 'rgba(255, 215, 0, 0.8)';
                this.ctx.shadowBlur = 20;
            } else if (isHighlighted) {
                this.ctx.shadowColor = 'rgba(231, 76, 60, 0.5)';
                this.ctx.shadowBlur = 15;
            }
            
            // 绘制节点
            this.ctx.fillStyle = typeColors[node.type] || '#666';
            this.ctx.beginPath();
            this.ctx.arc(pos.x, pos.y, radius, 0, Math.PI * 2);
            this.ctx.fill();
            
            this.ctx.shadowColor = 'transparent';
            this.ctx.shadowBlur = 0;
            
            // 边框
            this.ctx.strokeStyle = isHighlighted ? '#fff' : '#333';
            this.ctx.lineWidth = isHighlighted ? 3 : 2;
            this.ctx.stroke();
            
            // 文字
            this.ctx.fillStyle = '#333';
            this.ctx.font = `${isHighlighted ? 'bold ' : ''}14px "Microsoft YaHei"`;
            this.ctx.textAlign = 'center';
            this.ctx.textBaseline = 'top';
            
            const bgPadding = 4;
            const textWidth = this.ctx.measureText(node.name).width;
            
            this.ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
            this.ctx.fillRect(
                pos.x - textWidth / 2 - bgPadding,
                pos.y + radius + 5 - bgPadding,
                textWidth + bgPadding * 2,
                18 + bgPadding * 2
            );
            
            this.ctx.fillStyle = isSearchMatch ? '#FF6B00' : '#333';
            this.ctx.fillText(node.name, pos.x, pos.y + radius + 10);
        });
    }
    
    drawLegend() {
        const legend = [
            { type: 'artifact', name: '文物', color: '#E74C3C' },
            { type: 'era', name: '朝代', color: '#F39C12' },
            { type: 'person', name: '人物', color: '#3498DB' },
            { type: 'collection', name: '收藏地', color: '#2ECC71' },
            { type: 'category', name: '类别', color: '#9B59B6' }
        ];
        
        const startX = 20;
        const startY = this.canvas.height - 30;
        
        this.ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
        this.ctx.fillRect(10, startY - 10, 300, 35);
        
        legend.forEach((item, i) => {
            const x = startX + i * 60;
            
            this.ctx.fillStyle = item.color;
            this.ctx.beginPath();
            this.ctx.arc(x, startY, 6, 0, Math.PI * 2);
            this.ctx.fill();
            
            this.ctx.fillStyle = '#333';
            this.ctx.font = '12px "Microsoft YaHei"';
            this.ctx.textAlign = 'left';
            this.ctx.fillText(item.name, x + 10, startY - 5);
        });
    }
    
    showEmptyMessage() {
        this.ctx.fillStyle = '#999';
        this.ctx.font = '16px "Microsoft YaHei"';
        this.ctx.textAlign = 'center';
        this.ctx.fillText('暂无知识图谱数据', this.canvas.width / 2, this.canvas.height / 2);
    }
    
    showNodeInfo(node) {
        const oldInfo = document.getElementById('kg-node-info');
        if (oldInfo) oldInfo.remove();
        
        const typeColors = {
            'artifact': '#E74C3C',
            'era': '#F39C12',
            'person': '#3498DB',
            'collection': '#2ECC71',
            'category': '#9B59B6'
        };
        
        const typeIcons = {
            'artifact': 'fa-vase',
            'era': 'fa-calendar-alt',
            'person': 'fa-user',
            'collection': 'fa-building',
            'category': 'fa-tags'
        };
        
        const relatedNodes = this.edges
            .filter(e => e.source === node.id || e.target === node.id)
            .map(e => {
                const targetId = e.source === node.id ? e.target : e.source;
                return this.nodes.find(n => n.id === targetId);
            })
            .filter(Boolean);
        
        const info = document.createElement('div');
        info.id = 'kg-node-info';
        info.style.cssText = `
            position: fixed;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%);
            background: white;
            border-radius: 12px;
            padding: 0;
            box-shadow: 0 8px 30px rgba(0,0,0,0.25);
            z-index: 10000;
            max-width: 380px;
            min-width: 320px;
            overflow: hidden;
        `;
        
        let detailsHTML = '';
        
        if (node.type === 'era' && node.start_year && node.end_year) {
            const duration = node.end_year - node.start_year;
            const startText = node.start_year < 0 ? `公元前${Math.abs(node.start_year)}年` : `公元${node.start_year}年`;
            const endText = node.end_year < 0 ? `公元前${Math.abs(node.end_year)}年` : `公元${node.end_year}年`;
            detailsHTML = `
                <div style="padding: 15px; background: #f8f9fa; border-radius: 8px; margin-bottom: 15px;">
                    <div style="display: flex; justify-content: space-between; margin-bottom: 8px;">
                        <span><i class="fas fa-calendar-start" style="color: #F39C12;"></i> 起始：</span>
                        <strong>${startText}</strong>
                    </div>
                    <div style="display: flex; justify-content: space-between; margin-bottom: 8px;">
                        <span><i class="fas fa-calendar-check" style="color: #F39C12;"></i> 终止：</span>
                        <strong>${endText}</strong>
                    </div>
                    <div style="display: flex; justify-content: space-between;">
                        <span><i class="fas fa-hourglass-half" style="color: #F39C12;"></i> 持续：</span>
                        <strong>${duration}年</strong>
                    </div>
                </div>
            `;
        } else if (node.type === 'person' && (node.birth_year || node.death_year)) {
            const birthText = node.birth_year ? (node.birth_year < 0 ? `公元前${Math.abs(node.birth_year)}年` : `公元${node.birth_year}年`) : '未知';
            const deathText = node.death_year ? (node.death_year < 0 ? `公元前${Math.abs(node.death_year)}年` : `公元${node.death_year}年`) : '未知';
            detailsHTML = `
                <div style="padding: 15px; background: #f8f9fa; border-radius: 8px; margin-bottom: 15px;">
                    <div style="display: flex; justify-content: space-between; margin-bottom: 8px;">
                        <span><i class="fas fa-baby" style="color: #3498DB;"></i> 出生：</span>
                        <strong>${birthText}</strong>
                    </div>
                    <div style="display: flex; justify-content: space-between;">
                        <span><i class="fas fa-cross" style="color: #3498DB;"></i> 逝世：</span>
                        <strong>${deathText}</strong>
                    </div>
                </div>
            `;
        } else if (node.type === 'collection' && node.location) {
            detailsHTML = `
                <div style="padding: 15px; background: #f8f9fa; border-radius: 8px; margin-bottom: 15px;">
                    <div style="display: flex; align-items: center; gap: 8px;">
                        <i class="fas fa-map-marker-alt" style="color: #2ECC71;"></i>
                        <strong>${node.location}</strong>
                    </div>
                </div>
            `;
        }
        
        const relationsHTML = relatedNodes.length > 0 ? `
            <div style="margin-top: 15px; padding-top: 15px; border-top: 2px solid #f0f0f0;">
                <h4 style="margin: 0 0 10px 0; color: #666; font-size: 14px;">
                    <i class="fas fa-link"></i> 相关节点 (${relatedNodes.length})
                </h4>
                <div style="display: flex; flex-wrap: wrap; gap: 8px;">
                    ${relatedNodes.map(n => `
                        <span style="
                            display: inline-flex;
                            align-items: center;
                            gap: 5px;
                            padding: 5px 12px;
                            background: ${typeColors[n.type]}15;
                            border: 1px solid ${typeColors[n.type]};
                            border-radius: 20px;
                            font-size: 13px;
                            color: ${typeColors[n.type]};
                        ">
                            <i class="fas ${typeIcons[n.type]}"></i>
                            ${n.name}
                        </span>
                    `).join('')}
                </div>
            </div>
        ` : '';
        
        info.innerHTML = `
            <div style="background: linear-gradient(135deg, ${typeColors[node.type]}, ${typeColors[node.type]}dd); padding: 15px; color: white;">
                <div style="display: flex; align-items: center; justify-content: space-between;">
                    <div style="display: flex; align-items: center; gap: 10px;">
                        <i class="fas ${typeIcons[node.type]}" style="font-size: 1.5rem;"></i>
                        <div>
                            <h3 style="margin: 0; font-size: 1.2rem;">${node.name}</h3>
                            <p style="margin: 3px 0 0 0; opacity: 0.9; font-size: 0.8rem;">
                                <i class="fas fa-tag"></i> ${this.getTypeName(node.type)}
                            </p>
                        </div>
                    </div>
                    <button onclick="document.getElementById('kg-node-info').remove()" 
                            style="
                                background: rgba(255,255,255,0.2);
                                border: 2px solid white;
                                color: white;
                                width: 30px;
                                height: 30px;
                                border-radius: 50%;
                                cursor: pointer;
                                font-size: 1rem;
                                display: flex;
                                align-items: center;
                                justify-content: center;
                                transition: all 0.3s;
                            "
                            onmouseover="this.style.background='rgba(255,255,255,0.3)'"
                            onmouseout="this.style.background='rgba(255,255,255,0.2)'">
                        <i class="fas fa-times"></i>
                    </button>
                </div>
            </div>
            <div style="padding: 15px;">
                ${detailsHTML}
                ${node.description ? `
                    <div style="padding: 15px; background: #f8f9fa; border-radius: 8px; line-height: 1.6;">
                        <i class="fas fa-info-circle" style="color: #3498DB;"></i>
                        ${node.description}
                    </div>
                ` : ''}
                ${relationsHTML}
            </div>
        `;
        
        document.body.appendChild(info);
        
        setTimeout(() => {
            if (document.getElementById('kg-node-info')) {
                info.style.animation = 'fadeOut 0.3s';
                setTimeout(() => info.remove(), 300);
            }
        }, 8000);
    }
    
    getTypeName(type) {
        const names = {
            'artifact': '文物',
            'era': '朝代',
            'person': '人物',
            'collection': '收藏地',
            'category': '类别'
        };
        return names[type] || type;
    }
    
    zoomIn() {
        this.state.scale = Math.min(3, this.state.scale * 1.2);
        this.updateZoomDisplay();
        this.render();
    }
    
    zoomOut() {
        this.state.scale = Math.max(0.5, this.state.scale * 0.8);
        this.updateZoomDisplay();
        this.render();
    }
    
    resetView() {
        this.state.scale = 1;
        this.state.offsetX = 0;
        this.state.offsetY = 0;
        this.updateZoomDisplay();
        this.render();
    }
    
    focusNode(node) {
        const pos = this.nodePositions[node.id];
        if (!pos) return;
        
        const targetX = this.canvas.width / 2 - pos.x * this.state.scale;
        const targetY = this.canvas.height / 2 - pos.y * this.state.scale;
        
        this.animateViewTo(targetX, targetY);
    }
    
    animateViewTo(targetX, targetY, duration = 500) {
        const startX = this.state.offsetX;
        const startY = this.state.offsetY;
        const startTime = Date.now();
        
        const animate = () => {
            const elapsed = Date.now() - startTime;
            const progress = Math.min(elapsed / duration, 1);
            const eased = 1 - Math.pow(1 - progress, 3);
            
            this.state.offsetX = startX + (targetX - startX) * eased;
            this.state.offsetY = startY + (targetY - startY) * eased;
            
            this.render();
            
            if (progress < 1) {
                requestAnimationFrame(animate);
            }
        };
        
        animate();
    }
    
    updateZoomDisplay() {
        const zoomEl = document.getElementById(`kg-zoom-${this.canvas.id}`);
        if (zoomEl) {
            zoomEl.textContent = Math.round(this.state.scale * 100) + '%';
        }
    }
    
    showTooltip(node, mouseX, mouseY) {
        let tooltip = document.getElementById('kg-tooltip');
        if (!tooltip) {
            tooltip = document.createElement('div');
            tooltip.id = 'kg-tooltip';
            document.body.appendChild(tooltip);
        }
        
        const typeColors = {
            'artifact': '#E74C3C',
            'era': '#F39C12',
            'person': '#3498DB',
            'collection': '#2ECC71',
            'category': '#9B59B6'
        };
        
        let infoText = `<strong>${node.name}</strong><br><small>${this.getTypeName(node.type)}</small>`;
        
        if (node.type === 'era' && node.start_year && node.end_year) {
            const startText = node.start_year < 0 ? `公元前${Math.abs(node.start_year)}` : `公元${node.start_year}`;
            const endText = node.end_year < 0 ? `公元前${Math.abs(node.end_year)}` : `公元${node.end_year}`;
            infoText += `<br><small>${startText} - ${endText}</small>`;
        } else if (node.type === 'person' && (node.birth_year || node.death_year)) {
            const birthText = node.birth_year ? (node.birth_year < 0 ? `公元前${Math.abs(node.birth_year)}` : `公元${node.birth_year}`) : '?';
            const deathText = node.death_year ? (node.death_year < 0 ? `公元前${Math.abs(node.death_year)}` : `公元${node.death_year}`) : '?';
            infoText += `<br><small>${birthText} - ${deathText}</small>`;
        } else if (node.type === 'collection' && node.location) {
            infoText += `<br><small>📍 ${node.location}</small>`;
        }
        
        tooltip.innerHTML = infoText;
        tooltip.style.cssText = `
            position: fixed;
            left: ${mouseX + 15}px;
            top: ${mouseY + 15}px;
            background: rgba(0, 0, 0, 0.9);
            color: white;
            padding: 10px 15px;
            border-radius: 8px;
            font-size: 13px;
            line-height: 1.6;
            pointer-events: none;
            z-index: 9999;
            box-shadow: 0 4px 12px rgba(0,0,0,0.3);
            border-left: 3px solid ${typeColors[node.type]};
            max-width: 250px;
            animation: tooltipFadeIn 0.2s ease-out;
        `;
    }
    
    hideTooltip() {
        const tooltip = document.getElementById('kg-tooltip');
        if (tooltip) {
            tooltip.style.display = 'none';
        }
    }
    
    destroy() {
        const controls = this.container.querySelector('.kg-controls');
        const search = this.container.querySelector('.kg-search');
        const tooltip = document.getElementById('kg-tooltip');
        if (controls) controls.remove();
        if (search) search.remove();
        if (tooltip) tooltip.remove();
        
        delete window.kgInstances[this.canvas.id];
    }
}

// 替换原有的drawKnowledgeGraph函数
window.drawKnowledgeGraph = function(canvasId, graphData) {
    new KnowledgeGraphViewer(canvasId, graphData);
};
