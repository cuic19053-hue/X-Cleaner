/**
 * X-Cleaner Popup 控制面板 v2.3
 * 功能：开关、关键词、高级设置、白名单/黑名单、分类统计、导入导出
 */

const DEFAULT_KEYWORDS = [
    '主页有惊喜', '看主页', '进主页', '低门槛', '无门槛',
    '空降', '同城约', '同城空降', '吃瓜群入口', '看片',
    't.me/', 'OnlyFans', '加薇', 'V信', '威信', '留V',
    '💦', '🔞', '🍑', '点我', '置顶', '绿帽'
];

const DEFAULT_SETTINGS = {
    checkUsername: true, emojiDensity: true, skipVerified: true, linkDetection: true,
    collapsedMode: true, showBadge: true
};

// DOM
const toggleSwitch = document.getElementById('toggleSwitch');
const filteredCountEl = document.getElementById('filteredCount');
const keywordCountEl = document.getElementById('keywordCount');
const keywordList = document.getElementById('keywordList');
const newKeywordInput = document.getElementById('newKeyword');
const addBtn = document.getElementById('addBtn');
const resetKeywordsBtn = document.getElementById('resetKeywords');
const resetStatsBtn = document.getElementById('resetStats');
const exportBtn = document.getElementById('exportBtn');
const importBtn = document.getElementById('importBtn');
const toastEl = document.getElementById('toast');

// Settings
const setCheckUsername = document.getElementById('setCheckUsername');
const setEmojiDensity = document.getElementById('setEmojiDensity');
const setSkipVerified = document.getElementById('setSkipVerified');
const setLinkDetection = document.getElementById('setLinkDetection');
const setCollapsedMode = document.getElementById('setCollapsedMode');
const setShowBadge = document.getElementById('setShowBadge');

// Stats
const statKw = document.getElementById('statKw');
const statUsr = document.getElementById('statUsr');
const statEmoji = document.getElementById('statEmoji');
const statLink = document.getElementById('statLink');
const statBl = document.getElementById('statBl');

// Whitelist
const wlHeader = document.getElementById('wlHeader');
const wlBody = document.getElementById('wlBody');
const wlList = document.getElementById('wlList');
const wlInput = document.getElementById('wlInput');
const wlAddBtn = document.getElementById('wlAddBtn');

// Blacklist
const blHeader = document.getElementById('blHeader');
const blBody = document.getElementById('blBody');
const blList = document.getElementById('blList');
const blInput = document.getElementById('blInput');
const blAddBtn = document.getElementById('blAddBtn');

// State
let currentKeywords = [];
let isEnabled = true;
let currentSettings = { ...DEFAULT_SETTINGS };
let currentWhitelist = [];
let currentBlacklist = [];

function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    setTimeout(() => toastEl.classList.remove('show'), 1500);
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// 标签渲染
function renderTags(container, items, tagClass) {
    container.innerHTML = '';
    items.forEach((item, index) => {
        const tag = document.createElement('span');
        tag.className = 'keyword-tag' + (tagClass ? ' ' + tagClass : '');
        tag.innerHTML = `${escapeHtml(item)}<span class="remove" data-index="${index}">&times;</span>`;
        container.appendChild(tag);
    });
}

function renderKeywords(keywords, defaults) {
    keywordList.innerHTML = '';
    const defaultSet = new Set(defaults);
    keywords.forEach((kw, index) => {
        const tag = document.createElement('span');
        tag.className = 'keyword-tag' + (defaultSet.has(kw) ? '' : ' custom');
        tag.innerHTML = `${escapeHtml(kw)}<span class="remove" data-index="${index}">&times;</span>`;
        keywordList.appendChild(tag);
    });
    keywordCountEl.textContent = keywords.length;
}

function readSettings() {
    return {
        checkUsername: setCheckUsername.checked,
        emojiDensity: setEmojiDensity.checked,
        skipVerified: setSkipVerified.checked,
        linkDetection: setLinkDetection.checked,
        collapsedMode: setCollapsedMode.checked,
        showBadge: setShowBadge.checked
    };
}

function applySettingsUI(s) {
    setCheckUsername.checked = s.checkUsername;
    setEmojiDensity.checked = s.emojiDensity;
    setSkipVerified.checked = s.skipVerified;
    setLinkDetection.checked = s.linkDetection;
    setCollapsedMode.checked = s.collapsedMode !== false;
    setShowBadge.checked = s.showBadge !== false;
}

