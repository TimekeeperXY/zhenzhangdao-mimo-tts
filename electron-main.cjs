const path = require('node:path');
const fs = require('node:fs');
const { app, BrowserWindow, shell } = require('electron');

// Reuse an existing pre-rename profile without moving the user's files.
const oldProfile = path.join(app.getPath('appData'), '向光配音工作站');
if (app.isPackaged && fs.existsSync(path.join(oldProfile, 'data'))) {
  app.setPath('userData', oldProfile);
}

let server;
let serverPort;

async function startEmbeddedServer() {
  process.env.XIANGGUANG_DATA_DIR = path.join(app.getPath('userData'), 'data');
  const { startServer } = await import('./server.js');
  for (const candidate of [5173, 5174, 5175, 0]) {
    try {
      server = await startServer(candidate);
      serverPort = server.address().port;
      return;
    } catch (error) {
      if (error.code !== 'EADDRINUSE') throw error;
    }
  }
  throw new Error('无法为真涨岛配音工作站找到可用端口');
}

async function createWindow() {
  await startEmbeddedServer();
  const window = new BrowserWindow({
    width: 1440,
    height: 940,
    minWidth: 1050,
    minHeight: 720,
    title: '真涨岛配音工作站',
    backgroundColor: '#f7f9ff',
    icon: path.join(__dirname, 'public', 'zhenzhangdao.png'),
    autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false }
  });
  await window.loadURL(`http://127.0.0.1:${serverPort}/`);
  window.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/i.test(url)) shell.openExternal(url); return { action: 'deny' }; });
}

app.whenReady().then(createWindow).catch(error => { console.error(error); app.quit(); });
app.on('window-all-closed', () => { if (server) server.close(); if (process.platform !== 'darwin') app.quit(); });
app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
