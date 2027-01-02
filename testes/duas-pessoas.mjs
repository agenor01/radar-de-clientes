// Prova completa: dois Radares abertos (dono e amiga), um cofre de teste e um Postgres de verdade no lugar do Supabase.
// Variáveis: PGLITE (pacote), ELECTRON (electron.exe cujo resources/app só faz require de RADAR_APP/main.js), SAIDA (pasta temporária). Não toca nos dados reais.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import { criarBanco, DONO, AMIGA } from './banco.mjs';
import { sqlCofre } from '../app/js/cofre-sql.js';

const RAIZ = path.resolve(import.meta.dirname, '..'), SAIDA = path.join(process.env.SAIDA, 'duas-pessoas'), PORTA = 8931;
fs.rmSync(SAIDA, { recursive: true, force: true }); fs.mkdirSync(SAIDA, { recursive: true });
const espera = ms => new Promise(r => setTimeout(r, ms));
async function ate(f, oque, ms = 12000) { const t = Date.now(); let v, e; while (Date.now() - t < ms) { try { v = await f(); if (v) return v; e = null; } catch (x) { e = x; } await espera(120); } throw new Error('Não aconteceu: ' + oque + (e ? ' (' + e.message + ')' : '')); }
const ok = t => console.log('  ok  ' + t);

// ---------- servidor no lugar do Supabase ----------
const { db, como } = await criarBanco({ instalar: false });
const TAB = { cofre_notas: 'id', cofre_pastas: 'pasta', cofre_pessoas: 'user_id' };
let instalado = false, caido = false, atraso = 0, foto = {};
const ouvintes = new Map(), presencas = new Map();
const fotografar = async () => { const f = {}; for (const [t, pk] of Object.entries(TAB)) f[t] = new Map((await db.query(`select to_jsonb(x) j from public.${t} x`)).rows.map(r => [r.j[pk], r.j])); return f; };
async function espalhar() {
  if (!instalado) return;
  const nova = await fotografar();
  for (const [t, pk] of Object.entries(TAB)) {
    for (const [k, v] of nova[t]) { const a = foto[t]?.get(k); if (JSON.stringify(a) !== JSON.stringify(v)) for (const [res, quem] of ouvintes) if ((await como(quem, `select 1 from public.${t} where ${pk}::text = $1`, [String(k)])).length) mandar(res, { t, eventType: a ? 'UPDATE' : 'INSERT', new: v, old: a ? { [pk]: k } : {} }); }
    for (const k of foto[t]?.keys() || []) if (!nova[t].has(k)) for (const [res] of ouvintes) mandar(res, { t, eventType: 'DELETE', new: {}, old: { [pk]: k } });
  }
  foto = nova;
}
const mandar = (res, o) => res.write(`data: ${JSON.stringify(o)}\n\n`);
const mandarPresenca = () => { const e = {}; for (const [q, p] of presencas) e[q] = [p]; for (const [res] of ouvintes) mandar(res, { presenca: e }); };
http.createServer(async (req, res) => {
  const h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'content-type': 'application/json' };
  if (req.method === 'OPTIONS') { res.writeHead(200, h); return res.end(); }
  const u = new URL(req.url, 'http://x'), quem = u.searchParams.get('quem');
  if (caido) return req.socket.destroy();
  if (u.pathname === '/eventos') { res.writeHead(200, { ...h, 'content-type': 'text/event-stream' }); ouvintes.set(res, quem); mandar(res, { ligado: true }); req.on('close', () => { ouvintes.delete(res); presencas.delete(quem); }); return; }
  let corpo = ''; for await (const c of req) corpo += c;
  const b = JSON.parse(corpo || '{}');
  try {
    let data;
    if (u.pathname === '/presenca') { presencas.set(quem, b); mandarPresenca(); data = null; }
    else if (u.pathname === '/rpc') {
      if (!instalado) throw Object.assign(new Error('Could not find the function public.' + b.nome), { code: 'PGRST202' });
      const n = Object.keys(b.args || {});
      data = (await como(quem, `select public.${b.nome}(${n.map((k, i) => `${k} => $${i + 1}`).join(',')}) r`, n.map(k => b.args[k])))[0]?.r ?? null;
    } else {
      if (!TAB[b.tabela]) data = [];
      else data = (await como(quem, `select to_jsonb(x) j from public.${b.tabela} x ${b.onde ? `where ${b.onde[0]}::text = $1` : ''} order by ${b.ordem || '1'} offset ${b.de | 0} limit ${b.max || 1000}`, b.onde ? [b.onde[1]] : [])).map(r => r.j);
      if (atraso && b.tabela === 'cofre_notas') await espera(atraso); // resposta que já chega velha
    }
    res.writeHead(200, h); res.end(JSON.stringify({ data, error: null }));
  } catch (e) { res.writeHead(200, h); res.end(JSON.stringify({ data: null, error: { message: e.message, code: e.code } })); }
  if (u.pathname === '/rpc') await espalhar();
}).listen(PORTA, '127.0.0.1');

