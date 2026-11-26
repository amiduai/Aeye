# Aeye V1 技术架构与接口协议文档

> **版本**：V1.0  
> **日期**：2026-11-26  
> **技术栈**：Taro（微信小程序）+ Electron（跨平台桌面壳）+ TypeScript Core 服务引擎（纯局域网直连）

---

## 1. 架构设计原则

1. **核心与外壳彻底解耦**：本地 HTTP/WS 服务、外挂目录管理、Agent 适配器全部放在 `packages/core`，**严禁依赖任何 `electron` API**；未来 V2 用 Tauri 重写桌面端时，小程序端 0 改动、桌面端 React UI 直接复用。
2. **协议单一事实源（SSOT）**：所有 REST 请求体、响应体、WebSocket 事件、配对二维码格式统一定义在 `packages/protocol`。
3. **局域网零云端约束**：遵循微信小程序基础库 `2.4.0+` 同网段局域网 IP 豁免规范（使用安全高位端口 `19890`，绝不使用 `127.0.0.1` / `localhost`）。
4. **硬件友好预留**：上传接口同时支持标准 `multipart/form-data`（小程序）与裸 JPEG 二进制流（远期 ESP32-S3 眼镜硬件）。

---

## 2. 总体分层架构图

```mermaid
flowchart TB
    subgraph Mobile["手机端 · Taro 微信小程序 (apps/miniprogram)"]
        MP_UI["拍照 / 多选 / 外挂目录 / 会话选择 / 回复流"]
        MP_NET["网络层: Taro.scanCode · mDNS · Taro.uploadFile · Taro.connectSocket"]
        MP_UI --> MP_NET
    end

    subgraph LAN["同 Wi-Fi 局域网直连（不走云 · 端口 19890）"]
        HTTP["HTTP REST (Bearer Token)"]
        WS["WebSocket 实时事件推流"]
        MDNS["mDNS (_aeye._tcp) 局域网发现"]
    end

    subgraph Desktop["PC 桌面端 · Mac / Windows (apps/desktop)"]
        SHELL["极薄 Electron 托盘壳<br/>Tray · 二维码弹窗 · 原生目录选择器<br/>(V2 可整体平替为 Tauri)"]

        subgraph Core["核心引擎 packages/core（零 Electron 依赖）"]
            SRV["Fastify / Express + ws 服务端"]
            AUTH["Token 鉴权 & 多网卡 IP 采集"]
            MEDIA["图片管线: EXIF 正立 · MD5 去重 · 缩略图"]
            REG["Agent 适配器调度器"]
        end

        SHELL <-->|"IPC / 本地端口"| Core
    end

    subgraph Local["本机资产与 AI Agent"]
        INBOX["外挂目录 ~/AeyeInbox/<br/>按日期/批次落盘原图"]
        AGY["Antigravity (agy)"]
        CDX["Codex (codex)"]
        WB["WorkBuddy (workbuddy)"]
    end

    MP_NET <--> HTTP & WS & MDNS
    HTTP & WS & MDNS <--> SRV
    SRV --> AUTH
    SRV --> MEDIA --> INBOX
    SRV --> REG
    REG --> AGY & CDX & WB
```

---

## 3. 核心交互时序图

### 3.1 扫码配对与多网卡自动择优

```mermaid
sequenceDiagram
    participant PC as PC 桌面端 (Electron + Core)
    participant MP as Taro 微信小程序

    PC->>PC: 启动 Core 服务 (0.0.0.0:19890)<br/>生成随机 Token + 采集候选局域网 IP 列表
    PC->>PC: 展示二维码 aeye://pair?v=1&ips=...&port=19890&token=...
    MP->>PC: 用户扫码读取候选 IP 与 Token
    loop 并发探测所有候选 IP (超时 1500ms)
        MP->>PC: GET http://<ip>:19890/api/health (Bearer Token)
    end
    PC-->>MP: 200 OK { deviceName, platform, inboxPath }
    MP->>MP: 锁定最快响应的可达 IP 并缓存到本地 Storage
    MP->>PC: 建立 WS 连接 ws://<ip>:19890/ws?token=...
    MP->>PC: GET /api/agents (拉取本机已安装 Agent 列表)
    PC-->>MP: 返回 agy / codex / workbuddy 状态
```

