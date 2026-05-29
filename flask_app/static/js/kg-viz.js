let kgInstances = {};

window.drawKnowledgeGraph = function(canvasId, graphData) {
    console.log('drawKnowledgeGraph called with:', canvasId, graphData);
    
    const canvas = document.getElementById(canvasId);
    if (!canvas) {
        console.error('Canvas element not found:', canvasId);
        console.log('Available elements:', document.querySelectorAll('canvas'));
        return;
    }
    
    if (kgInstances[canvasId]) {
        kgInstances[canvasId].destroy();
    }
    
    const ctx = canvas.getContext('2d');
    if (!ctx) {
        console.error('Failed to get 2D context');
        return;
    }
    
    const container = canvas.parentElement;
    if (!container) {
        console.error('Canvas parent element not found');
        return;
    }
    
    const containerWidth = container.clientWidth;
    canvas.width = Math.max(containerWidth - 40, 400);
    canvas.height = 500;
    
    console.log('Canvas size:', canvas.width, 'x', canvas.height);
    
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    const nodes = graphData.nodes || [];
    const edges = graphData.edges || [];
    
    if (nodes.length === 0) {
        ctx.fillStyle = '#999';
        ctx.font = '16px Arial';
        ctx.textAlign = 'center';
        ctx.fillText('暂无知识图谱数据', canvas.width / 2, canvas.height / 2);
        return;
    }
    
    const nodePositions = calculateNodePositions(nodes, canvas.width, canvas.height);
    
    let hoveredNode = null;
    let selectedNode = null;
    
    function render() {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        
        ctx.fillStyle = '#f9f9f9';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        
        drawEdges(ctx, edges, nodePositions, hoveredNode, selectedNode);
        drawNodes(ctx, nodes, nodePositions, hoveredNode, selectedNode);
        drawLegend(ctx, canvas.width, canvas.height);
    }
    
    canvas.addEventListener('mousemove', (e) => {
        const rect = canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        
        let newHoveredNode = null;
        nodes.forEach(node => {
            const pos = nodePositions[node.id];
            const radius = node.type === 'artifact' ? 35 : 25;
            const distance = Math.sqrt((x - pos.x) ** 2 + (y - pos.y) ** 2);
            if (distance < radius) {
                newHoveredNode = node;
            }
        });
        
        if (newHoveredNode !== hoveredNode) {
            hoveredNode = newHoveredNode;
            render();
        }
        
        canvas.style.cursor = hoveredNode ? 'pointer' : 'default';
    });
    
    canvas.addEventListener('click', (e) => {
        if (hoveredNode) {
            selectedNode = hoveredNode;
            render();
            showNodeInfo(hoveredNode, e.clientX, e.clientY);
        }
    });
    
    canvas.addEventListener('mouseleave', () => {
        hoveredNode = null;
        render();
    });
    
    render();
};

function calculateNodePositions(nodes, width, height) {
    const positions = {};
    const padding = 80;
    const centerX = width / 2;
    const centerY = height / 2;
    
    const typeGroups = {};
    nodes.forEach(node => {
        if (!typeGroups[node.type]) {
            typeGroups[node.type] = [];
        }
        typeGroups[node.type].push(node);
    });
    
    const types = Object.keys(typeGroups);
    const typeOrder = ['artifact', 'era', 'person', 'collection', 'category'];
    const orderedTypes = typeOrder.filter(t => types.includes(t));
    
    const angleStep = (Math.PI * 2) / Math.max(orderedTypes.length - 1, 1);
    
    orderedTypes.forEach((type, typeIndex) => {
        const typeNodes = typeGroups[type];
        
        if (type === 'artifact') {
            typeNodes.forEach((node, i) => {
                positions[node.id] = {
                    x: centerX,
                    y: centerY,
                    type: type
                };
            });
        } else {
            const radius = Math.min(width, height) / 2.8;
            const angle = angleStep * (typeIndex - 1) - Math.PI / 2;
            const arcLength = Math.PI / 3;
            const nodeAngleStep = typeNodes.length > 1 ? arcLength / (typeNodes.length - 1) : 0;
            
            typeNodes.forEach((node, i) => {
                const nodeAngle = angle + (i - (typeNodes.length - 1) / 2) * nodeAngleStep;
                positions[node.id] = {
                    x: centerX + Math.cos(nodeAngle) * radius,
                    y: centerY + Math.sin(nodeAngle) * radius,
                    type: type
                };
            });
        }
    });
    
    return positions;
}

