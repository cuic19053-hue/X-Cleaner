(function() {
    'use strict';

    // 核心配置：使用正则表达式大幅提升文本匹配效率
    const SPAM_REGEX = /主页|门槛|空降|同城|吃瓜|看片|绿帽|t\.me\/|OnlyFans|加薇|V信|威信|留V|💦|🔞|🍑|点我|置顶/i;
    const TWEET_SELECTOR = 'div[data-testid="cellInnerDiv"]';
    const PROCESSED_ATTR = 'data-xc-checked';

    // 极简清洗引擎
    const cleanSpam = () => {
        // 仅抓取尚未被标记的推文区块
        const rows = document.querySelectorAll(`${TWEET_SELECTOR}:not([${PROCESSED_ATTR}])`);

        rows.forEach(row => {
            row.setAttribute(PROCESSED_ATTR, 'true'); // 立即打标，防止重入
            const textContent = row.innerText;

            // 正则匹配命中，则从视觉层抹除
            if (textContent && SPAM_REGEX.test(textContent)) {
                row.style.display = 'none';
            }
        });
    };

    // 结合重绘帧的高性能防抖，确保无限滚动时丝滑无卡顿
    let rafId;
    const observer = new MutationObserver(() => {
        if (rafId) cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(cleanSpam);
    });

    // 启动监听
    const init = () => {
        cleanSpam();
        observer.observe(document.body, { childList: true, subtree: true });
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();