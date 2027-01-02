// Orluva (antes Radar de Clientes): processo principal (Electron)
const { app, BrowserWindow, ipcMain, shell, dialog, Notification, session, net } = require('electron');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const { criarDisco, limparCopias } = require('./cofre-disco');

const TESTE = !app.isPackaged; // ganchos de teste só funcionam fora do instalador
// O app mudou de nome na versão 11, mas os dados continuam na pasta de sempre. Mudar isto apaga o funil de todo mundo da tela.
app.setPath('userData', path.join(app.getPath('appData'), 'Radar de Clientes'));
if (TESTE && process.env.RADAR_DATA) app.setPath('userData', process.env.RADAR_DATA); // antes de tudo, para o teste nunca tocar nos dados reais
const DATA = () => app.getPath('userData');
const file = n => path.join(DATA(), n);
const readJSON = (n, d) => { try { return JSON.parse(fs.readFileSync(file(n), 'utf8')); } catch { return d; } };
const writeJSON = (n, v) => { const t = file(n) + '.tmp'; fs.writeFileSync(t, JSON.stringify(v)); fs.renameSync(t, file(n)); };

let win;
function createWindow() {
  win = new BrowserWindow({
    width: 1360, height: 860, minWidth: 1080, minHeight: 680,
    backgroundColor: '#0a0d18', show: false,
    title: 'Orluva',
    icon: path.join(__dirname, 'build', 'icon.png'),
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#0a0d18', symbolColor: '#c5cad6', height: 36 },
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false }
  });
  win.removeMenu();
  if (TESTE && process.env.RADAR_LOG) win.webContents.on('console-message', (e) => console.log('[r]', e.message || e));
  win.once('ready-to-show', () => win.show());
  // Links externos abrem no navegador padrão, nunca dentro do app.
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/i.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file:')) { e.preventDefault(); if (/^https?:/i.test(url)) shell.openExternal(url); } });
  win.loadFile(path.join(pastaUI(), 'index.html'), TESTE && process.env.RADAR_HASH ? { hash: process.env.RADAR_HASH } : undefined);
  win.webContents.once('did-finish-load', () => setTimeout(verificarAtualizacao, 4000));

  if (TESTE && process.env.RADAR_EXEC) win.webContents.once('did-finish-load', () => setTimeout(() => win.webContents.executeJavaScript(process.env.RADAR_EXEC).catch(e => console.log('EXEC', e.message)), 2500));
  // Modo de teste: RADAR_SHOT=arquivo.png tira um print da janela e fecha.
  if (TESTE && process.env.RADAR_SHOT) {
    win.webContents.once('did-finish-load', () => setTimeout(async () => {
      const img = await win.webContents.capturePage();
      fs.writeFileSync(process.env.RADAR_SHOT, img.toPNG());
      app.quit();
    }, Number(process.env.RADAR_WAIT || 6000)));
  }
}

app.whenReady().then(() => {
  app.setAppUserModelId('com.radar.clientes');
  createWindow();
});
app.on('window-all-closed', () => app.quit());

// ---------- Ajustes deste computador (chaves, nome) ----------
ipcMain.handle('settings:get', () => readJSON('ajustes.json', {}));
ipcMain.handle('settings:set', (e, v) => { writeJSON('ajustes.json', v); return true; });

// ---------- Banco local (modo "só neste PC") ----------
ipcMain.handle('db:load', () => readJSON('dados.json', { leads: {}, config: {} }));
ipcMain.handle('db:save', (e, v) => { writeJSON('dados.json', v); return true; });
const printDir = () => { const d = file('prints'); fs.mkdirSync(d, { recursive: true }); return d; };
const safe = s => String(s).replace(/[^a-z0-9_.-]/gi, '_');
ipcMain.handle('print:get', (e, id) => { try { return fs.readFileSync(path.join(printDir(), safe(id) + '.txt'), 'utf8'); } catch { return ''; } });
ipcMain.handle('print:set', (e, id, data) => { fs.writeFileSync(path.join(printDir(), safe(id) + '.txt'), data || ''); return true; });

