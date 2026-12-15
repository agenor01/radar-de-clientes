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
  version: () => call('version'),
  onGoto: cb => ipcRenderer.on('goto', (e, v) => cb(v)),
  onAtualizacao: cb => ipcRenderer.on('atualizacao', (e, v) => cb(v)),
  reiniciar: () => call('reiniciar'),
  verificarAtualizacao: () => call('verificar-atualizacao')
});
