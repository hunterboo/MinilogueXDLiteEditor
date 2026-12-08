const { app, BrowserWindow, ipcMain, dialog, session, Menu } = require('electron');
const fs = require('fs');
const path = require('path');

// Un seul dossier pour tout : %APPDATA%/MinilogueXD Editor Lite (patchs JSON, sauvegardes et donnees Chromium)
const DATA_DIR = path.join(app.getPath('appData'), 'MinilogueXD Editor Lite');
const JSON_FILE = path.join(DATA_DIR, 'MinilogueXDPatchs.json');
app.setPath('userData', DATA_DIR);
try { fs.mkdirSync(DATA_DIR, { recursive: true }); } catch (e) { /* sans gravite */ }
let wroteOnce = false;

function createWindow() {
  const win = new BrowserWindow({
    width: 1500, height: 920, minWidth: 1100, minHeight: 700, backgroundColor: '#1b1f27',
    title: 'minilogue xd Editor Lite',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false }
  });
  Menu.setApplicationMenu(null);
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
}

app.whenReady().then(() => {
  // Web MIDI + SysEx autorises sans fenetre de confirmation
  const ok = p => p === 'midi' || p === 'midiSysex';
  session.defaultSession.setPermissionRequestHandler((_wc, perm, cb) => cb(ok(perm)));
  session.defaultSession.setPermissionCheckHandler((_wc, perm) => ok(perm));

  ipcMain.handle('store:read', () => {
    try { return { ok: true, text: fs.readFileSync(JSON_FILE, 'utf8'), path: JSON_FILE }; }
    catch (e) { return { ok: false, path: JSON_FILE }; }
  });
  ipcMain.handle('store:write', (_e, text) => {
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      if (fs.existsSync(JSON_FILE) && !wroteOnce) fs.copyFileSync(JSON_FILE, path.join(DATA_DIR, 'MinilogueXDPatchs.bak.json'));
      wroteOnce = true; fs.writeFileSync(JSON_FILE, text, 'utf8'); return { ok: true, path: JSON_FILE };
    } catch (e) { return { ok: false, error: String(e), path: JSON_FILE }; }
  });
  ipcMain.handle('backup:write', (_e, name, data) => {
    try {
      const dir = path.join(DATA_DIR, 'backups'); fs.mkdirSync(dir, { recursive: true });
      const f = path.join(dir, path.basename(name)); fs.writeFileSync(f, Buffer.from(data)); return { ok: true, path: f };
    } catch (e) { return { ok: false, error: String(e) }; }
  });
  const DLG_TXT = {
    fr: { openTitle: 'Importer un fichier SysEx ou une capture USB (Wireshark) minilogue xd', saveTitle: 'Exporter en SysEx', all: 'Tous', cap: 'Capture USB (Wireshark / USBPcap)' },
    en: { openTitle: 'Import a minilogue xd SysEx file or USB capture (Wireshark)', saveTitle: 'Export to SysEx', all: 'All', cap: 'USB capture (Wireshark / USBPcap)' }
  };
  const dlg = lang => DLG_TXT[lang === 'en' ? 'en' : 'fr'];
  ipcMain.handle('syx:open', async (_e, lang) => {
    const t = dlg(lang);
    const r = await dialog.showOpenDialog({ title: t.openTitle, filters: [{ name: 'SysEx', extensions: ['syx', 'bin'] }, { name: t.cap, extensions: ['pcapng', 'pcap'] }, { name: t.all, extensions: ['*'] }], properties: ['openFile'] });
    if (r.canceled || !r.filePaths.length) return { ok: false };
    return { ok: true, name: path.basename(r.filePaths[0]), data: fs.readFileSync(r.filePaths[0]) };
  });
  ipcMain.handle('syx:save', async (_e, defaultName, data, lang) => {
    const r = await dialog.showSaveDialog({ title: dlg(lang).saveTitle, defaultPath: defaultName, filters: [{ name: 'SysEx', extensions: ['syx'] }] });
    if (r.canceled || !r.filePath) return { ok: false };
    fs.writeFileSync(r.filePath, Buffer.from(data)); return { ok: true, path: r.filePath };
  });
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