// Cliente falso com a mesma cara do supabase-js que o app usa.
const FALSO = `window.supabase={createClient(url,key){const quem=key,U='http://127.0.0.1:${PORTA}';
const post=async(p,b)=>{try{return await(await fetch(U+p+'?quem='+quem,{method:'POST',body:JSON.stringify(b)})).json()}catch(e){return{data:null,error:{message:e.message}}}};
class Q{constructor(t){this.b={tabela:t}}select(){return this}order(c){this.b.ordem=c;return this}range(a,z){this.b.de=a;this.b.max=z-a+1;return this}limit(){return this}eq(c,v){this.b.onde=[c,v];return this}upsert(){this.nada=1;return this}maybeSingle(){this.um=1;return this}
then(a,b){return(this.nada?Promise.resolve({data:null,error:null}):post('/select',this.b).then(r=>this.um&&r.data?{...r,data:r.data[0]||null}:r)).then(a,b)}}
return{auth:{getSession:async()=>({data:{session:{user:{id:quem,email:quem[0]==='1'?'dono@teste.test':'amiga@teste.test',user_metadata:{nome:quem[0]==='1'?'Rui Dono':'Bia Silva'}}}}}),signOut:async()=>{}},
from:t=>new Q(t),rpc:(nome,args)=>post('/rpc',{nome,args}),removeChannel:async()=>{},
channel(){const f=[];let est={};const c={on(k,o,cb){f.push([k,o,cb]);return c},presenceState:()=>est,track:p=>post('/presenca',p),subscribe(cb){if(f.some(x=>x[1].table==='cofre_notas')){const es=new EventSource(U+'/eventos?quem='+quem);es.onmessage=m=>{const d=JSON.parse(m.data);if(d.ligado)return cb('SUBSCRIBED');if(d.presenca){est=d.presenca;f.filter(x=>x[0]==='presence').forEach(x=>x[2]());return}f.filter(x=>x[1].table===d.t).forEach(x=>x[2](d))}}return c}};return c}}}};`;

// ---------- cópia do app só para o teste ----------
const APP = path.join(SAIDA, 'app-teste');
for (const x of ['app', 'build', 'main.js', 'preload.js', 'cofre-disco.js', 'package.json']) fs.cpSync(path.join(RAIZ, x), path.join(APP, x), { recursive: true });
fs.writeFileSync(path.join(APP, 'app/vendor/supabase.js'), FALSO);
const idx = path.join(APP, 'app/index.html'); fs.writeFileSync(idx, fs.readFileSync(idx, 'utf8').replace("connect-src 'self'", `connect-src 'self' http://127.0.0.1:${PORTA}`));

