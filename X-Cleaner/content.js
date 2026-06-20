(function () {
    'use strict';

    /**
     * X-Cleaner 核心过滤引擎 v2.3
     * 五层检测 + 折叠占位符 + 白名单/黑名单 + 页内浮动徽章
     */

    const TWEET_SELECTOR = 'div[data-testid="cellInnerDiv"]';
    const PROCESSED_ATTR = 'data-xc-checked';
    let uidCounter = 0;

    const DEFAULT_KEYWORDS = [
        '主页有惊喜', '看主页', '进主页', '低门槛', '无门槛',
        '空降', '同城约', '同城空降', '吃瓜群入口', '看片',
        't.me/', 'OnlyFans', '加薇', 'V信', '威信', '留V',
        '💦', '🔞', '🍑', '点我', '置顶', '绿帽'
    ];

    const EMOJI_REGEX = /[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{1F1E0}-\u{1F1FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F900}-\u{1F9FF}\u{1FA00}-\u{1FA6F}\u{1FA70}-\u{1FAFF}\u{200D}\u{FE0F}\u{00A9}\u{00AE}\u{2122}\u{2139}\u{2320}-\u{23FF}\u{2934}\u{2935}\u{25AA}\u{25AB}\u{25B6}\u{25C0}\u{25FB}-\u{25FE}\u{2B05}-\u{2B07}\u{2B1B}\u{2B1C}\u{2B50}\u{2B55}\u{3030}\u{303D}\u{3297}\u{3299}]/gu;

    const DEFAULT_SETTINGS = {
        checkUsername: true,
        emojiDensity: true,
        skipVerified: true,
        linkDetection: true,
        emojiThreshold: 3,
        linkThreshold: 2,
        collapsedMode: true,    // 折叠占位符模式
        showBadge: true         // 页内浮动徽章
    };

    let enabled = true;
    let spamRegex = buildRegex(DEFAULT_KEYWORDS);
    let filteredCount = 0;
    let settings = { ...DEFAULT_SETTINGS };
    let stats = { keyword: 0, username: 0, emoji: 0, link: 0 };
    let whitelist = [];
    let blacklist = [];

    // 浮动徽章 DOM
    let badgeEl = null;

    function buildRegex(keywords) {
        if (!keywords || keywords.length === 0) return null;
        const escaped = keywords.map(k => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
        return new RegExp(escaped.join('|'), 'i');
    }

    /**
     * 从 cellInnerDiv 中提取 @handle
     * @returns {string}
     */
    function extractHandle(row) {
        const text = row.innerText || '';
        const match = text.match(/@(\w{1,15})/);
        return match ? match[0].toLowerCase() : '';
    }

    /**
     * 提取用户名和显示名
     */
    function extractUserInfo(row) {
        const text = row.innerText || '';
        const handleMatch = text.match(/@(\w{1,15})/);
        const handle = handleMatch ? handleMatch[0] : '';

        const spans = row.querySelectorAll('span');
        let displayName = '';
        for (const span of spans) {
            const txt = span.textContent.trim();
            if (txt && txt.length > 1 && txt.length < 50 && !txt.startsWith('@') && !txt.startsWith('·')) {
                const parent = span.closest('div[dir]') || span.parentElement;
                if (parent && parent.querySelector('a[role="link"]')) {
                    displayName = txt;
                    break;
                }
            }
        }
        return { handle, displayName };
    }

    function isVerified(row) {
        return row.querySelector('[data-testid="icon-verified"]') !== null;
    }

    function countEmojis(text) {
        const matches = text.match(EMOJI_REGEX);
        return matches ? matches.length : 0;
    }

    function countLinks(row) {
        const links = row.querySelectorAll('a[href]');
        let count = 0;
        const seen = new Set();
        links.forEach(link => {
            const href = link.getAttribute('href') || '';
            if (href.startsWith('/') || href.includes('twitter.com') || href.includes('x.com')) return;
            if (!href || href === '#' || href.startsWith('#')) return;
            if (!seen.has(href)) { seen.add(href); count++; }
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

        const handle = extractHandle(row);

        // 0. 白名单优先：在名单中的账号直接放行
        if (handle && whitelist.includes(handle)) {
            return { isSpam: false, reason: '' };
        }

        // 0. 黑名单优先：在名单中的账号直接拦截
        if (handle && blacklist.includes(handle)) {
            return { isSpam: true, reason: 'blacklist' };
        }

        // 1. 关键词匹配
        if (spamRegex && spamRegex.test(text)) {
            return { isSpam: true, reason: 'keyword' };
        }

        // 2. 用户名/显示名检测
        if (settings.checkUsername) {
            const { displayName } = extractUserInfo(row);
            const userText = (handle + ' ' + displayName).trim();
            if (userText && spamRegex && spamRegex.test(userText)) {
                return { isSpam: true, reason: 'username' };
            }
        }

        // 3. 跳过认证账号
        if (settings.skipVerified && isVerified(row)) {
            return { isSpam: false, reason: '' };
        }

        // 4. Emoji 密度检测
        if (settings.emojiDensity) {
            const emojiCount = countEmojis(text);
            const textLength = text.replace(/\s/g, '').length;
            if (emojiCount >= settings.emojiThreshold) return { isSpam: true, reason: 'emoji' };
            if (textLength < 30 && emojiCount >= 2) return { isSpam: true, reason: 'emoji' };
        }

        // 5. 链接数量检测
        if (settings.linkDetection) {
            if (countLinks(row) >= settings.linkThreshold) return { isSpam: true, reason: 'link' };
        }

        return { isSpam: false, reason: '' };
    }

    /**
     * 创建折叠占位符
     */
    function createPlaceholder(row, reason) {
        const reasonText = { keyword: '关键词', username: '用户名', emoji: 'Emoji', link: '链接', blacklist: '黑名单' }[reason] || reason;
        const placeholder = document.createElement('div');
        placeholder.className = 'xc-placeholder';
        placeholder.setAttribute('data-xc-placeholder', 'true');
        placeholder.innerHTML = `
            <div style="
                display:flex;align-items:center;justify-content:space-between;
                padding:10px 16px;margin:0;
                background:rgba(29,185,84,0.06);
                border-left:3px solid #1dbd54;
                cursor:pointer;
                font-size:13px;color:#8899a6;
                transition:background 0.15s;
            " data-xc-expand="true">
                <span style="display:flex;align-items:center;gap:8px;">
                    <span style="
                        display:inline-flex;align-items:center;justify-content:center;
                        width:18px;height:18px;border-radius:50%;
                        background:#1dbd54;color:#fff;font-size:10px;
                    ">✓</span>
                    <span>X-Cleaner 已过滤 <b style="color:#1dbd54;">1</b> 条垃圾评论</span>
                    <span style="font-size:11px;color:#555;">(${reasonText})</span>
                </span>
                <span style="font-size:11px;color:#555;">点击查看 ▼</span>
            </div>
        `;

        // 点击展开
        placeholder.addEventListener('click', (e) => {
            if (e.target.closest('[data-xc-expand]')) {
                row.style.display = '';
                row.removeAttribute('data-xc-filtered');
                row.removeAttribute(PROCESSED_ATTR);
                placeholder.remove();
                updateBadge();
            }
        });

        return placeholder;
    }

    /**
     * 创建/更新浮动徽章
     */
    function ensureBadge() {
        if (badgeEl && document.body.contains(badgeEl)) return;
        badgeEl = document.createElement('div');
        badgeEl.id = 'xc-floating-badge';
        Object.assign(badgeEl.style, {
            position: 'fixed', bottom: '80px', right: '20px', zIndex: '9999',
            background: 'rgba(22,33,62,0.95)', border: '1px solid #1dbd54',
            borderRadius: '16px', padding: '6px 14px',
            fontSize: '12px', color: '#1dbd54', fontWeight: '600',
            cursor: 'pointer', boxShadow: '0 2px 12px rgba(0,0,0,0.3)',
            transition: 'opacity 0.3s', userSelect: 'none',
            whiteSpace: 'nowrap', fontFamily: '-apple-system,BlinkMacSystemFont,sans-serif'
        });
        badgeEl.textContent = 'X-Cleaner: 已过滤 0 条';
        badgeEl.title = '点击打开 X-Cleaner 控制面板';
        badgeEl.addEventListener('click', () => {
            chrome.runtime.sendMessage({ type: 'OPEN_POPUP' });
        });
        document.body.appendChild(badgeEl);
    }

    function updateBadge() {
        if (!settings.showBadge) {
            if (badgeEl) badgeEl.style.display = 'none';
            return;
        }
        ensureBadge();
        badgeEl.style.display = 'block';
        badgeEl.textContent = `X-Cleaner: 已过滤 ${filteredCount} 条`;
        if (filteredCount === 0) {
            badgeEl.style.opacity = '0';
        } else {
            badgeEl.style.opacity = '1';
        }
    }

    function removeBadge() {
        if (badgeEl) {
            badgeEl.remove();
            badgeEl = null;
        }
    }

    /**
     * 隐藏一条推文
     */
    function hideRow(row, reason) {
        row.style.display = 'none';
        row.setAttribute('data-xc-filtered', 'true');
        row.setAttribute('data-xc-reason', reason);

        if (settings.collapsedMode) {
            const placeholder = createPlaceholder(row, reason);
            row.parentNode.insertBefore(placeholder, row.nextSibling);
        }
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
                hideRow(row, result.reason);
                stats[result.reason] = (stats[result.reason] || 0) + 1;
                newFiltered++;
            }
        });

        if (newFiltered > 0) {
            filteredCount += newFiltered;
            chrome.storage.local.set({ filteredCount, stats });
            updateBadge();
        }
    }

    /**
     * 重新扫描所有推文
     */
    function rescan() {
        // 清除所有占位符
        document.querySelectorAll('[data-xc-placeholder]').forEach(p => p.remove());
        // 重置所有标记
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
        document.querySelectorAll('[data-xc-placeholder]').forEach(p => p.remove());
        document.querySelectorAll('[data-xc-filtered="true"]').forEach(row => {
            row.style.display = '';
        });
        updateBadge();
    }

    /**
     * 加载配置
     */
    function loadConfig() {
        chrome.storage.local.get(
            ['enabled', 'keywords', 'filteredCount', 'settings', 'stats', 'whitelist', 'blacklist'],
            (data) => {
                if (typeof data.enabled === 'boolean') enabled = data.enabled;
                if (Array.isArray(data.keywords) && data.keywords.length > 0) spamRegex = buildRegex(data.keywords);
                if (typeof data.filteredCount === 'number') filteredCount = data.filteredCount;
                if (data.settings && typeof data.settings === 'object') settings = { ...DEFAULT_SETTINGS, ...data.settings };
                if (data.stats && typeof data.stats === 'object') stats = { keyword: 0, username: 0, emoji: 0, link: 0, blacklist: 0, ...data.stats };
                if (Array.isArray(data.whitelist)) whitelist = data.whitelist.map(h => h.toLowerCase());
                if (Array.isArray(data.blacklist)) blacklist = data.blacklist.map(h => h.toLowerCase());
                startEngine();
            }
        );
    }

    /**
     * 监听消息
     */
    function listenForMessages() {
        chrome.runtime.onMessage.addListener((msg) => {
            if (msg.type === 'CONFIG_UPDATE') {
                if (typeof msg.enabled === 'boolean') enabled = msg.enabled;
                if (Array.isArray(msg.keywords)) spamRegex = buildRegex(msg.keywords);
                if (msg.settings && typeof msg.settings === 'object') {
                    settings = { ...settings, ...msg.settings };
                    if (msg.settings.showBadge !== undefined) {
                        if (msg.settings.showBadge && filteredCount > 0) {
                            ensureBadge();
                            updateBadge();
                        } else {
                            removeBadge();
                        }
                    }
                }
                if (Array.isArray(msg.whitelist)) whitelist = msg.whitelist.map(h => h.toLowerCase());
                if (Array.isArray(msg.blacklist)) blacklist = msg.blacklist.map(h => h.toLowerCase());
                if (enabled) {
                    rescan();
                } else {
                    showAll();
                }
            } else if (msg.type === 'RESET_STATS') {
                filteredCount = 0;
                stats = { keyword: 0, username: 0, emoji: 0, link: 0, blacklist: 0 };
                chrome.storage.local.set({ filteredCount: 0, stats });
                updateBadge();
            } else if (msg.type === 'GET_STATS') {
                chrome.runtime.sendMessage({
                    type: 'STATS_RESPONSE', filteredCount, enabled, stats
                });
            }
        });
    }

    // MutationObserver + rAF
    let rafId;
    const observer = new MutationObserver(() => {
        if (rafId) cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(cleanSpam);
    });

    function startEngine() {
        if (enabled) {
            cleanSpam();
            if (settings.showBadge && filteredCount > 0) {
                ensureBadge();
                updateBadge();
            }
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