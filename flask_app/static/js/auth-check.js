// 认证检查和拦截脚本

// 检查登录状态
async function checkLoginStatus() {
    try {
        const response = await fetch('/api/user/info');
        const data = await response.json();
        
        if (data.success) {
            return {
                isLoggedIn: true,
                user: data.data
            };
        } else {
            return {
                isLoggedIn: false,
                user: null
            };
        }
    } catch (error) {
        return {
            isLoggedIn: false,
            user: null
        };
    }
}

// 拦截未登录的API调用
function interceptAPICall(originalFetch) {
    return async function(...args) {
        const url = args[0];
        
        // 检查是否是需要登录的API
        const protectedAPIs = [
            '/api/upload',
            '/api/introduction',
            '/api/qa',
            '/api/timeline',
            '/api/knowledge-graph'
        ];
        
        const isProtected = protectedAPIs.some(api => 
            typeof url === 'string' && url.includes(api)
        );
        
        if (isProtected) {
            const status = await checkLoginStatus();
            if (!status.isLoggedIn) {
                showNotification('请先登录后使用此功能', 'error');
                setTimeout(() => {
                    window.location.href = '/login';
                }, 1500);
                throw new Error('未登录');
            }
        }
        
        return originalFetch.apply(this, args);
    };
}

// 替换全局fetch
if (typeof window !== 'undefined') {
    const originalFetch = window.fetch;
    window.fetch = interceptAPICall(originalFetch);
}

// 检查API Key配置
async function checkAPIKeyConfig() {
    const status = await checkLoginStatus();
    
    if (status.isLoggedIn && !status.user.api_key) {
        const banner = document.createElement('div');
        banner.style.cssText = `
            position: fixed;
            top: 70px;
            left: 50%;
            transform: translateX(-50%);
            background: #FFF3CD;
            border: 2px solid #FFC107;
            border-radius: 10px;
            padding: 1rem 2rem;
            box-shadow: 0 4px 12px rgba(0,0,0,0.1);
            z-index: 9999;
            display: flex;
            align-items: center;
            gap: 1rem;
        `;
        
        banner.innerHTML = `
            <i class="fas fa-exclamation-triangle" style="color: #FFC107; font-size: 1.5rem;"></i>
            <div>
                <strong>提示：</strong>您还未配置API Key，部分AI功能可能无法使用。
                <a href="/profile" style="color: #D2691E; margin-left: 1rem;">
                    <i class="fas fa-cog"></i> 立即配置
                </a>
            </div>
            <button onclick="this.parentElement.remove()" style="background: none; border: none; cursor: pointer; font-size: 1.5rem; color: #999;">
                <i class="fas fa-times"></i>
            </button>
        `;
        
        document.body.appendChild(banner);
        
        // 10秒后自动关闭
        setTimeout(() => {
            if (banner.parentElement) {
                banner.remove();
            }
        }, 10000);
    }
}

// 页面加载时检查
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', checkAPIKeyConfig);
} else {
    checkAPIKeyConfig();
}
