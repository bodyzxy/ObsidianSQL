import path from 'node:path';
import { app, BrowserWindow } from 'electron';

let mainWindow: BrowserWindow | null = null;

async function createWindow() {
  process.env.OBSIDIAN_ELECTRON = '1';
  process.env.NODE_ENV = 'production';
  process.env.OBSIDIAN_DATA_DIR = path.join(app.getPath('userData'), 'data');
  process.env.OBSIDIAN_DIST_DIR = path.join(app.getAppPath(), 'dist');

  const { startServer } = await import('../server/index.ts');
  const port = await startServer(0);

  mainWindow = new BrowserWindow({
    width: 1400,
    height: 880,
    minWidth: 1080,
    minHeight: 700,
    title: 'ObsidianSQL',
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 18, y: 20 },
    backgroundColor: '#0c0c0e',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  await mainWindow.loadURL(`http://127.0.0.1:${port}`);
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});