### 3.2 拍照上传与会话注入

```mermaid
sequenceDiagram
    participant MP as Taro 微信小程序
    participant Core as PC Core 服务
    participant Inbox as 外挂目录 ~/AeyeInbox
    participant Agent as 本地 Agent CLI

    MP->>Core: POST /api/upload (multipart: file + batchId + source)
    Core->>Core: 校验 Token → EXIF 自动正立 → MD5 去重 → 生成缩略图
    Core->>Inbox: 写入 YYYY-MM-DD/batch_xxx/img_001.jpg
    Core-->>MP: 200 OK { imageId, filename, relativePath, duplicate }

    opt 用户开启「注入选中会话」或在目录页点击发送
        MP->>Core: POST /api/inject { agentId, sessionId, imageIds, prompt }
        Core-->>MP: 202 Accepted { taskId }
        Core->>Agent: spawn CLI (携带图片绝对路径 + --add-dir + prompt)
        loop 流式输出
            Agent-->>Core: stdout stream-json / jsonl chunk
            Core-->>MP: WS event: task.delta { taskId, text }
        end
        Agent-->>Core: 进程退出 (exitCode = 0)
        Core-->>MP: WS event: task.completed { taskId, summary }
    end
```

---

## 4. Monorepo 目录结构

```text
Aeye/
├── package.json                 # Yarn Workspaces 根配置
├── yarn.lock
├── docs/
│   ├── PRD-V1.md                # 产品需求文档
│   └── ARCHITECTURE-V1.md       # 本文档
├── packages/
│   ├── protocol/                # SSOT：前后端共用 TS 类型与接口契约
│   │   └── src/
│   │       ├── pairing.ts       # 二维码载荷与健康检查类型
│   │       ├── inbox.ts         # 图片、批次、目录结构类型
│   │       ├── agent.ts         # Agent 与 Session 统一模型
│   │       └── ws.ts            # WebSocket 推送事件协议
│   └── core/                    # 纯 Node/TS 核心引擎（零 Electron 依赖）
│       └── src/
│           ├── server.ts        # HTTP + WebSocket 服务入口
│           ├── auth.ts          # 随机 Token 管理与校验中间件
│           ├── network.ts       # 候选局域网 IP 筛选（过滤虚拟网卡）+ mDNS
│           ├── inbox.ts         # 外挂目录管理、EXIF 正立、MD5 去重、缩略图
│           └── adapters/
│               ├── types.ts     # AgentAdapter 统一接口
│               ├── antigravity.ts
│               ├── codex.ts
│               └── workbuddy.ts
├── apps/
│   ├── desktop/                 # Electron 跨平台极薄托盘壳
│   │   ├── src/
│   │   │   ├── main/            # Tray、BrowserWindow、原生目录选择器、拉起 Core
│   │   │   ├── preload/         # 极简 IPC 桥接
│   │   │   └── renderer/        # React 紧凑托盘面板（二维码/目录/Agent 状态/收图记录）
│   │   └── electron-builder.yml # 分架构打包与体积裁剪配置
│   └── miniprogram/             # Taro (React + TS) 微信小程序
│       └── src/
│           ├── pages/
│           │   ├── index/       # 首页：顶部 Agent/会话选择 + 拍照/多选 + 发送模式
│           │   ├── inbox/       # 外挂目录页：按批次网格浏览、多选回发、删除
│           │   ├── connect/     # 扫码配对 + mDNS 发现 + 局域网排查引导
│           │   └── task/        # Agent 实时回复流详情
│           └── services/        # LAN HTTP/WS 客户端封装
```