function drawEdges(ctx, edges, nodePositions, hoveredNode, selectedNode) {
    edges.forEach(edge => {
        const sourcePos = nodePositions[edge.source];
        const targetPos = nodePositions[edge.target];
        
        if (!sourcePos || !targetPos) return;
        
        const isHighlighted = (hoveredNode && (edge.source === hoveredNode.id || edge.target === hoveredNode.id)) ||
                            (selectedNode && (edge.source === selectedNode.id || edge.target === selectedNode.id));
        
        ctx.strokeStyle = isHighlighted ? '#8B4513' : '#ddd';
        ctx.lineWidth = isHighlighted ? 3 : 1.5;
        ctx.globalAlpha = isHighlighted ? 1 : 0.5;
        
        ctx.beginPath();
        ctx.moveTo(sourcePos.x, sourcePos.y);
        ctx.lineTo(targetPos.x, targetPos.y);
        ctx.stroke();
        
        if (isHighlighted) {
            const midX = (sourcePos.x + targetPos.x) / 2;
            const midY = (sourcePos.y + targetPos.y) / 2;
            const angle = Math.atan2(targetPos.y - sourcePos.y, targetPos.x - sourcePos.x);
            
            ctx.save();
            ctx.translate(midX, midY);
            ctx.rotate(angle);
            ctx.beginPath();
            ctx.moveTo(-8, -5);
            ctx.lineTo(0, 0);
            ctx.lineTo(-8, 5);
            ctx.fillStyle = '#8B4513';
            ctx.fill();
            ctx.restore();
        }
        
        ctx.globalAlpha = 1;
    });
}

function drawNodes(ctx, nodes, nodePositions, hoveredNode, selectedNode) {
    const typeColors = {
        'artifact': '#E74C3C',
        'era': '#F39C12',
        'person': '#3498DB',
        'collection': '#2ECC71',
        'category': '#9B59B6'
    };
    
    const typeNames = {
        'artifact': '文物',
        'era': '朝代',
        'person': '人物',
        'collection': '收藏地',
        'category': '类别'
    };
    
    nodes.forEach(node => {
        const pos = nodePositions[node.id];
        if (!pos) return;
        
        const isHovered = hoveredNode && hoveredNode.id === node.id;
        const isSelected = selectedNode && selectedNode.id === node.id;
        const isHighlighted = isHovered || isSelected;
        
        const color = typeColors[node.type] || '#666';
        const baseRadius = node.type === 'artifact' ? 35 : 25;
        const radius = isHighlighted ? baseRadius * 1.2 : baseRadius;
        
        if (isHighlighted) {
            ctx.shadowColor = color;
            ctx.shadowBlur = 15;
        }
        
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, radius, 0, Math.PI * 2);
        ctx.fill();
        
        ctx.shadowBlur = 0;
        
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = isHighlighted ? 4 : 3;
        ctx.stroke();
        
        ctx.fillStyle = '#fff';
        ctx.font = node.type === 'artifact' ? 'bold 14px Microsoft YaHei' : '12px Microsoft YaHei';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        
        const maxLength = node.type === 'artifact' ? 4 : 3;
        const name = node.name.length > maxLength ? node.name.substring(0, maxLength) : node.name;
        ctx.fillText(name, pos.x, pos.y);
        
        if (node.type !== 'artifact' || isHighlighted) {
            ctx.fillStyle = '#333';
            ctx.font = isHighlighted ? 'bold 13px Microsoft YaHei' : '11px Microsoft YaHei';
            const fullName = node.name;
            const labelY = pos.y + radius + (isHighlighted ? 20 : 18);
            
            ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
            const textWidth = ctx.measureText(fullName).width;
            ctx.fillRect(pos.x - textWidth / 2 - 5, labelY - 10, textWidth + 10, 18);
            
            ctx.fillStyle = color;
            ctx.fillText(fullName, pos.x, labelY);
            
            if (isHighlighted) {
                ctx.fillStyle = '#666';
                ctx.font = '10px Microsoft YaHei';
                ctx.fillText(`[${typeNames[node.type]}]`, pos.x, labelY + 15);
            }
        }
    });
}

