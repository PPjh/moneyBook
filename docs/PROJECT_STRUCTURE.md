# 轻记账修改指南

Web 和安卓使用同一套页面。先在 `web/src/` 找到要改的功能，刷新预览即可看到效果。发布文件位于 `web/dist/`，安卓资源位于 `android/app/build/`，重新构建时会覆盖这两个目录里的产物。

## 按功能找文件

下表中的路径相对于 [web/src/](../web/src/)。相同功能在三个目录下尽量使用相同名字，交互事件放在对应的 `*-events.js`。

| 功能 | 页面与样式 | 脚本 |
| --- | --- | --- |
| 首页收支、预算和明细 | views/ledger.html、styles/overview.css、styles/ledger.css | scripts/ledger.js、scripts/budget.js |
| 收支日历与按日补记 | views/ledger.html、styles/calendar.css | scripts/calendar.js、scripts/calendar-events.js |
| 搜索与分类选择 | styles/search-list.css、styles/picker.css | scripts/search.js、scripts/ledger-events.js |
| 记一笔、金额计算 | views/entry.html、styles/entry.css | scripts/entry.js、scripts/amounts.js、scripts/entry-events.js |
| 统计与排行 | views/statistics.html、styles/statistics.css | scripts/statistics.js、scripts/statistics-events.js |
| 我的、主题和设置 | views/settings.html、styles/settings.css、styles/settings-layout.css | scripts/settings.js、scripts/settings-events.js |
| 备份和恢复 | views/backups.html、styles/backups.css | scripts/backup-data.js、scripts/backup-folder.js、scripts/backup-panel.js |
| 全局主题、布局和窄屏 | styles/base.css、styles/layout.css、styles/responsive.css | scripts/navigation.js、scripts/startup.js |

- 分类和图表配色在 [config.js](../web/src/scripts/config.js)。更名时核对 `categories.js`、历史记录搜索和安卓 `Ledger.java` 的兼容规则。
- Web 读写与状态在 `scripts/storage.js`、`scripts/state.js`。更改数据结构前检查[备份格式](BACKUP_FORMAT.md)。
- 安卓桥接在 [native-adapter.js](../android/app/src/main/web/native-adapter.js)。[Java 目录](../android/app/src/main/java/io/github/ppjh/moneybook/) 中的 `MainActivity` 连接 WebView，`LedgerDatabase` 管理 SQLite，`NativeFiles` 管理文件，`BiometricAuth` 处理指纹验证。

## 新增页面或脚本

1. 在对应目录添加文件。文件名使用小写英文字母和连字符。
2. 在 [入口模板](../web/src/index.html) 的对应位置单独写一行，如 `@@scripts/budget.js@@`。标记从行首开始，不嵌套。脚本共用一个函数作用域，先定义功能，再绑定事件，最后启动。CSS 按入口顺序加载。
3. 页面片段会合入单个 HTML，无需另加网络请求。若新增独立图标等资源，同步检查 `web/compose.mjs`、`web/src/sw.js`、`android/app/build.gradle` 和工作流的路径列表。

## 开发与发布

在仓库根目录运行以下命令。预览服务持续运行，可在另一个终端执行检查。

```sh
node web/serve.mjs
node web/build.mjs
node web/check.mjs
```

预览按请求读取源码。发布时更新 [web/version.txt](../web/version.txt)，构建自动填入页面、备份和离线缓存的版本。安卓版本单独在 [app/build.gradle](../android/app/build.gradle) 更新 `versionName` 与 `versionCode`。

本机 Node 打包和浏览器检查共用 [compose.mjs](../web/compose.mjs)。Android Studio 使用 Gradle 的 `prepareSharedUi` 合成相同页面，GitHub Actions 逐字节比较 APK 内页面与 Web 构建产物。更改模板语法时同时调整这两个入口。

详见 [Web 预览与浏览器测试](../web/README.md)、[安卓构建](../android/README.md) 和 [发布流程](PROJECT_MANAGEMENT.md)。