---

## 5. 接口协议规范（V1）

所有接口除配对前提示外，均须在 Header 携带 `Authorization: Bearer <token>`（WS 通过 query `?token=<token>` 传递）。

### 5.1 配对二维码格式
```text
aeye://pair?v=1&ips=192.168.31.88,192.168.31.89&port=19890&token=<32位随机串>&name=<主机名>
```

### 5.2 REST API 清单

| 方法与路径 | 用途 | 关键参数 / 返回 |
| :--- | :--- | :--- |
| `GET /api/health` | 连通性与鉴权探活 | 返回 `{ ok, version, deviceName, platform, inboxDir }` |
| `GET /api/agents` | 获取本机探测到的 Agent 状态 | 返回 `[{ id: 'antigravity'\|'codex'\|'workbuddy', name, available, binaryPath }]` |
| `GET /api/agents/:id/sessions` | 获取指定 Agent 最近会话列表 | Query `?limit=20`，返回 `[{ id, title, cwd, updatedAt }]` |
| `POST /api/upload` | 小程序上传图片（`multipart/form-data`） | 字段 `file`, `batchId?`, `source='miniprogram'`；返回 `{ imageId, batchId, path, thumbUrl, duplicate }` |
| `POST /api/upload/raw` | **硬件预留接口**（裸 JPEG 二进制流） | Header `Content-Type: image/jpeg`, `X-Aeye-Source: glasses`, `X-Aeye-Auto-Inject?: true` |
| `GET /api/inbox` | 分页获取外挂目录批次与图片列表 | Query `?date=&limit=50`，返回批次分组 + 缩略图相对 URL |
| `GET /api/inbox/thumb/:imageId` | 获取轻量缩略图（供小程序网格展示） | 返回 `image/jpeg`（宽度约 320px，避免小程序列表爆内存） |
| `DELETE /api/inbox/:imageId` | 删除外挂目录中指定图片 | 返回 `{ deleted: true }` |
| `POST /api/inject` | 将一批图片 + 指令注入目标 Agent 会话 | Body `{ agentId, sessionId: string \| 'new', cwd?, imageIds: string[], prompt: string }`；返回 `{ taskId }` |

### 5.3 WebSocket 推送事件（`ws://<ip>:19890/ws?token=...`）

```ts
type ServerEvent =
  | { type: 'inbox.updated'; batchId: string; imageId: string; source: 'miniprogram' | 'glasses' }
  | { type: 'task.started'; taskId: string; agentId: string; sessionId: string }
  | { type: 'task.delta'; taskId: string; text: string }
  | { type: 'task.completed'; taskId: string; sessionId: string; finalText: string }
  | { type: 'task.error'; taskId: string; message: string };
```

---

## 6. 三家 Agent 适配器实现方案（基于本机实测）

统一抽象接口 `AgentAdapter`：`detect()` / `listSessions(limit)` / `inject({ sessionId, cwd, imagePaths, prompt, onDelta })`。

| Agent | 探测命令 | 会话发现（只读） | 注图执行策略 |
| :--- | :--- | :--- | :--- |
| **Antigravity** | `agy` | 按修改时间扫描 `~/.gemini/antigravity/conversations/*.db`（`trajectory_meta`）并结合 `~/.gemini/antigravity/brain/<id>/.system_generated/logs/transcript.jsonl` 首条用户输入生成标题 | `agy -p --conversation <id> --add-dir <inboxDir> --output-format stream-json "<指令 + 图片绝对路径>"`（新建会话时不传 `--conversation`） |
| **Codex** | `codex` | 按修改时间扫描 `~/.codex/sessions/YYYY/MM/DD/rollout-*.jsonl`，读取第 1 行 `payload.id`、`payload.cwd`、`payload.timestamp` 及首条用户消息 | 新建会话：`codex exec -i <img1> -i <img2> --json "<prompt>"`；续聊：`codex exec resume <sessionId> --json "<指令 + 图片绝对路径>"`（Phase 0 实测确认 `-i` 在 `resume` 下的兼容性） |
| **WorkBuddy** | `workbuddy` | 只读查询 `~/.workbuddy/workbuddy.db` 的 `sessions` 表（`SELECT id, cwd, COALESCE(custom_title, title) AS title, last_activity_at FROM sessions WHERE deleted_at IS NULL ORDER BY last_activity_at DESC LIMIT ?`） | `workbuddy -p --resume <sessionId> --add-dir <inboxDir> --output-format stream-json "<指令 + 图片绝对路径>"` |

