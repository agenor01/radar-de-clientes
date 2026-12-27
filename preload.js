const { contextBridge, ipcRenderer } = require('electron');
const call = (c, ...a) => ipcRenderer.invoke(c, ...a);
contextBridge.exposeInMainWorld('radar', {
  settings: { get: () => call('settings:get'), set: v => call('settings:set', v) },
  db: { load: () => call('db:load'), save: v => call('db:save', v) },
  print: { get: id => call('print:get', id), set: (id, d) => call('print:set', id, d) },
  open: url => call('open', url),
  notify: (t, b) => call('notify', t, b),
  capture: url => call('capture', url),
  pdf: (html, nome) => call('pdf', html, nome),
  cofre: {
    escolher: () => call('cofre:escolher'), candidatas: () => call('cofre:candidatas'), ler: () => call('cofre:ler'),
    gravar: (p, t, antes) => call('cofre:gravar', p, t, antes), lixeira: (p, antes) => call('cofre:lixeira', p, antes),
    vigiar: ligar => call('cofre:vigiar', ligar), aoMudar: cb => ipcRenderer.on('cofre:mudou', () => cb()),
    estado: { ler: () => call('cofre:estado:ler'), gravar: v => call('cofre:estado:gravar', v) }
  },
  casca: 2,
  version: () => call('version'),
  onGoto: cb => ipcRenderer.on('goto', (e, v) => cb(v)),
  onAtualizacao: cb => ipcRenderer.on('atualizacao', (e, v) => cb(v)),
  reiniciar: () => call('reiniciar'),
  verificarAtualizacao: () => call('verificar-atualizacao')
});
