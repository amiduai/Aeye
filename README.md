# Aeye（万凡助手）

**Snap on your phone, paste straight into your Mac AI Coding Agent.**

中文简介：**Aeye** 是一套面向 AI Coding 工作流的跨端提效工具（Tauri v2 桌面端 + Node Core Sidecar + Taro 微信小程序/H5），让你在手机上拍照或选图，毫秒级直传到 Mac 上正在对话的 AI Agent（Claude Code / Codex / Antigravity / WorkBuddy）输入框中，并内置「UI 练眼」设计审美训练模块。

## Core Capabilities

- **Phone → Mac AI Agent Instant Paste**: Capture a photo, whiteboard sketch, error screen, or physical object on your phone and inject it directly into your active Mac AI session (`mac-session-paste.swift`).
- **Multi-Agent Adapters (`packages/core`)**: Native session adapters for Claude, Codex, Antigravity, and WorkBuddy over local WebSocket (`packages/protocol`).
- **Lightweight Desktop App (`apps/desktop`)**: Built with **Tauri v2 + Rust** for tiny memory footprint and native macOS window controls.
- **Mobile Companion (`apps/miniprogram`)**: Taro mini-program & H5 client with HUD capture, session switcher, file history, and UI Practice specimens.

## Monorepo Structure

```text
Aeye/
├── apps/
│   ├── desktop/        # Tauri v2 desktop app + macOS Swift paste helper
│   └── miniprogram/    # Taro WeChat Mini-Program & H5 mobile client
├── packages/
│   ├── core/           # Local WS server & AI Agent adapters
│   └── protocol/       # Shared WebSocket & Agent message schemas
└── docs/               # Architecture & protocol notes
```

## Quick Start

```bash
yarn install
# Start core sidecar & desktop dev
yarn dev
```

## License

MIT © [amiduai](https://github.com/amiduai)
