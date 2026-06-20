(function() {
    'use strict';
    const blackList = [
        '主页', '门槛', '空降', '同城', '吃瓜', '看片', '绿帽',
        't.me/', 'OnlyFans', '加薇', 'V信', '威信', '留V',
        '💦', '🔞', '🍑', '点我', '置顶'
    ];
    function cleanSpam() {
        const commentRows = document.querySelectorAll('div[data-testid="cellInnerDiv"]');
        commentRows.forEach(row => {
            if (row.getAttribute('data-spam-checked') === 'true') return;
            const textContent = row.innerText;
            if (!textContent) return;
            const hasSpamKeyword = blackList.some(keyword => textContent.includes(keyword));
            if (hasSpamKeyword) {
                row.style.display = 'none';
            }
            row.setAttribute('data-spam-checked', 'true');
        });
    }
    let timer = null;
    function domChangeHandler() {
        if (timer) clearTimeout(timer);
        timer = setTimeout(cleanSpam, 50);
    }
    const observer = new MutationObserver(domChangeHandler);
    observer.observe(document.body, { childList: true, subtree: true });
    cleanSpam();
})();