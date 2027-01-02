// Prova da atualização: um Radar antigo recebe a versão deste projeto e, já nela, vê o pop-up da próxima.
// Variáveis: ELECTRON, SAIDA, ANTIGA (pasta com o código da versão anterior) e PORTA (para rodar duas provas juntas). O GitHub é trocado por um servidor local.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';

const PORTA = Number(process.env.PORTA || 8932), CDP = PORTA + 400;
const RAIZ = path.resolve(import.meta.dirname, '..'), SAIDA = path.join(process.env.SAIDA, 'atualizacao-' + PORTA);
fs.rmSync(SAIDA, { recursive: true, force: true }); fs.mkdirSync(SAIDA, { recursive: true });
const espera = ms => new Promise(r => setTimeout(r, ms));
async function ate(f, oque, ms = 20000) { const t = Date.now(); let e; while (Date.now() - t < ms) { try { const v = await f(); if (v) return v; e = null; } catch (x) { e = x; } await espera(150); } throw new Error('Não aconteceu: ' + oque + (e ? ' (' + e.message + ')' : '')); }
const ok = t => console.log('  ok  ' + t);
const ler = p => fs.readFileSync(p, 'utf8');
const LOCAL = `http://127.0.0.1:${PORTA}/`, GITHUB = 'https://raw.githubusercontent.com/agenor01/radar-de-clientes/main/';
const SO_AO_ABRIR = !ler(path.join(process.env.ANTIGA, 'preload.js')).includes('verificarAtualizacao'); // programa v1.1
const VERSAO = JSON.parse(ler(path.join(RAIZ, 'app/versao.json'))).versao;

// Cópia que fala com o servidor local e procura a cada 2 s.
function preparar(origem, destino) {
  for (const x of ['app', 'build', 'main.js', 'preload.js', 'package.json', 'cofre-disco.js', 'scripts']) if (fs.existsSync(path.join(origem, x))) fs.cpSync(path.join(origem, x), path.join(destino, x), { recursive: true });
  const troca = (f, ...p) => { const a = path.join(destino, f); let t = ler(a); for (const [de, para] of p) { assert.ok(t.includes(de), f + ': ' + de); t = t.replaceAll(de, para); } fs.writeFileSync(a, t); };
  troca('main.js', [GITHUB, LOCAL]); const upd = fs.existsSync(path.join(destino, 'app/js/atualizar.js')); if (upd) troca('app/js/atualizar.js', [GITHUB, LOCAL]); troca('app/index.html', ["connect-src 'self'", "connect-src 'self' " + LOCAL]);
  if (upd && ler(path.join(destino, 'app/js/atualizar.js')).includes('PROCURAR = 1800000')) troca('app/js/atualizar.js', ['PROCURAR = 1800000', 'PROCURAR = ' + (SO_AO_ABRIR ? 8000 : 2000)]);
}
const PUB = path.join(SAIDA, 'publicado'), VELHO = path.join(SAIDA, 'programa-antigo');
preparar(process.env.ANTIGA, VELHO); preparar(RAIZ, PUB);
const publicar = (v, notas) => execFileSync(process.execPath, [path.join(PUB, 'scripts/manifest.js'), String(v), notas], { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } });
publicar(VERSAO, 'Aba Cofre');
http.createServer((q, r) => { const p = path.join(PUB, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (!p.startsWith(PUB) || !fs.existsSync(p)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'access-control-allow-origin': '*' }); r.end(fs.readFileSync(p)); }).listen(PORTA, '127.0.0.1');

