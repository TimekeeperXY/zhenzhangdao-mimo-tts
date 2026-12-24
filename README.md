# 真涨岛配音工作站

一套本地优先的 MiMo-V2.5-TTS 配音工作站。由武汉向光而行科技有限公司开发，API Key 只写入本机 `data/config.json`。

## 启动

需要 Node.js 18 或更新版本。

```bash
npm start
```

打开 <http://127.0.0.1:5173>。首次启动会显示五页导览，跳过后也可以在每个页面右上角点击「如何使用本功能」。

在「工作站设置」里展开密钥申请步骤。打开 [MiMo 开放平台的 API Keys 页面](https://mimo.mi.com/platform/console/api-keys)，注册或登录小米账号后创建按量付费密钥，立即复制并粘贴到工作站。保留默认 API 地址，保存后生成一句短文本验证。生成和无本地样音的首次试听可能消耗额度。

## Windows 桌面版

项目已提供 Electron 桌面入口。安装依赖后可以直接启动独立窗口：

```bash
npm install
npm run desktop
```

桌面版使用真涨岛公众号 Logo。旧版用户继续使用已有的向光配音工作站数据目录，MCP 服务标识保持不变。

构建 Windows 安装包：

```bash
npm run dist:win
```

如果 GitHub 访问不稳定，可以先设置 electron-builder 镜像再构建：

```powershell
$env:ELECTRON_MIRROR = "https://npmmirror.com/mirrors/electron/"
$env:ELECTRON_BUILDER_BINARIES_MIRROR = "https://npmmirror.com/mirrors/electron-builder-binaries/"
$env:CSC_IDENTITY_AUTO_DISCOVERY = "false"
npm run dist:win -- --publish never
```

安装包会输出到 `release/`。交互式安装完成后会打开随包提供的 `welcome/index.html`，展示真涨岛公众号二维码。静默安装和自动更新跳过欢迎页。桌面版会在 Electron 窗口中启动内置本地服务，用户不需要手动运行 Node 服务。桌面版的配置和音色数据会保存在 Windows 用户目录下的应用数据目录中。

## 已实现

- 五个工作区分别是 `语音合成`、`音色设计`、`音色克隆`、`多人对话`、`音色库`
- `语音合成` 只使用音色库中的预置或自定义音色，配合风格指令生成播报文本
- `音色设计` 使用 `mimo-v2.5-tts-voicedesign` 生成试听，用户满意后手动保存到音色库
- `音色克隆` 支持上传 WAV / MP3 或浏览器现场录音，生成试听后手动保存到音色库
- 多人对话脚本支持增删说话人、配置音色、逐句选择说话人、逐句风格指令、上下移动、批量生成和合并完整 WAV
- WAV 音频试听和下载
- MCP Streamable HTTP 风格 JSON-RPC 入口 `http://127.0.0.1:5173/mcp`

## MCP 接入

保持工作站运行，点击侧栏「获取接入指令 → 复制接入指令」，粘贴给本机支持 Streamable HTTP 的 Agent。让它配置服务并用 tools/list 验证四个工具。不要将 MiMo 密钥发给 Agent。桌面版会在端口被占用时切换端口，此时重新复制指令。默认地址如下

```text
http://127.0.0.1:5173/mcp
```

暴露的工具有 `synthesize_speech`、`list_voices`、`save_voice` 和 `render_dialogue`。如果 Agent 需要手写配置，可使用：

```json
{
  "mcpServers": {
    "xiangguang-voice-station": {
      "url": "http://127.0.0.1:5173/mcp"
    }
  }
}
```

## API 路由

- `GET /api/config` 查看连接状态
- `PUT /api/config` 保存 `apiKey`、`baseUrl` 和默认模型
- `GET /api/voices` 获取内置与自定义音色
- `POST /api/voices` 保存自定义音色
- `POST /api/tts` 生成单段语音
- `POST /api/dialogue/render` 按顺序批量生成对话

## 注意

音色设计和音色克隆接口按 MiMo 文档使用非流式 WAV 调用。MiMo 返回的 base64 音频会直接回传给本地浏览器播放，生成克隆语音时会将样本发送至配置的模型服务，请仅使用本人或已获授权的声音。克隆样本会保存在本地 `data/voices.json`，文件可能较大，建议不要提交到 Git。
