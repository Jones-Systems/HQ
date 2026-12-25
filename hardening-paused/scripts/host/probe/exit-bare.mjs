import { app, BrowserWindow } from 'electron';
app.setPath('userData', process.env.HQ_USER_DATA_DIR);
app.whenReady().then(async () => { const w = new BrowserWindow({}); await w.loadURL('about:blank'); console.log('PROBE bare done'); app.exit(0); });
