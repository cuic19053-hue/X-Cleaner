---
AIGC:
    Label: "1"
    ContentProducer: 001191440300708461136T1XGW3
    ProduceID: d44e66813499cb9aac773fc80efeadbd_42dddc0a6ce111f1aa625254006c9bbf
    ReservedCode1: 8UD65np3aLsSi46XQgIPkan1zal51XGYcGw4xgLIV4zewJDKxp3Y7BoSdkZ0aboARSSCxsiUkjO646gKhWqOV87lgPgmBH5Su8+0aX3k2i/XbI6UDxB0CjKhh8/aiBHNNATqjUcVME9Zq2qBwVY3T/ClyfFrPQ39LHrYRp4P1lADMs966zZmRVV4dns=
    ContentPropagator: 001191440300708461136T1XGW3
    PropagateID: d44e66813499cb9aac773fc80efeadbd_42dddc0a6ce111f1aa625254006c9bbf
    ReservedCode2: 8UD65np3aLsSi46XQgIPkan1zal51XGYcGw4xgLIV4zewJDKxp3Y7BoSdkZ0aboARSSCxsiUkjO646gKhWqOV87lgPgmBH5Su8+0aX3k2i/XbI6UDxB0CjKhh8/aiBHNNATqjUcVME9Zq2qBwVY3T/ClyfFrPQ39LHrYRp4P1lADMs966zZmRVV4dns=
---

# X-Cleaner 🧹

> 极简、高性能的推特 (X.com) 智能净化引擎。

X-Cleaner 是一款专为 Web 端打造的推特评论区净化插件，通过高性能正则表达式实时拦截垃圾信息，还原极简的阅读体验。

## ⚡ 核心能力

- **语义清洗**：精准打击中文区高频出现的黄推、引流机器人及无意义垃圾内容。
- **丝滑性能**：采用 `requestAnimationFrame` 防抖与 DOM 预判机制，确保在无限滚动瀑布流中零卡顿，不影响页面性能。
- **极致轻量**：纯粹的前端渲染拦截，无任何后台请求，零 API 依赖。

## 📦 安装教程

1. **下载源码**：将本仓库代码克隆或下载至本地。
2. **进入管理页**：打开 Edge 或 Chrome 浏览器，访问 `chrome://extensions` 或 `edge://extensions`。
3. **开启模式**：点击右上角开关，开启 **开发者模式** (Developer mode)。
4. **加载插件**：点击 **加载已解压的扩展程序** (Load unpacked)，选择本项目文件夹即可。

## 🛠 自定义规则

只需用编辑器打开 `content.js`，修改 `SPAM_REGEX` 常量即可实时更新过滤逻辑：

```javascript
// 在此处添加你需要屏蔽的关键词或特征
const SPAM_REGEX = /关键词1|关键词2|Emoji特征/i;
```

## 📜 许可

MIT License
*（内容由AI生成，仅供参考）*
