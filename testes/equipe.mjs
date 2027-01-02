// Prova de foto de perfil, conjuntos e equipe online: duas pessoas no navegador, com uma nuvem de mentira na memória.
// Variáveis: SAIDA (pasta temporária). Precisa do Playwright com Chromium.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

const APP = path.resolve(import.meta.dirname, '../app'), SAIDA = path.join(process.env.SAIDA, 'equipe'); fs.rmSync(SAIDA, { recursive: true, force: true }); fs.mkdirSync(SAIDA, { recursive: true });
const TIPOS = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, r) => { const p = path.join(APP, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (!p.startsWith(APP) || !fs.existsSync(p)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TIPOS[path.extname(p)] || 'application/octet-stream' }); r.end(fs.readFileSync(p)); });
await new Promise(r => srv.listen(0, '127.0.0.1', r)); const URL0 = `http://127.0.0.1:${srv.address().port}/index.html#pular&painel`;

// ---------- nuvem de mentira ----------
const banco = { leads: new Map(), config: new Map(), prints: new Map() }, presentes = {}, paginas = new Map();
let recusar = false;
const espalhar = m => Promise.all([...paginas.values()].map(p => p.evaluate(x => window.__chegou && window.__chegou(x), m).catch(() => {})));
const nuvem = quem => async b => {
  if (b.tipo === 'track') { presentes[quem] = [b.p]; await espalhar({ presenca: presentes }); return {}; }
  const t = banco[b.t], pk = b.t === 'config' ? 'key' : 'id';
  if (b.op === 'select') return { data: b.eq ? t.get(b.eq) || null : [...t.values()] };
  if (recusar) return { error: { message: 'recusado no teste' } };
  if (b.op === 'delete') { t.delete(b.eq); espalhar({ t: b.t, eventType: 'DELETE', new: {}, old: { [pk]: b.eq } }); return {}; }
  for (const l of [].concat(b.l)) { t.set(l[pk], l); espalhar({ t: b.t, eventType: 'UPDATE', new: l, old: {} }); } return {};
};
const FALSO = `window.supabase={createClient(u,quem){
class Q{constructor(t){this.b={t,op:'select'}}select(){return this}range(a){this.resto=a>0;return this}limit(){return this}eq(c,v){this.b.eq=v;return this}in(){return this}maybeSingle(){return this}
upsert(l){this.b.op='upsert';this.b.l=l;return this}delete(){this.b.op='delete';return this}then(a,b){return(this.b.t.startsWith('cofre')?Promise.resolve({data:[]}):window.__nuvem(this.b)).then(r=>({data:null,error:null,...r})).then(a,b)}}
return{auth:{getSession:async()=>({data:{session:{user:{id:quem,email:quem+'@teste.test',user_metadata:{nome:quem==='rui'?'Rui Dono':'Bia Silva'}}}}}),signOut:async()=>{}},
from:t=>new Q(t),rpc:async()=>({data:null,error:{message:'sem cofre',code:'PGRST202'}}),removeChannel:async()=>{},
channel(nome){const f=[];let est={};const c={on(k,o,cb){f.push([k,o,cb]);return c},presenceState:()=>est,track:p=>window.__nuvem({tipo:'track',p}),
subscribe(cb){if(nome!=='radar-equipe')return c;window.__status=cb;window.__chegou=d=>{if(d.presenca){est=d.presenca;f.filter(x=>x[0]==='presence').forEach(x=>x[2]())}else f.filter(x=>x[1].table===d.t).forEach(x=>x[2](d))};setTimeout(()=>cb('SUBSCRIBED'));return c}};return c}}}};`;