// ---------- Cofre do Obsidian (só no PC do dono) ----------
const copias = () => file('cofre-copias');
const disco = () => {
  const s = readJSON('ajustes.json', {});
  if (!s.cofrePasta || !fs.existsSync(path.join(s.cofrePasta, '.obsidian'))) throw new Error('Não achei o cofre em ' + (s.cofrePasta || 'nenhuma pasta') + '.');
  return criarDisco({ raiz: s.cofrePasta, pastas: s.cofrePastas, copias: copias() });
};
let pararVigia = null;
ipcMain.handle('cofre:escolher', async () => {
  const { canceled, filePaths } = TESTE && process.env.RADAR_COFRE ? { filePaths: [process.env.RADAR_COFRE] } : await dialog.showOpenDialog(win, { title: 'Escolha a pasta do cofre do Obsidian', properties: ['openDirectory'] });
  if (canceled || !filePaths[0]) return null;
  if (!fs.existsSync(path.join(filePaths[0], '.obsidian'))) return { erro: 'Essa pasta não é um cofre do Obsidian. Escolha a pasta que você abre no Obsidian.' };
  return { raiz: filePaths[0] };
});
ipcMain.handle('cofre:candidatas', () => disco().candidatas());
ipcMain.handle('cofre:ler', () => disco().ler());
ipcMain.handle('cofre:gravar', (e, p, t, antes) => disco().gravar(p, t, antes));
ipcMain.handle('cofre:lixeira', (e, p, antes) => disco().lixeira(p, antes));
ipcMain.handle('cofre:vigiar', (e, ligar) => {
  if (pararVigia) { pararVigia(); pararVigia = null; }
  if (ligar) { limparCopias(copias()); pararVigia = disco().vigiar(() => { if (win && !win.isDestroyed()) win.webContents.send('cofre:mudou'); }); }
});
ipcMain.handle('cofre:estado:ler', () => readJSON('cofre-estado.json', null));
ipcMain.handle('cofre:estado:gravar', (e, v) => { writeJSON('cofre-estado.json', v); });

