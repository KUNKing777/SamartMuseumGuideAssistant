// 知识图谱测试脚本
// 在页面加载后自动运行测试

document.addEventListener('DOMContentLoaded', function() {
    console.log('=== 知识图谱测试开始 ===');
    
    // 测试1：检查Canvas元素
    setTimeout(() => {
        const canvas = document.getElementById('kgCanvas');
        console.log('Test 1 - Canvas element:', canvas);
        
        if (canvas) {
            console.log('✓ Canvas found');
            console.log('  - Width:', canvas.width);
            console.log('  - Height:', canvas.height);
            console.log('  - Parent:', canvas.parentElement);
            
            // 测试2：检查Canvas上下文
            const ctx = canvas.getContext('2d');
            console.log('Test 2 - Canvas context:', ctx);
            
            if (ctx) {
                console.log('✓ Canvas context OK');
            } else {
                console.error('✗ Failed to get canvas context');
            }
        } else {
            console.error('✗ Canvas not found');
            console.log('Available canvas elements:', document.querySelectorAll('canvas'));
        }
        
        // 测试4：检查绘制函数
        console.log('Test 3 - drawKnowledgeGraph function:', typeof window.drawKnowledgeGraph);
        
        if (typeof window.drawKnowledgeGraph === 'function') {
            console.log('✓ drawKnowledgeGraph function found');
            console.log('提示：运行 window.testKG() 可以手动测试知识图谱');
        } else {
            console.error('✗ drawKnowledgeGraph function not found');
        }
        
        console.log('=== 知识图谱测试完成 ===');
    }, 500);
});

// 添加全局测试函数
window.testKnowledgeGraph = function() {
    console.log('Manual test triggered');
    
    const testData = {
        nodes: [
            {id: "a1", name: "青铜器", type: "artifact"},
            {id: "e1", name: "商朝", type: "era", start_year: -1600, end_year: -1046},
            {id: "e2", name: "周朝", type: "era", start_year: -1046, end_year: -256},
            {id: "c1", name: "国家博物馆", type: "collection", location: "北京"},
            {id: "cat1", name: "青铜礼器", type: "category"}
        ],
        edges: [
            {source: "a1", target: "e1", type: "created_in"},
            {source: "a1", target: "e2", type: "created_in"},
            {source: "a1", target: "c1", type: "collected_by"},
            {source: "a1", target: "cat1", type: "belongs_to"}
        ]
    };
    
    if (typeof window.drawKnowledgeGraph === 'function') {
        window.drawKnowledgeGraph('kgCanvas', testData);
        console.log('Manual test complete');
    } else {
        console.error('drawKnowledgeGraph not available');
    }
};

console.log('Knowledge graph test script loaded');
console.log('Run window.testKnowledgeGraph() to manually test');