function drawLegend(ctx, width, height) {
    const typeColors = {
        'artifact': '#E74C3C',
        'era': '#F39C12',
        'person': '#3498DB',
        'collection': '#2ECC71',
        'category': '#9B59B6'
    };
    
    const typeNames = {
        'artifact': '文物',
        'era': '朝代',
        'person': '人物',
        'collection': '收藏地',
        'category': '类别'
    };
    
    const legendX = 20;
    const legendY = height - 120;
    const itemHeight = 25;
    
    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.fillRect(legendX - 5, legendY - 5, 100, Object.keys(typeColors).length * itemHeight + 10);
    ctx.strokeStyle = '#ddd';
    ctx.lineWidth = 1;
    ctx.strokeRect(legendX - 5, legendY - 5, 100, Object.keys(typeColors).length * itemHeight + 10);
    
    Object.entries(typeColors).forEach(([type, color], index) => {
        const y = legendY + index * itemHeight;
        
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(legendX + 10, y + 10, 8, 0, Math.PI * 2);
        ctx.fill();
        
        ctx.fillStyle = '#333';
        ctx.font = '12px Microsoft YaHei';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(typeNames[type], legendX + 25, y + 10);
    });
}

function showNodeInfo(node, x, y) {
    let existingTooltip = document.getElementById('kg-tooltip');
    if (existingTooltip) {
        existingTooltip.remove();
    }
    
    const tooltip = document.createElement('div');
    tooltip.id = 'kg-tooltip';
    tooltip.style.cssText = `
        position: fixed;
        left: ${x + 10}px;
        top: ${y + 10}px;
        background: white;
        border: 2px solid #8B4513;
        border-radius: 8px;
        padding: 12px;
        box-shadow: 0 4px 12px rgba(0,0,0,0.2);
        z-index: 10000;
        max-width: 250px;
        font-family: 'Microsoft YaHei', sans-serif;
    `;
    
    const typeColors = {
        'artifact': '#E74C3C',
        'era': '#F39C12',
        'person': '#3498DB',
        'collection': '#2ECC71',
        'category': '#9B59B6'
    };
    
    const typeNames = {
        'artifact': '文物',
        'era': '朝代',
        'person': '人物',
        'collection': '收藏地',
        'category': '类别'
    };
    
    const color = typeColors[node.type] || '#666';
    
    tooltip.innerHTML = `
        <div style="border-bottom: 2px solid ${color}; padding-bottom: 8px; margin-bottom: 8px;">
            <strong style="color: ${color}; font-size: 16px;">${node.name}</strong>
            <span style="color: #666; font-size: 12px; margin-left: 8px;">[${typeNames[node.type]}]</span>
        </div>
        ${node.description ? `<div style="color: #666; font-size: 13px; line-height: 1.5;">${node.description}</div>` : ''}
        ${node.start_year ? `<div style="color: #666; font-size: 12px; margin-top: 5px;">时期: ${node.start_year}年 - ${node.end_year}年</div>` : ''}
        ${node.birth_year ? `<div style="color: #666; font-size: 12px; margin-top: 5px;">生卒: ${node.birth_year}年 - ${node.death_year}年</div>` : ''}
        ${node.location ? `<div style="color: #666; font-size: 12px; margin-top: 5px;">位置: ${node.location}</div>` : ''}
        <div style="text-align: right; margin-top: 8px;">
            <button onclick="this.parentElement.parentElement.remove()" style="
                background: ${color};
                color: white;
                border: none;
                padding: 4px 12px;
                border-radius: 4px;
                cursor: pointer;
                font-size: 12px;
            ">关闭</button>
        </div>
    `;
    
    document.body.appendChild(tooltip);
    
    setTimeout(() => {
        if (tooltip.parentElement) {
            tooltip.remove();
        }
    }, 5000);
}