function saveConfig(config) {
    chrome.storage.local.set(config, () => {
        if (config.enabled !== undefined) updateIcon(config.enabled);
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
            if (tabs[0] && tabs[0].url && (tabs[0].url.includes('x.com') || tabs[0].url.includes('twitter.com'))) {
                chrome.tabs.sendMessage(tabs[0].id, {
                    type: 'CONFIG_UPDATE',
                    enabled: config.enabled !== undefined ? config.enabled : isEnabled,
                    keywords: config.keywords || currentKeywords,
                    settings: config.settings || currentSettings,
                    whitelist: config.whitelist || currentWhitelist,
                    blacklist: config.blacklist || currentBlacklist
                });
            }
        });
    });
}

function updateIcon(enabled) {
    const suffix = enabled ? '' : '-off';
    chrome.action.setIcon({
        path: { '16': `icons/icon16${suffix}.png`, '48': `icons/icon48${suffix}.png`, '128': `icons/icon128${suffix}.png` }
    });
}

function updateStatsBreakdown(stats) {
    statKw.textContent = stats.keyword || 0;
    statUsr.textContent = stats.username || 0;
    statEmoji.textContent = stats.emoji || 0;
    statLink.textContent = stats.link || 0;
    statBl.textContent = stats.blacklist || 0;
}

// 规范化 handle（去空格、加 @、转小写）
function normalizeHandle(input) {
    let h = input.trim().replace(/^@/, '').toLowerCase();
    return h ? '@' + h : '';
}

function loadConfig() {
    chrome.storage.local.get(
        ['enabled', 'keywords', 'filteredCount', 'settings', 'stats', 'whitelist', 'blacklist'],
        (data) => {
            isEnabled = typeof data.enabled === 'boolean' ? data.enabled : true;
            currentKeywords = Array.isArray(data.keywords) && data.keywords.length > 0
                ? data.keywords : [...DEFAULT_KEYWORDS];
            currentSettings = { ...DEFAULT_SETTINGS, ...(data.settings || {}) };
            currentWhitelist = Array.isArray(data.whitelist) ? data.whitelist : [];
            currentBlacklist = Array.isArray(data.blacklist) ? data.blacklist : [];

            toggleSwitch.checked = isEnabled;
            filteredCountEl.textContent = data.filteredCount || 0;
            renderKeywords(currentKeywords, DEFAULT_KEYWORDS);
            applySettingsUI(currentSettings);
            renderTags(wlList, currentWhitelist, 'wl-tag');
            renderTags(blList, currentBlacklist, 'bl-tag');
            updateIcon(isEnabled);
            if (data.stats) updateStatsBreakdown(data.stats);
        }
    );
}

// 折叠面板
[wlHeader, blHeader].forEach(header => {
    header.addEventListener('click', () => {
        const body = header.nextElementSibling;
        const isOpen = body.classList.contains('open');
        body.classList.toggle('open', !isOpen);
        header.classList.toggle('open', !isOpen);
    });
});

// 开关
toggleSwitch.addEventListener('change', () => {
    isEnabled = toggleSwitch.checked;
    saveConfig({ enabled: isEnabled });
    showToast(isEnabled ? '已开启过滤' : '已关闭过滤');
});

// 高级设置
[setCheckUsername, setEmojiDensity, setSkipVerified, setLinkDetection, setCollapsedMode, setShowBadge].forEach(el => {
    el.addEventListener('change', () => {
        currentSettings = readSettings();
        saveConfig({ settings: currentSettings });
        showToast('设置已更新');
    });
});

// 关键词
function addKeyword() {
    const kw = newKeywordInput.value.trim();
    if (!kw) return;
    if (currentKeywords.includes(kw)) { showToast('关键词已存在'); return; }
    currentKeywords.push(kw);
    newKeywordInput.value = '';
    saveConfig({ keywords: currentKeywords });
    renderKeywords(currentKeywords, DEFAULT_KEYWORDS);
    showToast('已添加: ' + kw);
}
addBtn.addEventListener('click', addKeyword);
newKeywordInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') addKeyword(); });

keywordList.addEventListener('click', (e) => {
    if (e.target.classList.contains('remove')) {
        const removed = currentKeywords.splice(parseInt(e.target.dataset.index), 1)[0];
        saveConfig({ keywords: currentKeywords });
        renderKeywords(currentKeywords, DEFAULT_KEYWORDS);
        showToast('已移除: ' + removed);
    }
});

resetKeywordsBtn.addEventListener('click', () => {
    currentKeywords = [...DEFAULT_KEYWORDS];
    saveConfig({ keywords: currentKeywords });
    renderKeywords(currentKeywords, DEFAULT_KEYWORDS);
    showToast('已恢复默认关键词');
});

