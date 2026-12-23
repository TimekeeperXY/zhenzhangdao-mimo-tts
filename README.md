# 向光配音工作站

一套本地优先的 MiMo-V2.5-TTS 配音工作站。界面使用「向光而行」VI 的深藏蓝、亮蓝、暖黄色星芒和大留白语言，API Key 只写入本机 `data/config.json`。

## 启动

需要 Node.js 18 或更新版本。

```bash
npm start
```

然后打开 <http://localhost:5173>，在右上角设置中填写 MiMo API Key。

## Windows 桌面版

项目已提供 Electron 桌面入口。安装依赖后可以直接启动独立窗口：

```bash
npm install
npm run desktop
```

桌面版使用向光而行 VI 风格的专属图标，包含蓝色光束和暖黄色星芒元素。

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

安装包会输出到 `release/`。桌面版会在 Electron 窗口中启动内置本地服务，用户不需要手动运行 Node 服务。桌面版的配置和音色数据会保存在 Windows 用户目录下的应用数据目录中。

## 已实现

- 五个工作区分别是 `语音合成`、`音色设计`、`音色克隆`、`多人对话`、`音色库`
- `语音合成` 只使用音色库中的预置或自定义音色，配合风格指令生成播报文本
- `音色设计` 使用 `mimo-v2.5-tts-voicedesign` 生成试听，用户满意后手动保存到音色库
- `音色克隆` 支持上传 WAV / MP3 或浏览器现场录音，生成试听后手动保存到音色库
- 多人对话脚本支持增删说话人、配置音色、逐句选择说话人、逐句风格指令、上下移动、批量生成和合并完整 WAV
- WAV 音频试听和下载
- MCP Streamable HTTP 风格 JSON-RPC 入口 `http://localhost:5173/mcp`

## MCP 接入

把下面地址配置给支持 MCP 的本地 Agent：

```text
http://localhost:5173/mcp
```

暴露的工具有 `synthesize_speech`、`list_voices`、`save_voice` 和 `render_dialogue`。如果 Agent 需要手写配置，可使用：

```json
{
  "mcpServers": {
    "xiangguang-voice-station": {
      "url": "http://localhost:5173/mcp"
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

音色设计和音色克隆接口按 MiMo 文档使用非流式 WAV 调用。MiMo 返回的 base64 音频会直接回传给本地浏览器播放，项目本身不会把音频上传到其他服务。克隆样本会保存在本地 `data/voices.json`，文件可能较大，建议不要提交到 Git。

