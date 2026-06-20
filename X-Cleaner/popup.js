/**
 * X-Cleaner Popup 控制面板 v2.2
 * 功能：开关、关键词管理、统计面板（含分类）、高级设置、导入导出
 */

// 默认关键词
const DEFAULT_KEYWORDS = [
    '主页', '门槛', '空降', '同城', '吃瓜', '看片', '绿帽',
    't.me/', 'OnlyFans', '加薇', 'V信', '威信', '留V',
    '💦', '🔞', '🍑', '点我', '置顶'
];

// 默认高级设置
const DEFAULT_SETTINGS = {
    checkUsername: true,
    emojiDensity: true,
    skipVerified: true,
    linkDetection: true
};

// DOM 元素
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

// 高级设置
const setCheckUsername = document.getElementById('setCheckUsername');
const setEmojiDensity = document.getElementById('setEmojiDensity');
const setSkipVerified = document.getElementById('setSkipVerified');
const setLinkDetection = document.getElementById('setLinkDetection');

// 分类统计
const statKw = document.getElementById('statKw');
const statUsr = document.getElementById('statUsr');
const statEmoji = document.getElementById('statEmoji');
const statLink = document.getElementById('statLink');

// 当前状态
let currentKeywords = [];
let isEnabled = true;
let currentSettings = { ...DEFAULT_SETTINGS };

function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    setTimeout(() => toastEl.classList.remove('show'), 1500);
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

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

/**
 * 读取当前设置状态
 */
function readSettings() {
    return {
        checkUsername: setCheckUsername.checked,
        emojiDensity: setEmojiDensity.checked,
        skipVerified: setSkipVerified.checked,
        linkDetection: setLinkDetection.checked
    };
}

/**
 * 应用设置到 UI
 */
function applySettingsUI(settings) {
    setCheckUsername.checked = settings.checkUsername;
    setEmojiDensity.checked = settings.emojiDensity;
    setSkipVerified.checked = settings.skipVerified;
    setLinkDetection.checked = settings.linkDetection;
}

/**
 * 保存配置到 chrome.storage 并通知 content script
 */
function saveConfig(config) {
    chrome.storage.local.set(config, () => {
        if (config.enabled !== undefined) updateIcon(config.enabled);

        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
            if (tabs[0] && tabs[0].url && (tabs[0].url.includes('x.com') || tabs[0].url.includes('twitter.com'))) {
                chrome.tabs.sendMessage(tabs[0].id, {
                    type: 'CONFIG_UPDATE',
                    enabled: config.enabled !== undefined ? config.enabled : isEnabled,
                    keywords: config.keywords || currentKeywords,
                    settings: config.settings || currentSettings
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

/**
 * 更新分类统计显示
 */
function updateStatsBreakdown(stats) {
    statKw.textContent = stats.keyword || 0;
    statUsr.textContent = stats.username || 0;
    statEmoji.textContent = stats.emoji || 0;
    statLink.textContent = stats.link || 0;
}

/**
 * 从 chrome.storage 加载配置
 */
function loadConfig() {
    chrome.storage.local.get(
        ['enabled', 'keywords', 'filteredCount', 'settings', 'stats'],
        (data) => {
            isEnabled = typeof data.enabled === 'boolean' ? data.enabled : true;
            currentKeywords = Array.isArray(data.keywords) && data.keywords.length > 0
                ? data.keywords : [...DEFAULT_KEYWORDS];
            if (data.settings && typeof data.settings === 'object') {
                currentSettings = { ...DEFAULT_SETTINGS, ...data.settings };
            }

            toggleSwitch.checked = isEnabled;
            filteredCountEl.textContent = data.filteredCount || 0;
            renderKeywords(currentKeywords, DEFAULT_KEYWORDS);
            applySettingsUI(currentSettings);
            updateIcon(isEnabled);
            if (data.stats) updateStatsBreakdown(data.stats);
        }
    );
}

// 开关切换
toggleSwitch.addEventListener('change', () => {
    isEnabled = toggleSwitch.checked;
    saveConfig({ enabled: isEnabled });
    showToast(isEnabled ? '已开启过滤' : '已关闭过滤');
});

// 高级设置开关
[setCheckUsername, setEmojiDensity, setSkipVerified, setLinkDetection].forEach(el => {
    el.addEventListener('change', () => {
        currentSettings = readSettings();
        saveConfig({ settings: currentSettings });
        showToast('设置已更新');
    });
});

// 添加关键词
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

// 删除关键词
keywordList.addEventListener('click', (e) => {
    if (e.target.classList.contains('remove')) {
        const index = parseInt(e.target.dataset.index);
        const removed = currentKeywords.splice(index, 1)[0];
        saveConfig({ keywords: currentKeywords });
        renderKeywords(currentKeywords, DEFAULT_KEYWORDS);
        showToast('已移除: ' + removed);
    }
});

// 恢复默认关键词
resetKeywordsBtn.addEventListener('click', () => {
    currentKeywords = [...DEFAULT_KEYWORDS];
    saveConfig({ keywords: currentKeywords });
    renderKeywords(currentKeywords, DEFAULT_KEYWORDS);
    showToast('已恢复默认关键词');
});

// 清零统计
resetStatsBtn.addEventListener('click', () => {
    filteredCountEl.textContent = '0';
    statKw.textContent = '0'; statUsr.textContent = '0';
    statEmoji.textContent = '0'; statLink.textContent = '0';
    chrome.storage.local.set({ filteredCount: 0, stats: { keyword: 0, username: 0, emoji: 0, link: 0 } });
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (tabs[0]) chrome.tabs.sendMessage(tabs[0].id, { type: 'RESET_STATS' });
    });
    showToast('统计已清零');
});

// 导出规则（含高级设置）
exportBtn.addEventListener('click', () => {
    const data = {
        keywords: currentKeywords,
        enabled: isEnabled,
        settings: currentSettings,
        exportTime: new Date().toISOString()
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'x-cleaner-rules.json'; a.click();
    URL.revokeObjectURL(url);
    showToast('规则已导出');
});

// 导入规则（含高级设置）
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
                    if (typeof data.enabled === 'boolean') {
                        isEnabled = data.enabled;
                        toggleSwitch.checked = isEnabled;
                    }
                    if (data.settings && typeof data.settings === 'object') {
                        currentSettings = { ...DEFAULT_SETTINGS, ...data.settings };
                        applySettingsUI(currentSettings);
                    }
                    saveConfig({ keywords: currentKeywords, enabled: isEnabled, settings: currentSettings });
                    renderKeywords(currentKeywords, DEFAULT_KEYWORDS);
                    showToast('已导入 ' + currentKeywords.length + ' 个关键词');
                } else {
                    showToast('文件格式无效');
                }
            } catch { showToast('文件解析失败'); }
        };
        reader.readAsText(file);
    };
    input.click();
});

// 初始化
loadConfig();

// 定时刷新统计（popup 打开期间）
setInterval(() => {
    chrome.storage.local.get(['filteredCount', 'stats'], (data) => {
        filteredCountEl.textContent = data.filteredCount || 0;
        if (data.stats) updateStatsBreakdown(data.stats);
    });
}, 2000);