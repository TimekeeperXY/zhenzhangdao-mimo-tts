const lessons = {
  synth: ['语音合成', '从一句旁白开始', [
    ['连接 MiMo', '点击「工作站设置」查看密钥申请步骤，填入 API Key 并保存。'],
    ['选音色，写台词', '选择音色，在风格指令里写「温柔，稍慢」，再把要读的内容填入播报文本。'],
    ['生成并试听', '点击「生成语音」，在试听结果中播放。调整风格后可重新生成，满意后下载 WAV。']
  ]],
  design: ['音色设计', '用文字描述一个新声音', [
    ['给音色起名', '例如「午夜电台」。名称可以帮你在音色库里找到它。'],
    ['描述声音', '写清音色、语速和情绪，例如「声线低沉，语速舒缓，说话带一点笑意」。'],
    ['用短句试音', '填写试听文本并点击「生成试听」。满意后手动保存到音色库，否则可修改描述再试。']
  ]],
  clone: ['音色克隆', '用一段录音试读新台词', [
    ['准备授权录音', '只使用本人或已获授权的声音。选择清晰的单人干声，避免背景音乐和混响。'],
    ['上传或录制', '填写名称，上传 WAV 或 MP3，也可以允许麦克风权限，录一段话后停止。'],
    ['生成并保存', '填写新的试听文本，按需添加风格。点击「生成试听」会将样本发送到配置的 API。满意后保存到音色库。']
  ]],
  dialogue: ['多人对话', '让不同角色轮流开口', [
    ['分配角色', '在说话人列表里填写角色名，为每位角色选择音色。人数不够时点击「添加说话人」。'],
    ['逐句写脚本', '每句选择说话人，输入台词和风格指令。用上下箭头调整顺序。'],
    ['检查并合并', '点击「生成整段对话」，逐句试听。确认每句都已生成，再合并完整音频并下载 WAV。']
  ]],
  library: ['音色库', '试听、挑选和管理声音', [
    ['比较样音', '点击「试听」，再次点击可停止。切换音色会自动停止上一段。'],
    ['了解试听用量', '有保存样音时直接播放。没有样音时首次试听会调用 MiMo，可能消耗额度。当前会话可复用缓存。'],
    ['选用喜欢的声音', '点击「使用」回到语音合成。设计和克隆后保存的声音位于「我的音色」，也能在多人对话中选择。']
  ]]
};

export function agentPrompt(origin) {
  return `请为当前 AI Agent 客户端接入本机的「真涨岛配音工作站」。
服务名 xiangguang-voice-station，传输方式 Streamable HTTP，服务地址 ${origin}/mcp。
1. 按你所在客户端支持的配置格式添加或更新这一项，保留其它服务。无需启动子进程，不要索取或写入 MiMo API Key。
2. 如果没有配置权限，请给我该客户端的具体操作步骤和可直接粘贴的配置。如果需要重启，请先提醒我。
3. 接入后初始化连接并用 tools/list 核对 list_voices、synthesize_speech、save_voice、render_dialogue，告诉我实际检测结果。仅验证连接，不要生成音频或修改音色。
4. 如果失败，检查工作站是否运行、端口是否一致，以及你能否访问本机回环地址。不要把服务暴露到公网。`;
}

export function setupGuides(state, api) {
  const el = id => document.getElementById(id);
  const guide = el('guide');
  const pages = Object.keys(lessons);
  function show(index, tour) {
    const [name, title, steps] = lessons[pages[index]];
    const last = index === pages.length - 1;
    guide.innerHTML = `
      <div class="dialog-head"><div><div class="eyebrow">${tour ? '新手导览 · ' + (index+1) + ' / ' + pages.length + '　' : ''}${name}</div>
      <h2 id="guideTitle">${title}</h2></div><button class="close-button" aria-label="关闭" id="dismiss">×</button></div>
      <ol class="lesson">${steps.map(([label, detail]) => `<li><strong>${label}</strong><p>${detail}</p></li>`).join('')}</ol>
      <div class="dialog-actions">
        ${tour ? '<button class="help-link" id="skip">跳过导览</button>' : ''}
        ${!index || (tour && last) ? '<button class="help-link" id="keys">申请 / 设置密钥</button>' : ''}
        ${tour && index ? '<button class="button ghost" id="back">上一步</button>' : ''}
        <button class="button primary" id="forward">${tour ? last ? '开始使用' : '下一步' : '知道了'}</button>
      </div>`;
    el('dismiss').onclick = () => guide.close();
    if (el('skip')) el('skip').onclick = () => guide.close();
    if (el('keys')) el('keys').onclick = () => {
      guide.close();
      document.querySelector('[data-action="settings"]').click();
      el('keyHelp').open = true;
    };
    if (el('back')) el('back').onclick = () => show(index-1, true);
    el('forward').onclick = () => tour && !last ? show(index+1, true) : guide.close();
    if (!guide.open) guide.showModal();
    el('forward').focus();
  }
  el('help').onclick = () => show(pages.indexOf(state.view), false);
  const agent = el('agent');
  el('settingsMcp').onclick = el('copyMcp').onclick = () => {
    el('agentText').value = agentPrompt(location.origin);
    el('copyStatus').textContent = '';
    agent.showModal();
  };
  el('closeAgent').onclick = () => agent.close();
  el('copyPrompt').onclick = async () => {
    try {
      await navigator.clipboard.writeText(el('agentText').value);
      el('copyStatus').textContent = '已复制，请粘贴给 Agent';
    } catch {
      el('agentText').select();
      el('copyStatus').textContent = '已选中，请按 Ctrl+C';
    }
  };
  return () => {
    if (state.config.guideSeen) return;
    show(0, true);
    guide.addEventListener('close', () => {
      api('/api/config', { method: 'PUT', body: JSON.stringify({ guideSeen: true }) })
        .catch(() => console.warn('未能保存导览进度'));
    }, { once: true });
  };
}
