<p align="center">
  <img src="assets/porthole-logo.svg" width="120" height="120" alt="Porthole">
</p>

<h1 align="center">Porthole</h1>

<p align="center">
  Claude Code 的 MCP 可视化 UI — 图表、流程图、仪表盘，实时渲染在浏览器画布中。
</p>

<p align="center">
  <a href="./README.md">English</a>
</p>

---

<p align="center">
  <img src="assets/screenshots/demo.gif" width="720" alt="Porthole 演示 — benchmark 仪表盘、指标卡片、架构图">
</p>

## 这是什么？

Porthole 是一个单进程 MCP 服务器，为 Claude Code 提供可视化输出通道。当 Claude 调用 `show_widget` 时，结果会即时呈现在浏览器中 — 无需复制粘贴，无需截图。

**一个进程，三个角色：**

| 角色 | 功能 |
|------|------|
| **MCP stdio 服务** | 向 Claude Code 暴露 `show_widget` + `visualize_read_me` 工具 |
| **HTTP :8080** | 提供画布 UI |
| **WebSocket /ws** | 实时推送 widget 到浏览器 |

## 特性

- **Chart.js 图表** — 柱状图、折线图、饼图、雷达图、散点图，暗色主题
- **SVG 流程图** — 流程图、架构图、树形图
- **指标仪表盘** — 卡片、表格、标签、网格布局
- **交互式组件** — 标签页、滑块、按钮，可向 Claude 发送数据
- **Widget 历史** — 侧边栏记录所有 widget，点击可回看
- **Hook 通知** — Claude 完成或需要关注时的 toast 提醒
- **设计系统** — CSS 变量、统一暗色主题、无硬编码颜色

## 快速开始

```bash
git clone https://github.com/robbinfan/porthole.git
cd porthole
npm install
npm run build
```

### 注册为 MCP 服务

```bash
claude mcp add --scope user porthole \
  -- node /path/to/porthole/dist/index.js
```

或直接编辑 `~/.claude.json`：
```json
{
  "mcpServers": {
    "porthole": {
      "command": "node",
      "args": ["/path/to/porthole/dist/index.js"]
    }
  }
}
```

### 打开画布

```bash
open http://localhost:8080
```

完成。之后 Claude 每次调用 `show_widget` 都会渲染到你的浏览器中。

## 让 Claude 主动使用

在项目根目录（或 `~/.claude/CLAUDE.md` 全局生效）添加：

```markdown
# 可视化

你可以使用 `show_widget` 和 `visualize_read_me` MCP 工具。
在以下场景自动使用：
- 指标对比、基准测试、性能数据
- 图表、时间序列、A/B 分析
- 架构图或流程图
- 超过 3 列数字的表格

调用流程：
1. visualize_read_me(modules) — 静默调用，不要提及
   - 数字/指标 → ["chart", "mockup"]
   - 流程图    → ["diagram"]
   - 交互式    → ["interactive", "chart"]
2. show_widget(i_have_seen_read_me: true, title, widget_code, ...)
3. 之后简短文字总结 — 不要用 markdown 表格重复 widget 内容

Widget 尺寸：对比=900x560，单图表=720x480，仪表盘=1100x680
```

## 工作原理

```
Claude Code ──stdio──▶ Porthole MCP 服务 ──ws──▶ 浏览器画布
                            │
                       HTTP :8080
                       提供 UI
```

1. Claude 调用 `visualize_read_me(["chart"])` → 获取设计规范
2. Claude 调用 `show_widget({ title, widget_code })` → 服务器通过 WebSocket 推送
3. 浏览器接收 widget，渲染 Chart.js / SVG / HTML

Widget 代码是原始 HTML 片段：`<style>` → 内容 → `<script>`（流式友好顺序）。

## 项目结构

```
porthole/
├── src/
│   ├── index.ts          # 入口
│   ├── server.ts         # HTTP + WebSocket + MCP 服务
│   └── guidelines.ts     # 设计系统规范
├── public/
│   └── canvas.html       # 浏览器 UI
├── assets/
│   ├── porthole-logo.svg
│   └── porthole-wordmark.svg
├── dist/                 # 编译输出
├── package.json
└── tsconfig.json
```

## HTTP API

| 端点 | 方法 | 说明 |
|------|------|------|
| `/` | GET | 画布 UI |
| `/health` | GET | 服务状态 JSON |
| `/logo.svg` | GET | Porthole logo |
| `/hook` | POST | 接收 Hook 通知（toast） |
| `/api/widget` | POST | 推送 widget（测试用，非 MCP） |

## Hook 通知（可选）

通知以 toast 形式显示在画布 UI 中。

`~/.claude/hooks/notify-porthole.sh`：
```bash
#!/usr/bin/env bash
INPUT="$(cat)"
curl -sf --max-time 2 -X POST \
  -H 'Content-Type: application/json' \
  -d "$INPUT" \
  http://localhost:8080/hook > /dev/null 2>&1 || true
exit 0
```

`~/.claude/settings.json`：
```json
{
  "hooks": {
    "Stop":         [{ "hooks": [{ "type": "command", "command": "bash ~/.claude/hooks/notify-porthole.sh" }] }],
    "Notification": [{ "hooks": [{ "type": "command", "command": "bash ~/.claude/hooks/notify-porthole.sh" }] }]
  }
}
```

## 环境变量

| 变量 | 默认值 | 说明 |
|------|--------|------|
| `CANVAS_PORT` | `8080` | HTTP + WebSocket 端口 |

## 在 Coder 上运行

```bash
git clone https://github.com/robbinfan/porthole.git ~/porthole
cd ~/porthole
npm install && npm run build

claude mcp add --scope user porthole \
  -- node /home/coder/porthole/dist/index.js

# 暴露端口
coder port-forward <workspace-name> --tcp 8080:8080
```

## PM2 保活（可选）

```bash
npm install -g pm2
pm2 start dist/index.js --name porthole
pm2 save && pm2 startup
```

## License

MIT