> **安全边界**：所有数据库查询一律使用 SQLite **只读模式（`mode=ro`）**，绝不直接写入三家 Agent 的内部数据库；会话写入全部走官方 CLI 接口完成。

---

## 7. 外挂目录与图片预处理设计

* **默认根目录**：`path.join(os.homedir(), 'AeyeInbox')`（桌面端可自定义路径）。
* **目录布局**：
  ```text
  ~/AeyeInbox/
  ├── 2026-11-26/
  │   └── batch_203015_a1b2/
  │       ├── 001.jpg
  │       └── 002.jpg
  └── .aeye/
      ├── index.json        # 图片元数据索引（id, md5, batchId, source, createdAt, path）
      └── thumbs/           # 320px 宽轻量缩略图缓存
  ```
* **预处理管线**：使用 `sharp` 完成 `rotate()`（自动按 EXIF 旋转正立）、生成 320px 缩略图、计算 MD5 哈希（同批次或近期重复图直接复用记录，避免重复落盘）。

---

## 8. Electron 体积控制与 V2 演进路线

1. **Electron V1 体积优化**：
   * macOS 分别打 `arm64` 与 `x64` 单架构 `.dmg`（不做双架构 Universal 合并）；
   * Windows 使用 NSIS + LZMA 最高压缩；
   * 打包钩子剔除除 `zh_CN` / `en` 外的 `.lproj` 语言包，严格排除 `devDependencies`，目标单架构包体控制在 **~75–100 MB**。
2. **V2 演进（零推翻成本）**：
   * **桌面端迁 Tauri**：保留 `packages/protocol`、`apps/miniprogram` 与桌面端 React UI，仅用 Rust 重写壳与 Core 服务，包体压至 **~10–15 MB**。
   * **公网云中转**：新增云端 WSS Relay，PC Core 服务增加一条外连隧道，突破局域网限制。
   * **眼镜硬件 + 蓝牙遥控开关**：基于开源 **OpenGlass**（XIAO ESP32S3 Sense + 自动对焦 OV5640 + 蓝牙指环快门），直接调用 V1 已预留的 `POST /api/upload/raw`。

---

## 9. 开发实施计划（Milestones）

* **Phase 0 · 技术探针（先验证风险，再铺代码）**：
  1. 实测本机 `agy` / `codex` / `workbuddy` 三家 CLI 的带图续聊命令与流式输出解析；
  2. 起一个最小局域网 HTTP 接收器 + Taro 最小上传页，在你真机微信（非调试模式/预览）实测同 Wi-Fi `Taro.uploadFile` 连通性。
* **Phase 1 · Monorepo 骨架 + Core 引擎 + Electron 托盘壳**：
  * 跑通 `packages/protocol`、`packages/core`（收图正立去重、外挂目录、三家适配器、WS 推流）与 `apps/desktop`（二维码托盘窗口 + 目录选择）。
* **Phase 2 · Taro 微信小程序**：
  * 完成扫码配对、Agent/会话选择、连拍多选上传、外挂目录网格浏览回发、实时回复展示。
* **Phase 3 · 全链路联调与打包**：
  * 真机全流程验收 + macOS `.dmg` 打包验证（附 Windows 打包脚本）。