const dados = path.join(SAIDA, 'dados'); fs.mkdirSync(dados); fs.writeFileSync(path.join(dados, 'ajustes.json'), '{"nome":"Teste"}');
fs.writeFileSync(path.join(dados, 'dados.json'), '{"leads":{},"config":{"msgPadrao":"minha mensagem"}}');
let ws, n = 0; const esp = new Map(), erros = [];
const cmd = (method, params = {}) => new Promise((r, j) => { const i = ++n; esp.set(i, r); setTimeout(() => j(new Error('sem resposta: ' + method)), 6000); ws.send(JSON.stringify({ id: i, method, params })); });
const js = async t => { const r = await cmd('Runtime.evaluate', { expression: t, awaitPromise: true, returnByValue: true }); if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description); return r.result.result.value; };
let anterior = '';
async function conectar() {
  const alvo = await ate(async () => (await (await fetch(`http://127.0.0.1:${CDP}/json`)).json()).find(t => t.type === 'page' && t.url.includes('index.html') && t.id !== anterior), 'abrir', 30000);
  anterior = alvo.id; ws = new WebSocket(alvo.webSocketDebuggerUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id) { esp.get(d.id)?.(d); esp.delete(d.id); } else if (d.method === 'Runtime.exceptionThrown') erros.push(d.params.exceptionDetails.exception?.description); };
  await cmd('Runtime.enable'); await ate(() => js(`!document.querySelector('#app').hidden`), 'entrar no app');
}
const foto = async a => { await espera(400); const r = await cmd('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(SAIDA, a + '.png'), Buffer.from(r.result.data, 'base64')); };
const versaoTela = () => js(`import('./js/versao.js').then(m=>m.VERSAO,()=>2)`), clicar = s => js(`document.querySelector(${JSON.stringify(s)}).click()`);

const env = { ...process.env, RADAR_APP: VELHO, RADAR_DATA: dados, RADAR_HASH: 'pular&painel', RADAR_UPD: '1' }; delete env.ELECTRON_RUN_AS_NODE;
const filho = spawn(process.env.ELECTRON, ['--remote-debugging-port=' + CDP, '--user-data-dir=' + dados], { env, stdio: 'ignore' });
let falhou = false;
setTimeout(() => { console.log('FALHOU: passou de 90 s'); filho.kill(); process.exit(1); }, 90000).unref();
try {
  await conectar(); const v0 = await versaoTela(); assert.ok(v0 < VERSAO);
  await ate(() => js(`!!document.querySelector('dialog[open] #upd-agora')||[...document.querySelectorAll('.toast')].some(t=>t.innerText.includes('Atualização ${VERSAO} baixada'))`), 'aviso no Radar antigo'); await foto('1-aviso-antigo');
  js(`document.querySelector('dialog[open] #upd-agora,.toast .pri').click()`).catch(() => {}); await conectar(); assert.equal(await versaoTela(), VERSAO); ok(`Radar na versão ${v0} baixou, avisou e reiniciou na ${VERSAO}`);
  await ate(() => js(`!!document.querySelector('dialog.popup[open]')?.innerText.includes('Orluva atualizada para a versão ${VERSAO}')`), 'novidades'); await foto('1b-novidades'); await clicar('dialog.popup [data-fechar]');
  const antigo = await js('window.radar.casca||1') < 3; await clicar('[data-r=cofre]'); await ate(() => js(`document.querySelector('#main').innerText.includes('O cofre precisa da nuvem')`), 'aba Cofre no programa antigo');
  await clicar('[data-r=ajustes]'); assert.equal(await js(`!!document.querySelector('#upd-prog')`), antigo); if (antigo) { await clicar('#upd-prog'); assert.ok(await js(`document.querySelector('dialog[open]').innerText.includes('Baixar instalador')`)); await foto('2-programa'); await clicar('#upd-depois'); } ok('aba Cofre abre sem instalar de novo, e Ajustes só oferece o programa novo a quem tem o antigo');

  // versão seguinte sai com o app aberto e a pessoa digitando
  await clicar('[data-r=metas]'); const tecla = () => js(`document.dispatchEvent(new KeyboardEvent('keydown',{key:'a',bubbles:true}))`);
  if (SO_AO_ABRIR) await espera(5000); // deixa passar a procura que o programa faz ao abrir
  await tecla(); publicar(VERSAO + 1, 'Novidade <b>de</b> teste');
  for (let i = 0; i < 8; i++) { await espera(700); await tecla(); const resto = await js(`document.querySelectorAll('dialog:not([open])').length`); if (resto) console.log('  (janela fechada ainda na página, volta ' + i + ')'); assert.equal(await js(`!!document.querySelector('dialog[open] #upd-t')`), false, 'não pode aparecer enquanto digita'); }
  await ate(() => js(`!!document.querySelector('dialog[open] #upd-t')`), 'pop-up'); await foto('3-popup');
  assert.ok(await js(`document.querySelector('dialog[open]').innerText.includes('Novidade <b>de</b> teste')`)); assert.equal(await js('document.activeElement.id'), 'upd-depois', 'Enter sem querer não reinicia');
  await clicar('#upd-depois'); await espera(5000); assert.equal(await js(`!!document.querySelector('dialog[open] #upd-t')`), false); ok('pop-up aparece com o app aberto, espera parar de digitar e não insiste depois de "Depois"');
  await clicar('[data-r=ajustes]'); await clicar('#upd'); await ate(() => js(`!!document.querySelector('dialog[open] #upd-t')`), 'pop-up pelo botão');
  if (SO_AO_ABRIR) { assert.ok(await js(`document.querySelector('dialog[open]').innerText.includes('Reinicie para o app baixar')`)); clicar('#upd-agora').catch(() => {}); await conectar(); await ate(() => js(`!!document.querySelector('dialog[open]')?.innerText.includes('já foi baixada')`), 'aviso de pronta depois de reabrir'); }
  clicar('#upd-agora').catch(() => {}); await conectar(); assert.equal(await versaoTela(), VERSAO + 1);
  await ate(() => js(`document.querySelector('dialog.popup[open]')?.innerText.includes('Orluva atualizada para a versão ${VERSAO + 1}')`), 'confirmação'); ok('reiniciou na versão seguinte e confirmou');

  await clicar('dialog.popup [data-fechar]');

  // arquivo adulterado no caminho não entra
  publicar(VERSAO + 2, 'estragada'); fs.appendFileSync(path.join(PUB, 'app/js/app.js'), '\n//x'); await espera(SO_AO_ABRIR ? 500 : 5000);
  if (SO_AO_ABRIR) { js('window.radar.reiniciar()').catch(() => {}); await conectar(); await espera(6000); }
  assert.equal(JSON.parse(ler(path.join(dados, 'ui/versao.json'))).versao, VERSAO + 1); assert.equal(await js(`!!document.querySelector('dialog[open]')?.innerText.includes('já foi baixada')`), false); ok('arquivo com hash diferente é recusado');
  assert.ok(ler(path.join(dados, 'dados.json')).includes('minha mensagem')); assert.deepEqual(erros, []); ok('dados iguais e nenhum erro');
  console.log('TUDO CERTO');
} catch (e) { falhou = true; console.log('FALHOU: ' + e.stack, erros); try { await foto('falha'); console.log((await js('document.body.innerText')).replace(/\s+/g, ' ').slice(-300)); } catch {} }
cmd('Browser.close').catch(() => {}); await espera(800);
filho.kill();
process.exit(falhou ? 1 : 0);