// ---------- Abrir links (WhatsApp Web, sites, Google) ----------
ipcMain.handle('open', (e, url) => { if (/^https?:\/\//i.test(url)) shell.openExternal(url); });

// ---------- Notificação do Windows ----------
ipcMain.handle('notify', (e, title, body) => {
  if (!Notification.isSupported()) return false;
  const n = new Notification({ title, body, icon: path.join(__dirname, 'build', 'icon.png') });
  n.on('click', () => { if (win) { win.show(); win.focus(); win.webContents.send('goto', 'painel'); } });
  n.show();
  return true;
});

// ---------- Print do site como num celular (antes e depois) ----------
const MOBILE_UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36';
ipcMain.handle('capture', async (e, url) => {
  if (!/^https?:\/\//i.test(url)) url = 'http://' + url;
  const ses = session.fromPartition('captura-' + Date.now());
  const w = new BrowserWindow({ show: false, width: 390, height: 844, webPreferences: { session: ses, offscreen: true, sandbox: true, contextIsolation: true, javascript: true, images: true } });
  w.webContents.setAudioMuted(true);
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  w.webContents.setUserAgent(MOBILE_UA);
  try {
    w.webContents.enableDeviceEmulation({ screenPosition: 'mobile', screenSize: { width: 390, height: 844 }, viewSize: { width: 390, height: 844 }, deviceScaleFactor: 2, scale: 1 });
    const load = w.loadURL(url).catch(err => { throw new Error('O site não abriu (' + (err.code || err.message) + ')'); });
    await Promise.race([load, new Promise((_, r) => setTimeout(() => r(new Error('O site demorou mais de 30 s para abrir')), 30000))]);
    await new Promise(r => setTimeout(r, 2500));
    const img = await w.webContents.capturePage({ x: 0, y: 0, width: 390, height: 844 });
    return { ok: true, data: 'data:image/jpeg;base64,' + img.resize({ width: 390 }).toJPEG(72).toString('base64') };
  } catch (err) {
    return { ok: false, error: err.message };
  } finally {
    w.destroy();
    ses.clearStorageData().catch(() => {});
  }
});

// ---------- Diagnóstico em PDF ----------
ipcMain.handle('pdf', async (e, html, nome) => {
  const { canceled, filePath } = TESTE && process.env.RADAR_PDF_OUT ? { filePath: process.env.RADAR_PDF_OUT } : await dialog.showSaveDialog(win, {
    title: 'Salvar diagnóstico', defaultPath: path.join(app.getPath('documents'), nome.replace(/[\\/:*?"<>|]/g, '') + '.pdf'),
    filters: [{ name: 'PDF', extensions: ['pdf'] }]
  });
  if (canceled || !filePath) return { ok: false };
  const tmp = file('diagnostico-tmp.html');
  fs.writeFileSync(tmp, html);
  const w = new BrowserWindow({ show: false, webPreferences: { javascript: false, sandbox: true } });
  try {
    await w.loadFile(tmp);
    const pdf = await w.webContents.printToPDF({ pageSize: 'A4', printBackground: true, margins: { marginType: 'none' } });
    fs.writeFileSync(filePath, pdf);
    if (!process.env.RADAR_PDF_OUT) shell.showItemInFolder(filePath);
    return { ok: true, path: filePath };
  } finally { w.destroy(); fs.rmSync(tmp, { force: true }); }
});

ipcMain.handle('version', () => app.getVersion());

// ---------- Atualização automática da interface ----------
// O app baixa as telas novas (pasta app/) de um repositório público do GitHub, confere o hash
// de cada arquivo e usa a versão nova na próxima vez que abrir. Nada é executado fora do app.
const FONTE = 'https://raw.githubusercontent.com/agenor01/radar-de-clientes/main/';
const CASCA = 3; // versão do main.js/preload.js (igual à do preload); se o manifesto pedir mais, é preciso baixar o app de novo
const lerVersao = dir => { try { return JSON.parse(fs.readFileSync(path.join(dir, 'versao.json'), 'utf8')).versao || 0; } catch { return 0; } };
function pastaUI() {
  const emb = path.join(__dirname, 'app'), baixada = file('ui');
  return lerVersao(baixada) > lerVersao(emb) && fs.existsSync(path.join(baixada, 'index.html')) ? baixada : emb;
}
let atualizando = false;
async function verificarAtualizacao() {
  if (atualizando || (TESTE && !process.env.RADAR_UPD)) return 'ocupado';
  atualizando = true;
  try {
    const r = await net.fetch(FONTE + 'app/versao.json?t=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) return 'erro';
    const m = await r.json();
    const atual = Math.max(lerVersao(pastaUI()), lerVersao(file('ui')));
    if (!m.versao || m.versao <= atual) return lerVersao(file('ui')) > lerVersao(pastaUI()) ? 'pronta' : 'em-dia';
    if ((m.casca || 1) > CASCA) { win && win.webContents.send('atualizacao', { tipo: 'casca', notas: m.notas || '' }); return 'casca'; }
    const tmp = file('ui-baixando');
    fs.rmSync(tmp, { recursive: true, force: true });
    for (const [rel, hash] of Object.entries(m.arquivos || {})) {
      if (rel.includes('..') || path.isAbsolute(rel)) throw new Error('caminho inválido');
      const a = await net.fetch(FONTE + 'app/' + rel.split('/').map(encodeURIComponent).join('/') + '?v=' + m.versao, { cache: 'no-store' });
      if (!a.ok) throw new Error('falhou ' + rel);
      const buf = Buffer.from(await a.arrayBuffer());
      if (crypto.createHash('sha256').update(buf).digest('hex') !== hash) throw new Error('hash diferente em ' + rel);
      const dest = path.join(tmp, rel);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, buf);
    }
    fs.writeFileSync(path.join(tmp, 'versao.json'), JSON.stringify({ versao: m.versao, notas: m.notas || '' }));
    const ui = file('ui');
    fs.rmSync(ui, { recursive: true, force: true });
    fs.renameSync(tmp, ui);
    win && win.webContents.send('atualizacao', { tipo: 'pronta', versao: m.versao, notas: m.notas || '' });
    return 'baixada';
  } catch (e) { console.warn('atualização:', e.message); return 'erro'; }
  finally { atualizando = false; }
}
ipcMain.handle('reiniciar', () => { app.relaunch(); app.exit(0); });
ipcMain.handle('verificar-atualizacao', () => verificarAtualizacao());