const COFRE = path.join(SAIDA, 'Cofre Teste');
const arq = p => path.join(COFRE, ...p.split('/')), ler = p => { try { return fs.readFileSync(arq(p), 'utf8'); } catch { return null; } };
const por = (p, t) => { fs.mkdirSync(path.dirname(arq(p)), { recursive: true }); fs.writeFileSync(arq(p), t); };
por('.obsidian/app.json', '{}'); por('06 Regras/Geral.md', 'regra secreta'); por('01 Projetos/ytbaixar/ytbaixar.md', '# ytbaixar'); por('01 Projetos/conta/conta.md', 'pessoal');
por('02 Ideias/App de leitura de PDF.md', '---\r\ntipo: ideia\r\nstatus: nova\r\nprioridade: alta\r\n---\r\n\r\n## A ideia\r\nLer PDF no celular com **modo noturno** e marcador.\r\n\r\n- [x] Pesquisar leitor pronto\r\n- [ ] Desenhar a tela, ver [[Tailwind CSS]]\r\n\r\n> [!tip] Lembrete\r\n> Testar com arquivo grande.\r\n');
por('02 Ideias/Painel da TV.md', '## Painel\nMostrar o clima na TV.'); por('03 Referências/Tailwind CSS.md', '---\ntipo: referencia\nlink: https://tailwindcss.com\n---\n## Por que guardei\nClasses prontas.');
por('03 Referências/Com chave.md', 'token: ab12cd34ef56gh78ij'); por('03 Referências/Grafo/grafo.html', '<b>');

