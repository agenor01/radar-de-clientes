// Abre o Radar de teste (RADAR_APP) com dados separados (RADAR_DATA), fora da tela e sem pegar o foco.
// Copie para resources\app\main.js do Electron de teste.
const { app } = require('electron'), path = require('path'), fs = require('fs');
if (!process.env.RADAR_DATA) throw new Error('teste sem RADAR_DATA');
process.on('uncaughtException', e => { fs.appendFileSync(path.join(process.env.RADAR_DATA, 'erro-principal.txt'), e.stack + '\n'); process.exit(1); });
app.setPath('userData', process.env.RADAR_DATA);
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');
app.on('browser-window-created', (e, w) => { w.setSkipTaskbar(true); w.setFocusable(false); w.show = () => { w.setPosition(-6000, 0); w.showInactive(); }; w.on('close', () => fs.appendFileSync(path.join(process.env.RADAR_DATA, 'janela-fechada.txt'), new Date().toISOString() + '\n')); });
require(path.join(process.env.RADAR_APP, 'main.js'));