// 白名单
function addWhitelist() {
    const h = normalizeHandle(wlInput.value);
    if (!h) return;
    if (currentWhitelist.includes(h)) { showToast('已在白名单中'); return; }
    currentWhitelist.push(h);
    wlInput.value = '';
    saveConfig({ whitelist: currentWhitelist });
    renderTags(wlList, currentWhitelist, 'wl-tag');
    showToast('白名单已添加: ' + h);
}
wlAddBtn.addEventListener('click', addWhitelist);
wlInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') addWhitelist(); });

wlList.addEventListener('click', (e) => {
    if (e.target.classList.contains('remove')) {
        const removed = currentWhitelist.splice(parseInt(e.target.dataset.index), 1)[0];
        saveConfig({ whitelist: currentWhitelist });
        renderTags(wlList, currentWhitelist, 'wl-tag');
        showToast('已移除: ' + removed);
    }
});

// 黑名单
function addBlacklist() {
    const h = normalizeHandle(blInput.value);
    if (!h) return;
    if (currentBlacklist.includes(h)) { showToast('已在黑名单中'); return; }
    currentBlacklist.push(h);
    blInput.value = '';
    saveConfig({ blacklist: currentBlacklist });
    renderTags(blList, currentBlacklist, 'bl-tag');
    showToast('黑名单已添加: ' + h);
}
blAddBtn.addEventListener('click', addBlacklist);
blInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') addBlacklist(); });

blList.addEventListener('click', (e) => {
    if (e.target.classList.contains('remove')) {
        const removed = currentBlacklist.splice(parseInt(e.target.dataset.index), 1)[0];
        saveConfig({ blacklist: currentBlacklist });
        renderTags(blList, currentBlacklist, 'bl-tag');
        showToast('已移除: ' + removed);
    }
});

// 清零统计
resetStatsBtn.addEventListener('click', () => {
    filteredCountEl.textContent = '0';
    statKw.textContent = '0'; statUsr.textContent = '0';
    statEmoji.textContent = '0'; statLink.textContent = '0'; statBl.textContent = '0';
    chrome.storage.local.set({ filteredCount: 0, stats: { keyword: 0, username: 0, emoji: 0, link: 0, blacklist: 0 } });
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (tabs[0]) chrome.tabs.sendMessage(tabs[0].id, { type: 'RESET_STATS' });
    });
    showToast('统计已清零');
});

// 导出
exportBtn.addEventListener('click', () => {
    const data = {
        keywords: currentKeywords, enabled: isEnabled, settings: currentSettings,
        whitelist: currentWhitelist, blacklist: currentBlacklist,
        exportTime: new Date().toISOString()
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'x-cleaner-rules.json'; a.click();
    URL.revokeObjectURL(url);
    showToast('规则已导出');
});

// 导入
importBtn.addEventListener('click', () => {
    const input = document.createElement('input');
    input.type = 'file'; input.accept = '.json';
    input.onchange = (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (ev) => {
            try {
                const data = JSON.parse(ev.target.result);
                if (Array.isArray(data.keywords) && data.keywords.length > 0) {
                    currentKeywords = data.keywords;
                    if (typeof data.enabled === 'boolean') { isEnabled = data.enabled; toggleSwitch.checked = isEnabled; }
                    if (data.settings) { currentSettings = { ...DEFAULT_SETTINGS, ...data.settings }; applySettingsUI(currentSettings); }
                    if (Array.isArray(data.whitelist)) currentWhitelist = data.whitelist;
                    if (Array.isArray(data.blacklist)) currentBlacklist = data.blacklist;
                    saveConfig({ keywords: currentKeywords, enabled: isEnabled, settings: currentSettings, whitelist: currentWhitelist, blacklist: currentBlacklist });
                    renderKeywords(currentKeywords, DEFAULT_KEYWORDS);
                    renderTags(wlList, currentWhitelist, 'wl-tag');
                    renderTags(blList, currentBlacklist, 'bl-tag');
                    showToast('已导入 ' + currentKeywords.length + ' 个关键词');
                } else { showToast('文件格式无效'); }
            } catch { showToast('文件解析失败'); }
        };
        reader.readAsText(file);
    };
    input.click();
});

// 初始化
loadConfig();

// 定时刷新
setInterval(() => {
    chrome.storage.local.get(['filteredCount', 'stats'], (data) => {
        filteredCountEl.textContent = data.filteredCount || 0;
        if (data.stats) updateStatsBreakdown(data.stats);
    });
}, 2000);