const nav = await chromium.launch(), erros = [];
async function abrir(quem, { local = false, versao, tam = [1360, 860], pagina } = {}) {
  const ctx = await nav.newContext({ viewport: { width: tam[0], height: tam[1] }, deviceScaleFactor: Number(process.env.ESCALA || 1) }), p = await ctx.newPage();
  p.on('pageerror', e => erros.push(quem + ': ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load|ERR_/.test(m.text())) erros.push(quem + ': ' + m.text()); });
  await p.route('**/vendor/supabase.js', r => r.fulfill({ contentType: 'text/javascript', body: FALSO })); await p.route(/^https:/, r => r.abort());
  await p.exposeFunction('__nuvem', nuvem(quem));
  await p.addInitScript(({ quem, local, versao, leads }) => {
    if (versao) localStorage.setItem('radar-versao', versao);
    const guarda = { s: local ? { nome: 'Rui Dono' } : { sbUrl: 'x', sbKey: quem, nome: quem }, d: { leads: local ? leads : {}, config: {} } };
    window.__guarda = guarda;
    window.radar = { casca: 3, settings: { get: async () => guarda.s, set: async v => { guarda.s = v; } }, db: { load: async () => structuredClone(guarda.d), save: async v => { guarda.d = structuredClone(v); } }, print: { get: async () => '', set: async () => {} }, notify() {}, open() {}, onGoto() {}, onAtualizacao(cb) { window.__atualizacao = cb; }, reiniciar() { window.__reiniciou = true; } };
  }, { quem, local, versao, leads: local ? Object.fromEntries(LEADS.map(l => [l.id, l])) : {} });
  if (!local) paginas.set(quem, p);
  await p.goto(URL0); await p.waitForSelector('#app:not([hidden])');
  return p;
}
const ok = t => console.log('  ok  ' + t), foto = (p, n) => p.waitForTimeout(450).then(() => p.screenshot({ path: path.join(SAIDA, n + '.png') }));
const NOMES = ['Barbearia do Léo', 'Pizzaria Bella', 'Açaí da Praia', 'Salão Flor', 'Padaria Sol', 'Barbearia Centro', 'Studio Nails', 'Lava Jato Azul', 'Hamburgueria 82', 'Pet Shop Mimo'], ETAPAS = ['achado', 'avaliado', 'mensagem', 'respondeu', 'fechado'];
const LEADS = NOMES.map((nome, i) => ({ id: 'l' + i, nome, categoria: nome.split(' ')[0].toLowerCase(), endereco: 'Jatiúca', status: ETAPAS[i % 5], responsavel: i % 3 ? 'Rui Dono' : 'Bia Silva', historico: [{ em: Date.now() - i * 3e6, quem: i % 2 ? 'Rui Dono' : 'Bia Silva', tipo: 'criou', txt: 'Adicionou ao funil' }], atualizadoEm: 1000 - i, site: i % 4 ? '' : 'https://x.test', valor: i % 5 === 4 ? 700 : undefined }));
for (const l of LEADS) banco.leads.set(l.id, { id: l.id, data: l });
// Foto de teste: a metade esquerda é vermelha e a direita, azul.
const jpg = async (p, w, h) => Buffer.from((await p.evaluate(([w, h]) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = '#c33'; g.fillRect(0, 0, w / 2, h); g.fillStyle = '#36c'; g.fillRect(w / 2, 0, w / 2, h); g.fillStyle = '#fff'; g.beginPath(); g.arc(w / 2, h * .45, h * .2, 0, 7); g.fill(); return c.toDataURL('image/jpeg', .9); }, [w, h])).split(',')[1], 'base64');

try {
  const rui = await abrir('rui'), bia = await abrir('bia');
  const eq = p => p.locator('#sync-card');
  await rui.waitForFunction(() => document.querySelector('#sync-card').innerText.includes('2 online'));
  await bia.click('[data-r=funil]'); await eq(rui).getByText('No Funil').waitFor(); ok('os dois aparecem online, com a tela em que estão');

  // foto
  await rui.click('#eu-foto');
  const enviar = (name, buffer) => rui.setInputFiles('#ft-arq', { name, mimeType: 'image/jpeg', buffer }), erro = t => rui.locator('#ft-erro', { hasText: t }).waitFor();
  await enviar('foto.jpg', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>')); await erro('não é uma foto');
  await enviar('foto.jpg', Buffer.concat([Buffer.from('MZ'), Buffer.alloc(200)])); await erro('não é uma foto');
  const gigante = Buffer.alloc(60); Buffer.from('\x89PNG\r\n\x1a\n', 'latin1').copy(gigante); gigante.writeUInt32BE(20000, 16); gigante.writeUInt32BE(20000, 20); await enviar('x.png', gigante); await erro('grande demais');
  assert.equal(await rui.locator('#ft-salvar').isVisible(), false); ok('SVG, programa disfarçado e imagem gigante são recusados');
  const limpa = await jpg(rui, 900, 600), gps = Buffer.from('Exif\0\0GPS-SEGREDO', 'latin1'), app1 = Buffer.alloc(4); app1.writeUInt16BE(0xffe1); app1.writeUInt16BE(gps.length + 2, 2);
  await enviar('eu.jpg', Buffer.concat([limpa.subarray(0, 2), app1, gps, limpa.subarray(2)])); await rui.waitForSelector('#ft-salvar:visible');
  const cor = () => rui.evaluate(() => [...document.querySelector('.foto-area canvas').getContext('2d').getImageData(128, 250, 1, 1).data]);
  await foto(rui, '1-foto'); const cx = await rui.locator('.foto-area canvas').boundingBox();
  await rui.mouse.move(cx.x + 110, cx.y + 110); await rui.mouse.down(); await rui.mouse.move(cx.x + 170, cx.y + 110, { steps: 4 }); await rui.mouse.up();
  assert.ok((await cor())[0] > 150, 'arrastar para a direita mostra o lado esquerdo'); await rui.fill('#ft-zoom', '2'); await rui.fill('#ft-zoom', '1');
  recusar = true; await rui.click('#ft-salvar'); await erro('Não salvou na nuvem'); recusar = false; await rui.click('#ft-salvar'); await rui.locator('.toast', { hasText: 'Foto de perfil salva' }).waitFor();
  const gravada = banco.config.get('perfil:rui').value.foto; assert.ok(gravada.startsWith('data:image/jpeg') && gravada.length < 60000); assert.ok(!Buffer.from(gravada.split(',')[1], 'base64').includes('GPS-SEGREDO'));
  await bia.waitForSelector('#sync-card .pes:not(#eu-foto) img'); await bia.waitForSelector('.kcard .avatar img'); ok('foto ajustada, sem localização escondida, e a Bia vê na hora; falha da nuvem avisa');
  banco.config.set('perfil:mau', { key: 'perfil:mau', value: { nome: 'Mau', foto: 'data:image/jpeg;base64,x" onerror="alert(1)' } }); await espalhar({ t: 'config', eventType: 'INSERT', new: banco.config.get('perfil:mau'), old: {} });
  await eq(rui).getByText('Mau').waitFor(); assert.equal(await rui.locator('img[onerror]').count(), 0); banco.config.delete('perfil:mau'); await espalhar({ t: 'config', eventType: 'DELETE', new: {}, old: { key: 'perfil:mau' } }); ok('foto adulterada na nuvem não entra');

  // conjuntos
  await rui.click('[data-r=conjuntos]'); await foto(rui, '2-vazio'); await rui.click('#cj-novo'); await rui.waitForSelector('.marcando');
  for (const n of ['Barbearia do Léo', 'Barbearia Centro', 'Salão Flor']) await rui.locator('.kcard', { hasText: n }).click();
  assert.equal(await rui.locator('#drawer.on').count(), 0); await rui.getByText('3 empresas selecionadas').waitFor();
  banco.leads.get('l1').data.nome = 'Pizzaria Bella Nova'; await espalhar({ t: 'leads', eventType: 'UPDATE', new: banco.leads.get('l1') }); await rui.getByText('Pizzaria Bella Nova').waitFor(); await rui.getByText('3 empresas selecionadas').waitFor(); await foto(rui, '3-selecao');
  await rui.click('[data-b=juntar]'); await rui.fill('#cj-nome', 'Beleza <b>Jatiúca'); await foto(rui, '4-nome'); await rui.keyboard.press('Enter');
  await rui.locator('.toast', { hasText: '3 empresas em' }).waitFor(); assert.equal(await rui.locator('.marcando').count(), 0);
  await bia.waitForSelector('#f-cj'); await bia.selectOption('#f-cj', { index: 1 }); assert.equal(await bia.locator('.kcard').count(), 3); await foto(bia, '5-filtro'); ok('seleção sobrevive a mudança do colega, vira conjunto e filtra o Funil da Bia');
  await rui.click('.toast button'); await rui.click('#cj-ren'); await rui.fill('#cj-nome2', 'Barbearias e salões'); await rui.keyboard.press('Enter'); await rui.getByText('Conjunto renomeado').waitFor();
  await bia.click('[data-r=conjuntos]'); await bia.locator('h2', { hasText: 'Barbearias e salões' }).waitFor(); ok('renomear aparece para os dois');
  await bia.locator('[data-tirar]').first().click(); await rui.waitForFunction(() => document.querySelectorAll('#main [data-tirar]').length === 2); assert.equal(await bia.locator('#drawer.on').count(), 0); await bia.click('.toast button'); await rui.waitForFunction(() => document.querySelectorAll('#main [data-tirar]').length === 3); ok('tirar empresa e desfazer');

  // segundo conjunto com nome repetido, e depois num que já existe
  await rui.click('[data-r=funil]'); await rui.locator('.kcard', { hasText: 'Padaria Sol' }).click({ modifiers: ['Control'] }); await rui.getByText('1 empresa selecionada').waitFor(); await rui.click('[data-b=juntar]');
  await rui.fill('#cj-nome', 'barbearias e saloes'); await rui.keyboard.press('Enter'); await rui.getByText('Já existe um conjunto com esse nome').waitFor(); await rui.selectOption('#cj-onde', { index: 1 }); await rui.locator('dialog .pri').click();
  await rui.locator('.toast', { hasText: '1 empresa em Barbearias e salões' }).waitFor(); await rui.click('.toast button'); await rui.waitForFunction(() => document.querySelectorAll('#main [data-tirar]').length === 4); await foto(rui, '6-conjunto');
  await rui.click('#cj-del'); await rui.getByText('Nenhum conjunto ainda').waitFor(); await bia.getByText('Nenhum conjunto ainda').waitFor(); await rui.click('.toast button'); await bia.waitForSelector('#cj-ren'); ok('nome repetido é barrado, colocar em conjunto existente, excluir e desfazer');
  await rui.click('[data-r=funil]'); await rui.click('#f-sel'); await rui.keyboard.press('Escape'); assert.equal(await rui.locator('.marcando').count(), 0);
  await rui.click('#f-sel'); await rui.locator('.kcard').first().focus(); await rui.keyboard.press('Space'); await rui.getByText('1 empresa selecionada').waitFor(); await rui.click('[data-r=painel]'); ok('seleção pelo teclado e Esc');

  // busca: quem não está no funil entra junto
  await rui.route('https://nominatim.openstreetmap.org/**', r => r.fulfill({ json: [{ boundingbox: ['-9.7', '-9.6', '-35.8', '-35.7'], lat: '-9.65', lon: '-35.7', display_name: 'Maceió', osm_type: 'relation', osm_id: 1 }], headers: { 'access-control-allow-origin': '*' } }));
  await rui.route(/overpass|maps\.vk/, r => r.fulfill({ json: { elements: [1, 2, 3].map(i => ({ type: 'node', id: i, lat: -9.65, lon: -35.7, tags: { name: 'Achada ' + i, shop: 'hairdresser' } })) }, headers: { 'access-control-allow-origin': '*' } }));
  await rui.click('[data-r=buscar]'); await rui.fill('#b-term', 'barbearia'); await rui.fill('#b-place', 'Maceió'); await rui.click('#fbusca .pri'); await rui.waitForSelector('[data-sel]');
  await rui.locator('[data-sel]').first().check(); await rui.locator('[data-sel]').nth(1).check(); assert.equal(await rui.evaluate(() => document.querySelector('#b-todos').indeterminate), true); await foto(rui, '7-busca');
  await rui.click('[data-b=juntar]'); await rui.selectOption('#cj-onde', ''); await rui.fill('#cj-nome', 'Da busca'); await rui.keyboard.press('Enter'); await rui.locator('.toast', { hasText: '2 empresas em Da busca' }).waitFor(); assert.equal(banco.leads.size, 12); ok('marcar na busca coloca no funil e no conjunto');

  // sair e cair
  await rui.click('[data-r=painel]'); paginas.delete('bia'); await bia.close(); delete presentes.bia; await espalhar({ presenca: presentes }); await eq(rui).getByText('Saiu agora').waitFor(); await eq(rui).getByText('1 online').waitFor(); await foto(rui, '8-saiu');
  await rui.evaluate(() => window.__status('CHANNEL_ERROR')); await eq(rui).getByText('Reconectando').waitFor(); await rui.evaluate(() => window.__status('SUBSCRIBED')); await eq(rui).getByText('1 online').waitFor(); ok('quem saiu mostra quando esteve online, e queda de conexão avisa');

  // só neste PC, vindo da versão 11, na menor janela
  const sozinho = await abrir('local', { local: true, versao: 11, tam: [1080, 680] });
  await sozinho.waitForSelector('dialog.popup #nov-foto'); assert.ok(await sozinho.locator('dialog.popup li').count() >= 3); await foto(sozinho, '9-novidades');
  await sozinho.click('#nov-foto'); await sozinho.setInputFiles('#ft-arq', { name: 'eu.jpg', mimeType: 'image/jpeg', buffer: limpa }); await sozinho.click('#ft-salvar'); await sozinho.waitForSelector('#eu-foto img');
  await sozinho.waitForFunction(() => window.__guarda.d.config['perfil:local']?.foto); await sozinho.click('[data-r=ajustes]'); await foto(sozinho, '10-ajustes'); await sozinho.click('#foto'); await sozinho.click('#ft-tirar'); await sozinho.getByText('Foto de perfil removida').waitFor(); assert.equal(await sozinho.locator('#f-perfil .avatar img').count(), 0);
  await sozinho.click('[data-r=funil]'); await sozinho.click('#f-sel'); await sozinho.click('[data-b=todas]'); await foto(sozinho, '11-pequena'); ok('sem nuvem: novidades, foto salva e removida, seleção na menor janela');
  await sozinho.evaluate(() => window.__atualizacao({ tipo: 'pronta', versao: 13, notas: 'Uma coisa.\nOutra coisa.' })); await sozinho.waitForSelector('#upd-agora', { timeout: 9000 }); await foto(sozinho, '12-atualizar'); await sozinho.click('#upd-agora'); assert.equal(await sozinho.evaluate(() => window.__reiniciou), true); ok('pop-up de atualização reinicia');
  assert.deepEqual(erros, []); ok('nenhum erro no console');
  console.log('TUDO CERTO');
} catch (e) { process.exitCode = 1; for (const [q, p] of paginas) await p.screenshot({ path: path.join(SAIDA, 'falha-' + q + '.png') }).catch(() => {}); console.log('FALHOU: ' + e.stack, erros); }
await nav.close(); srv.close();