// ---------- abrir e controlar os Radares ----------
const filhos = [], abertos = [];
async function abrir(nome, id, porta, cofre, inicial) {
  const dados = path.join(SAIDA, 'dados-' + nome); fs.mkdirSync(dados, { recursive: true });
  if (inicial) fs.writeFileSync(path.join(dados, 'ajustes.json'), JSON.stringify({ sbUrl: 'https://teste.supabase.co', sbKey: id, nome }));
  const env = { ...process.env, RADAR_APP: APP, RADAR_DATA: dados, RADAR_HASH: 'pular&cofre', RADAR_COFRE: cofre || '' }; delete env.ELECTRON_RUN_AS_NODE;
  const f = spawn(process.env.ELECTRON, ['--remote-debugging-port=' + porta, '--user-data-dir=' + dados], { env, stdio: 'ignore' }); filhos.push(f);
  const alvo = await ate(async () => (await (await fetch(`http://127.0.0.1:${porta}/json`)).json()).find(t => t.type === 'page' && t.url.includes('index.html')), nome + ' abrir', 30000);
  const ws = new WebSocket(alvo.webSocketDebuggerUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let n = 0; const esp = new Map(), erros = [];
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id) { esp.get(d.id)(d); esp.delete(d.id); } else if (d.method === 'Runtime.exceptionThrown') erros.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text); else if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') erros.push(d.params.args.map(a => a.value || a.description).join(' ')); };
  const cmd = (method, params = {}) => new Promise(r => { esp.set(++n, r); ws.send(JSON.stringify({ id: n, method, params })); });
  await cmd('Runtime.enable'); await cmd('Page.enable');
  const js = async t => { const r = await cmd('Runtime.evaluate', { expression: t, awaitPromise: true, returnByValue: true }); if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description); return r.result.result.value; };
  const eu = {
    nome, erros, js, cmd,
    texto: () => js(`document.querySelector('#main').innerText`),
    ve: (t, oque) => ate(async () => (await js(`document.querySelector('#main').innerText+' '+document.querySelector('#toasts').innerText`)).includes(t), nome + ' ver "' + (oque || t) + '"'),
    clicar: s => ate(() => js(`(()=>{const b=document.querySelector(${JSON.stringify(s)});if(!b||b.disabled)return false;b.click();return true})()`), nome + ' clicar ' + s),
    nota: t => ate(() => js(`(()=>{const b=[...document.querySelectorAll('[data-nota]')].find(x=>x.querySelector('.t').textContent===${JSON.stringify(t)});if(!b)return false;b.click();return true})()`), nome + ' abrir nota ' + t),
    digitar: (s, t) => js(`(()=>{const e=document.querySelector(${JSON.stringify(s)});e.focus();e.value=${JSON.stringify(t)};e.dispatchEvent(new Event('input',{bubbles:true}))})()`),
    foto: async a => { await espera(500); const r = await cmd('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(SAIDA, a + '.png'), Buffer.from(r.result.data, 'base64')); },
    fechar: async () => { abertos.splice(abertos.indexOf(eu), 1); ws.close(); f.kill(); await espera(700); }
  };
  abertos.push(eu); return eu;
}

let falhou = false;
setTimeout(() => { console.log('FALHOU: passou de 90 s'); for (const f of filhos) f.kill(); process.exit(1); }, 90000).unref();
try {
  const rui = await abrir('rui', DONO, 9341, COFRE, true);
  await rui.ve('Falta preparar o cofre na nuvem'); await rui.foto('1-preparar');
  await db.exec(sqlCofre(DONO)); instalado = true; foto = await fotografar();
  await rui.clicar('#cf-tentar'); await rui.ve('O cofre está vazio'); await rui.foto('2-vazio');
  await rui.clicar('#cf-ligar'); await rui.ve('Painel da TV');
  await ate(() => foto.cofre_notas.size === 3, 'três notas subirem'); await espera(500);
  assert.deepEqual([...foto.cofre_notas.values()].map(n => n.caminho).sort(), ['02 Ideias/App de leitura de PDF.md', '02 Ideias/Painel da TV.md', '03 Referências/Tailwind CSS.md']);
  ok('só subiram as notas das duas pastas; regras, projetos, html e nota com chave ficaram');
  await rui.nota('App de leitura de PDF'); await rui.ve('modo noturno'); await rui.foto('3-nota');

  const bia = await abrir('bia', AMIGA, 9342, '', true);
  await bia.ve('Você ainda não tem acesso'); await bia.foto('4-sem-acesso');
  await bia.clicar('#cf-pedir'); await bia.ve('Pedido enviado');
  await ate(() => rui.js(`document.querySelector('#n-cofre').textContent==='1'`), 'pedido aparecer no menu do dono');
  await rui.clicar('#cf-acesso'); await rui.ve('pediu acesso'); await rui.ve('Com chave.md'); await rui.foto('5-pessoas');
  await rui.clicar('[data-papel=ler]'); await bia.ve('Painel da TV');
  await bia.nota('Painel da TV'); await bia.ve('Só leitura'); assert.ok(!(await bia.js(`!!document.querySelector('#cf-editar,#cf-nova')`)));
  ok('pedido, liberação em tempo real e modo só leitura');
  await rui.js(`(()=>{const s=document.querySelector('[data-mudar]');s.value='editar';s.dispatchEvent(new Event('change',{bubbles:true}))})()`);
  await ate(() => bia.js(`!!document.querySelector('#cf-editar')`), 'Bia poder editar');
  await rui.clicar('#cf-voltar');

  await bia.clicar('#cf-editar'); await rui.nota('Painel da TV'); await rui.ve('Bia está editando'); await rui.foto('6-editando-junto');
  await bia.digitar('#cf-txt', 'Texto novo da Bia'); await bia.foto('7-editor'); await bia.clicar('#cf-salvar'); await bia.ve('Nota salva');
  await rui.ve('Texto novo da Bia'); await ate(() => ler('02 Ideias/Painel da TV.md') === 'Texto novo da Bia', 'arquivo do cofre mudar');
  ok('Bia editou, apareceu para o Rui e no arquivo do Obsidian');
  por('02 Ideias/Painel da TV.md', 'Mudei no Obsidian'); await bia.ve('Mudei no Obsidian'); ok('mudança feita no Obsidian chegou na Bia');

  // as duas pontas mudam a mesma nota
  await bia.clicar('#cf-editar'); await bia.digitar('#cf-txt', 'Versão da Bia'); por('02 Ideias/Painel da TV.md', 'Versão do Rui');
  await bia.ve('salvou outra versão enquanto você escrevia'); await bia.foto('8-conflito'); await bia.clicar('#cf-salvar'); await bia.ve('Seu texto ficou em outra nota');
  const copia = await ate(() => fs.readdirSync(arq('02 Ideias')).find(f => f.includes('versão de Bia')), 'cópia chegar no cofre');
  assert.equal(ler('02 Ideias/' + copia), 'Versão da Bia'); assert.equal(ler('02 Ideias/Painel da TV.md'), 'Versão do Rui'); ok('conflito guardou os dois textos: ' + copia);

  await bia.clicar('#cf-nova'); await bia.ve('Criar nota'); await bia.digitar('#cf-nome', 'a/b'); await bia.js(`document.querySelector('#cf-fnova').requestSubmit()`); await bia.ve('O nome não pode ter');
  await bia.digitar('#cf-nome', 'Ideia da Bia'); await bia.digitar('#cf-txt', 'Oi'); await bia.foto('9-nova'); await bia.js(`document.querySelector('#cf-fnova').requestSubmit()`); await bia.ve('Nota criada');
  await ate(() => (ler('02 Ideias/Ideia da Bia.md') || '').endsWith('Oi'), 'nota nova no cofre'); assert.match(ler('02 Ideias/Ideia da Bia.md'), /tipo: ideia/);
  await bia.clicar('#cf-apagar'); await ate(() => ler('02 Ideias/Ideia da Bia.md') === null && ler('.trash/02 Ideias/Ideia da Bia.md'), 'ir para a lixeira do Obsidian');
  await bia.js(`[...document.querySelectorAll('.toast button')].pop().click()`); await ate(() => (ler('02 Ideias/Ideia da Bia.md') || '').endsWith('Oi'), 'desfazer'); ok('criar, apagar (lixeira do Obsidian) e desfazer');

  // PC do dono desligado
  await rui.fechar();
  await bia.nota('Tailwind CSS'); await bia.clicar('#cf-editar'); await bia.digitar('#cf-txt', 'Mudou com o PC do Rui desligado'); await bia.clicar('#cf-salvar'); await bia.ve('Nota salva');
  fs.rmSync(arq('02 Ideias/Ideia da Bia.md')); por('02 Ideias/Feita offline.md', 'offline');
  const rui2 = await abrir('rui', DONO, 9343, COFRE, false);
  await ate(() => ler('03 Referências/Tailwind CSS.md') === 'Mudou com o PC do Rui desligado', 'cofre se atualizar ao abrir'); await bia.ve('Feita offline');
  await ate(() => [...foto.cofre_notas.values()].find(n => n.caminho.includes('Ideia da Bia'))?.apagada, 'apagada offline sair da nuvem'); ok('PC do dono desligado: tudo se acertou ao abrir');

  // sem internet, o rascunho fica
  await bia.nota('Tailwind CSS'); await bia.clicar('#cf-editar'); await bia.digitar('#cf-txt', 'escrito sem internet'); caido = true; await bia.clicar('#cf-salvar'); await bia.ve('Não salvou'); caido = false;
  await bia.clicar('#cf-salvar'); await bia.ve('escrito sem internet'); await ate(() => ler('03 Referências/Tailwind CSS.md') === 'escrito sem internet', 'salvar depois'); ok('sem internet avisa, guarda o rascunho e salva depois');

  // releitura lenta da nuvem não pode desfazer o que mudou enquanto ela vinha
  atraso = 2500; await rui2.js(`dispatchEvent(new Event('online'))`); await espera(400); por('03 Referências/Tailwind CSS.md', 'mais novo');
  await ate(() => [...foto.cofre_notas.values()].some(n => n.conteudo === 'mais novo'), 'subir durante a releitura'); await espera(3500); atraso = 0;
  assert.equal(ler('03 Referências/Tailwind CSS.md'), 'mais novo'); await rui2.nota('Tailwind CSS'); await rui2.ve('mais novo'); ok('releitura lenta da nuvem não desfaz o que é mais novo');

  // apagar muita coisa pede confirmação
  for (let i = 0; i < 8; i++) por(`03 Referências/lote ${i}.md`, 'n' + i);
  const lote = () => [...foto.cofre_notas.values()].filter(n => n.caminho.includes('lote') && !n.apagada).length;
  await ate(() => lote() === 8, 'lote subir'); for (let i = 0; i < 8; i++) fs.rmSync(arq(`03 Referências/lote ${i}.md`));
  await rui2.clicar('#cf-acesso'); await rui2.ve('8 notas sumiram'); assert.equal(lote(), 8);
  fs.renameSync(arq('03 Referências'), arq('Outro nome')); await espera(2500); assert.equal(lote(), 8); fs.renameSync(arq('Outro nome'), arq('03 Referências')); await rui2.ve('8 notas sumiram');
  await rui2.clicar('#cf-sim'); await ate(() => lote() === 0, 'confirmar'); ok('sumiço em massa e pasta renomeada não apagam nada sem confirmar');

  // liberar e tirar pasta
  const marcar = p => ate(() => rui2.js(`(()=>{const i=[...document.querySelectorAll('#cf-pastas input')].find(x=>x.value===${JSON.stringify(p)});if(!i||i.disabled)return false;i.click();return true})()`), 'marcar ' + p);
  assert.ok(!(await rui2.texto()).includes('06 Regras')); await marcar('01 Projetos/ytbaixar'); await bia.nota('ytbaixar'); await rui2.foto('10-pastas');
  await marcar('02 Ideias'); await ate(async () => !(await bia.texto()).includes('Painel da TV'), 'Ideias sair da Bia'); assert.equal(ler('02 Ideias/Painel da TV.md'), 'Versão do Rui');
  await marcar('02 Ideias'); await bia.nota('Painel da TV'); ok('liberar e tirar pasta, sem mexer nos arquivos');

  await rui2.js(`(()=>{const s=document.querySelector('[data-mudar]');s.value='remover';s.dispatchEvent(new Event('change',{bubbles:true}))})()`);
  await bia.ve('Você ainda não tem acesso'); assert.ok(!(await bia.texto()).includes('Versão do Rui')); ok('tirar acesso fecha o cofre da Bia na hora');
  assert.equal(ler('06 Regras/Geral.md'), 'regra secreta'); assert.equal(ler('01 Projetos/conta/conta.md'), 'pessoal');
  await rui2.js(`document.querySelector('[data-r=funil]').click()`); await rui2.ve('Funil'); await rui2.js(`document.querySelector('[data-r=ajustes]').click()`); await rui2.ve('Ajustes'); assert.equal(await rui2.js(`!!document.querySelector('#upd-prog')`), false, 'programa novo não pode pedir para instalar de novo'); assert.equal(await rui2.js('window.radar.casca'), 3); await rui2.js(`document.querySelector('[data-r=painel]').click()`); await rui2.ve('Metas do mês'); ok('as outras abas continuam abrindo');
  const er = [...rui.erros, ...bia.erros, ...rui2.erros].filter(e => !/ERR_EMPTY_RESPONSE|Failed to fetch/.test(e)); assert.deepEqual(er, []); ok('nenhum erro no console');
  console.log('TUDO CERTO');
} catch (e) { falhou = true;
  for (const x of abertos) { await x.foto('falha-' + x.nome); console.log('--- ' + x.nome, x.erros, (await x.js('document.body.innerText')).replace(/\s+/g, ' ').slice(0, 900)); }
  console.log('FALHOU: ' + e.stack); }
for (const f of filhos) f.kill();
process.exit(falhou ? 1 : 0);
