(function () {
    'use strict';

    /**
     * X-Cleaner 核心过滤引擎 v2.2
     * 增强检测：用户名/显示名匹配、Emoji密度、链接数量、跳过认证账号
     */

    const TWEET_SELECTOR = 'div[data-testid="cellInnerDiv"]';
    const PROCESSED_ATTR = 'data-xc-checked';

    // 默认过滤关键词
    const DEFAULT_KEYWORDS = [
        '主页', '门槛', '空降', '同城', '吃瓜', '看片', '绿帽',
        't.me/', 'OnlyFans', '加薇', 'V信', '威信', '留V',
        '💦', '🔞', '🍑', '点我', '置顶'
    ];

    // Emoji 检测正则（覆盖主要 Emoji 区段）
    const EMOJI_REGEX = /[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{1F1E0}-\u{1F1FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F900}-\u{1F9FF}\u{1FA00}-\u{1FA6F}\u{1FA70}-\u{1FAFF}\u{200D}\u{FE0F}\u{00A9}\u{00AE}\u{2122}\u{2139}\u{2320}-\u{23FF}\u{2934}\u{2935}\u{25AA}\u{25AB}\u{25B6}\u{25C0}\u{25FB}-\u{25FE}\u{2B05}-\u{2B07}\u{2B1B}\u{2B1C}\u{2B50}\u{2B55}\u{3030}\u{303D}\u{3297}\u{3299}]/gu;

    // 默认高级设置
    const DEFAULT_SETTINGS = {
        checkUsername: true,    // 检测用户名和显示名
        emojiDensity: true,     // Emoji 密度检测
        skipVerified: true,     // 跳过认证账号
        linkDetection: true,    // 链接数量检测
        emojiThreshold: 3,      // Emoji 密度阈值
        linkThreshold: 2        // 链接数量阈值
    };

    // 运行时状态
    let enabled = true;
    let spamRegex = buildRegex(DEFAULT_KEYWORDS);
    let filteredCount = 0;
    let settings = { ...DEFAULT_SETTINGS };

    // 统计分类
    let stats = { keyword: 0, username: 0, emoji: 0, link: 0 };

    /**
     * 根据关键词数组构建正则表达式
     */
    function buildRegex(keywords) {
        if (!keywords || keywords.length === 0) return null;
        const escaped = keywords.map(k =>
            k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        );
        return new RegExp(escaped.join('|'), 'i');
    }

    /**
     * 从 cellInnerDiv 中提取用户名和显示名
     * @returns {{ handle: string, displayName: string }}
     */
    function extractUserInfo(row) {
        const text = row.innerText || '';
        // 匹配 @handle 格式
        const handleMatch = text.match(/@(\w{1,15})/);
        const handle = handleMatch ? handleMatch[0] : '';

        // 通过 DOM 查找显示名（第一个深层 span 文本）
        const spans = row.querySelectorAll('span');
        let displayName = '';
        for (const span of spans) {
            const txt = span.textContent.trim();
            if (txt && txt.length > 1 && txt.length < 50 && !txt.startsWith('@') && !txt.startsWith('·')) {
                // 找第一个合理的文本节点作为显示名
                const parent = span.closest('div[dir]') || span.parentElement;
                if (parent && parent.querySelector('a[role="link"]')) {
                    displayName = txt;
                    break;
                }
            }
        }

        return { handle, displayName };
    }

    /**
     * 检查是否为认证账号（蓝V）
     */
    function isVerified(row) {
        return row.querySelector('[data-testid="icon-verified"]') !== null;
    }

    /**
     * 统计文本中的 Emoji 数量
     */
    function countEmojis(text) {
        const matches = text.match(EMOJI_REGEX);
        return matches ? matches.length : 0;
    }

    /**
     * 统计单元格中的外部链接数量
     * 排除 Twitter 内部链接（/xxx/status/、/hashtag/、/i/ 等）
     */
    function countLinks(row) {
        const links = row.querySelectorAll('a[href]');
        let count = 0;
        const seen = new Set();

        links.forEach(link => {
            const href = link.getAttribute('href') || '';
            // 排除 Twitter 内部链接
            if (href.startsWith('/') || href.includes('twitter.com') || href.includes('x.com')) {
                return;
            }
            // 排除空链接和锚点
            if (!href || href === '#' || href.startsWith('#')) {
                return;
            }
            if (!seen.has(href)) {
                seen.add(href);
                count++;
            }
        });

        return count;
    }

    /**
     * 判断一条推文是否为垃圾信息
     * @returns {{ isSpam: boolean, reason: string }}
     */
    function checkSpam(row) {
        const text = row.innerText || '';
        if (!text) return { isSpam: false, reason: '' };

        // 1. 关键词匹配（文本内容）
        if (spamRegex && spamRegex.test(text)) {
            return { isSpam: true, reason: 'keyword' };
        }

        // 2. 用户名/显示名检测
        if (settings.checkUsername) {
            const { handle, displayName } = extractUserInfo(row);
            const userText = (handle + ' ' + displayName).trim();
            if (userText && spamRegex && spamRegex.test(userText)) {
                return { isSpam: true, reason: 'username' };
            }
        }

        // 3. 跳过认证账号（在 Emoji/链接检测之前）
        if (settings.skipVerified && isVerified(row)) {
            return { isSpam: false, reason: '' };
        }

        // 4. Emoji 密度检测
        if (settings.emojiDensity) {
            const emojiCount = countEmojis(text);
            const textLength = text.replace(/\s/g, '').length;
            if (emojiCount >= settings.emojiThreshold) {
                return { isSpam: true, reason: 'emoji' };
            }
            // 短文本 + 高 Emoji 比例
            if (textLength < 30 && emojiCount >= 2) {
                return { isSpam: true, reason: 'emoji' };
            }
        }

        // 5. 链接数量检测
        if (settings.linkDetection) {
            const linkCount = countLinks(row);
            if (linkCount >= settings.linkThreshold) {
                return { isSpam: true, reason: 'link' };
            }
        }

        return { isSpam: false, reason: '' };
    }

    /**
     * 核心清洗引擎
     */
    function cleanSpam() {
        if (!enabled) return;

        const rows = document.querySelectorAll(`${TWEET_SELECTOR}:not([${PROCESSED_ATTR}])`);
        let newFiltered = 0;

        rows.forEach(row => {
            row.setAttribute(PROCESSED_ATTR, 'true');

            const result = checkSpam(row);
            if (result.isSpam) {
                row.style.display = 'none';
                row.setAttribute('data-xc-filtered', 'true');
                row.setAttribute('data-xc-reason', result.reason);
                stats[result.reason] = (stats[result.reason] || 0) + 1;
                newFiltered++;
            }
        });

        if (newFiltered > 0) {
            filteredCount += newFiltered;
            chrome.storage.local.set({ filteredCount, stats });
        }
    }

    /**
     * 重新扫描所有推文
     */
    function rescan() {
        document.querySelectorAll(`[${PROCESSED_ATTR}]`).forEach(row => {
            row.removeAttribute(PROCESSED_ATTR);
            row.removeAttribute('data-xc-filtered');
            row.removeAttribute('data-xc-reason');
            row.style.display = '';
        });
        cleanSpam();
    }

    /**
     * 显示所有被隐藏的推文
     */
    function showAll() {
        document.querySelectorAll('[data-xc-filtered="true"]').forEach(row => {
            row.style.display = '';
        });
    }

    /**
     * 从 chrome.storage 加载配置
     */
    function loadConfig() {
        chrome.storage.local.get(
            ['enabled', 'keywords', 'filteredCount', 'settings', 'stats'],
            (data) => {
                if (typeof data.enabled === 'boolean') enabled = data.enabled;
                if (Array.isArray(data.keywords) && data.keywords.length > 0) {
                    spamRegex = buildRegex(data.keywords);
                }
                if (typeof data.filteredCount === 'number') filteredCount = data.filteredCount;
                if (data.settings && typeof data.settings === 'object') {
                    settings = { ...DEFAULT_SETTINGS, ...data.settings };
                }
                if (data.stats && typeof data.stats === 'object') {
                    stats = { keyword: 0, username: 0, emoji: 0, link: 0, ...data.stats };
                }
                startEngine();
            }
        );
    }

    /**
     * 监听来自 popup 的消息
     */
    function listenForMessages() {
        chrome.runtime.onMessage.addListener((msg) => {
            if (msg.type === 'CONFIG_UPDATE') {
                if (typeof msg.enabled === 'boolean') enabled = msg.enabled;
                if (Array.isArray(msg.keywords)) spamRegex = buildRegex(msg.keywords);
                if (msg.settings && typeof msg.settings === 'object') {
                    settings = { ...settings, ...msg.settings };
                }
                if (enabled) {
                    rescan();
                } else {
                    showAll();
                }
            } else if (msg.type === 'RESET_STATS') {
                filteredCount = 0;
                stats = { keyword: 0, username: 0, emoji: 0, link: 0 };
                chrome.storage.local.set({ filteredCount: 0, stats });
            } else if (msg.type === 'GET_STATS') {
                chrome.runtime.sendMessage({
                    type: 'STATS_RESPONSE',
                    filteredCount,
                    enabled,
                    stats
                });
            }
        });
    }

    // MutationObserver + rAF 防抖
    let rafId;
    const observer = new MutationObserver(() => {
        if (rafId) cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(cleanSpam);
    });

    function startEngine() {
        if (enabled) cleanSpam();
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