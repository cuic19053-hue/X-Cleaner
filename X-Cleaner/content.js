(function () {
    'use strict';

    /**
     * X-Cleaner 核心过滤引擎 v2.0
     * 支持 chrome.storage 运行时配置、统计计数、开关控制
     */

    const TWEET_SELECTOR = 'div[data-testid="cellInnerDiv"]';
    const PROCESSED_ATTR = 'data-xc-checked';

    // 默认过滤关键词
    const DEFAULT_KEYWORDS = [
        '主页', '门槛', '空降', '同城', '吃瓜', '看片', '绿帽',
        't.me/', 'OnlyFans', '加薇', 'V信', '威信', '留V',
        '💦', '🔞', '🍑', '点我', '置顶'
    ];

    // 运行时状态
    let enabled = true;
    let spamRegex = buildRegex(DEFAULT_KEYWORDS);
    let filteredCount = 0;

    /**
     * 根据关键词数组构建正则表达式
     * @param {string[]} keywords - 关键词列表
     * @returns {RegExp} 编译后的正则
     */
    function buildRegex(keywords) {
        const escaped = keywords.map(k =>
            k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        );
        return new RegExp(escaped.join('|'), 'i');
    }

    /**
     * 从 chrome.storage 加载用户配置
     */
    function loadConfig() {
        chrome.storage.local.get(['enabled', 'keywords', 'filteredCount'], (data) => {
            if (typeof data.enabled === 'boolean') {
                enabled = data.enabled;
            }
            if (Array.isArray(data.keywords) && data.keywords.length > 0) {
                spamRegex = buildRegex(data.keywords);
            }
            if (typeof data.filteredCount === 'number') {
                filteredCount = data.filteredCount;
            }
            // 配置加载后启动引擎
            startEngine();
        });
    }

    /**
     * 监听来自 popup 的配置变更消息
     */
    function listenForMessages() {
        chrome.runtime.onMessage.addListener((msg) => {
            if (msg.type === 'CONFIG_UPDATE') {
                if (typeof msg.enabled === 'boolean') {
                    enabled = msg.enabled;
                }
                if (Array.isArray(msg.keywords)) {
                    spamRegex = buildRegex(msg.keywords);
                }
                // 配置变更后重新扫描
                if (enabled) {
                    rescan();
                } else {
                    showAll();
                }
            } else if (msg.type === 'RESET_STATS') {
                filteredCount = 0;
                chrome.storage.local.set({ filteredCount: 0 });
            } else if (msg.type === 'GET_STATS') {
                chrome.runtime.sendMessage({
                    type: 'STATS_RESPONSE',
                    filteredCount,
                    enabled
                });
            }
        });
    }

    /**
     * 核心清洗引擎：扫描未标记的推文区块
     */
    function cleanSpam() {
        if (!enabled) return;

        const rows = document.querySelectorAll(`${TWEET_SELECTOR}:not([${PROCESSED_ATTR}])`);
        let newFiltered = 0;

        rows.forEach(row => {
            row.setAttribute(PROCESSED_ATTR, 'true');
            const textContent = row.innerText;

            if (textContent && spamRegex.test(textContent)) {
                row.style.display = 'none';
                row.setAttribute('data-xc-filtered', 'true');
                newFiltered++;
            }
        });

        if (newFiltered > 0) {
            filteredCount += newFiltered;
            // 持久化统计
            chrome.storage.local.set({ filteredCount });
        }
    }

    /**
     * 重新扫描所有推文（配置变更后调用）
     */
    function rescan() {
        // 重置所有标记
        document.querySelectorAll(`[${PROCESSED_ATTR}]`).forEach(row => {
            row.removeAttribute(PROCESSED_ATTR);
            row.removeAttribute('data-xc-filtered');
            row.style.display = '';
        });
        cleanSpam();
    }

    /**
     * 显示所有被隐藏的推文（关闭过滤时调用）
     */
    function showAll() {
        document.querySelectorAll('[data-xc-filtered="true"]').forEach(row => {
            row.style.display = '';
        });
    }

    /**
     * 启动 MutationObserver 监听
     */
    let rafId;
    const observer = new MutationObserver(() => {
        if (rafId) cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(cleanSpam);
    });

    function startEngine() {
        if (enabled) {
            cleanSpam();
        }
        observer.observe(document.body, { childList: true, subtree: true });
    }

    // 初始化
    listenForMessages();
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', loadConfig);
    } else {
        loadConfig();
    }
})();
