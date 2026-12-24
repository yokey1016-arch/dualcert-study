# 双证备考台 · DualCert Studio（Web + iOS PWA + 原生 SwiftUI iOS App）

专为同时备考 **信息系统项目管理师（软考高项 · 第4版 · 三科）** 与 **NVIDIA NCP-AAI · Agentic AI** 打造的动态备考与打卡平台。不推课程，只聚焦：**报名/考试时间提醒**、**按实际空闲时间灵活排程**、**今天学什么**、**今天怎么学**、**随堂自检与打卡**。

## 1. 网页端 & iPhone 立即安装使用（iOS PWA）
```bash
node server.mjs
```
- **电脑端**：打开 `http://127.0.0.1:5178`（或直接双击 `index.html`）
- **iPhone 立刻用**：确保手机和 Mac 连同一 Wi-Fi，用 Safari 打开启动日志里打印的局域网地址（如 `http://192.168.3.202:5178`），点击底部分享按钮 → **「添加到主屏幕」**，即可获得全屏无地址栏、自带 iOS 底部标签栏的手机端体验。

## 2. 原生 SwiftUI iOS App（`ios/DualCertApp`）
- 完整 iOS 17+ SwiftUI 工程位于 `ios/DualCertApp/DualCertApp.xcodeproj`，包含：
  - 共享全量 55 天高项（含第4版24章 + 运筹学 + 论文通关）+ 42 天 NCP-AAI 精学库（`Resources/curriculum.json`）
  - 同源动态时间微调与计划重排引擎（`AdaptiveScheduler.swift`）
  - iOS 系统级锁屏本地推送提醒（`UNUserNotificationCenter`，涵盖报名开启/截止预警、考试倒计时、每日固定打卡提醒）
  - 与网页端互通的 JSON 备份导出/恢复
- 详见 [ios/DualCertApp/README.md](ios/DualCertApp/README.md)。

## 3. 核心特性
- **动态时间微调 & 计划自动重排**：
  - 不手动调整时，自动采用系统根据剩余天数算出的**默认推荐时长**（工作日 / 周末自动区分，也可自定义锁定）。
  - 随时一键微调今日实际空闲（`25m 碎片` / `45m 忙碌` / `90m 标准` / `150m 冲刺` 或滑块 15~210m）：
    - 时间紧张：自动优先保距考更紧迫的科目并切入 **⚡ 精简微学模式**，另一科平滑顺延（可一键展开）。
    - 时间充裕：自动拉入下一节超前加餐并刷新预计完工日期。
  - 「动态计划」页每条未学任务实时展示 **预计学习日期** 与 **考前缓冲天数**。
