// Radar de Clientes — início, menu e navegação.
import { $, $$, esc, icon, toast, on, sleep } from './util.js';
import { store, loadSettings, initStore, login, me, saveSettings } from './store.js';
import { painel, buscar, funil, mapaView, metasView, ajustes, paleta, setFiltroFunil } from './views.js';
import { abrirLead, fecharLead, atualizarGaveta, leadAberto } from './drawer.js';
import { leadsArr, retornos, siteRuim, presenca, atrasado } from './leads.js';
import { iniciarAbertura } from './splash.js';
import { cofreView } from './cofre.js';
import { cofre, iniciarCofre } from './cofre-dados.js';
import { vigiarAtualizacoes } from './atualizar.js';

const NAV = [
  ['painel', 'Painel', 'layout-dashboard', painel],
  ['buscar', 'Buscar negócios', 'search', buscar],
  ['funil', 'Funil', 'columns-3', funil],
  ['mapa', 'Mapa', 'map', mapaView],
  ['cofre', 'Cofre', 'folder', cofreView],
  ['metas', 'Metas', 'target', metasView],
  ['ajustes', 'Ajustes', 'settings', ajustes]
];
let rota = 'painel';

export function ir(r) {
  rota = r;
  $$('#nav .nav-item').forEach(b => b.classList.toggle('active', b.dataset.r === r));
  (NAV.find(n => n[0] === r) || NAV[0])[3]();
  $('#main').scrollTop = 0;
}

function montarMenu() {
  $('#nav').innerHTML = NAV.map(([r, n, ic]) => `<button class="nav-item draw-in" data-r="${r}">${icon(ic)}<span>${n}</span>${r === 'funil' || r === 'cofre' ? `<span class="count" id="n-${r}"></span>` : ''}</button>`).join('');
  $('#open-search').innerHTML = `${icon('search')}<span>Procurar</span><kbd>/</kbd>`;
  $('#open-search').classList.add('draw-in');
  $('#nav').onclick = e => { const b = e.target.closest('[data-r]'); if (b) ir(b.dataset.r); };
  $('#open-search').onclick = paleta;
  $('#quick').onclick = e => { const b = e.target.closest('[data-q]'); if (b) { setFiltroFunil(b.dataset.q); ir('funil'); } };
  $('#brand').onclick = () => ir('ajustes');
  $('#main').addEventListener('click', e => {
    const li = e.target.closest('[data-lead]'); if (li) abrirLead(li.dataset.lead);
    const go = e.target.closest('[data-go]'); if (go) ir(go.dataset.go);
  });
  $('#drawer-scrim').onclick = fecharLead;
  document.addEventListener('keydown', e => {
    const typing = e.target.matches && e.target.matches('input,textarea,select');
    if (e.key === '/' && !typing && !document.querySelector('dialog[open]')) { e.preventDefault(); paleta(); }
    if (e.key === 'Escape' && leadAberto() && !document.querySelector('dialog[open]')) fecharLead();
  });
  window.radar.onGoto(r => ir(r));
}

function atualizarLateral() {
  const ls = leadsArr();
  const n = $('#n-funil'); if (n) n.textContent = ls.filter(l => !['fechado', 'perdido'].includes(l.status)).length || '';
  const q = [['retorno', 'Retornos pendentes', '#ff7a66', retornos().length], ['ruim', 'Sites ruins', '#fb923c', ls.filter(siteRuim).length], ['semsite', 'Sem site', '#60a5fa', ls.filter(l => presenca(l) !== 'site').length], ['meus', 'Meus negócios', '#a1a1aa', ls.filter(l => l.responsavel === me()).length]];
  $('#quick').innerHTML = q.map(([k, t, c, v]) => `<button class="nav-item" data-q="${k}"><span class="sq" style="background:${c}"></span><span>${t}</span><span class="count">${v || ''}</span></button>`).join('');
  $('#brand-sub').textContent = me().split(' ')[0];
  const card = $('#sync-card');
  if (store.mode === 'cloud') {
    const on = store.online.length ? store.online : [me()];
    card.innerHTML = `<div class="badge-ico">${icon('cloud')}</div><div class="ttl">Nuvem conectada</div><p>Tudo aparece na hora nos dois PCs.</p><div class="dots">${on.map(n => `<span class="who"><i></i>${esc(n.split(' ')[0])}</span>`).join('')}</div>`;
  } else {
    card.innerHTML = `<div class="badge-ico">${icon('cloud-off')}</div><div class="ttl">Só neste PC</div><p>Conecte a nuvem grátis para ver os mesmos dados que seu amigo.</p><button class="pri" style="width:100%" id="go-cloud">Conectar nuvem</button>`;
    $('#go-cloud').onclick = () => ir('ajustes');
  }
}

// Redesenha a tela quando os dados mudam (inclusive quando o amigo mexe).
let redraw = null;
function aoMudarDados(d) {
  clearTimeout(redraw);
  redraw = setTimeout(() => {
    atualizarLateral();
    atualizarGaveta();
    const a = document.activeElement;
    const digitando = a && $('#main').contains(a) && a.matches('input,textarea,select');
    if (!digitando && !document.querySelector('dialog[open]') && rota !== 'buscar' && rota !== 'ajustes' && rota !== 'mapa' && rota !== 'cofre') ir(rota);
  }, 120);
  if (d && d.remote && d.by && d.by !== me()) avisoAmigo(d.by);
}
let ultimoAviso = 0;
function avisoAmigo(quem) { if (Date.now() - ultimoAviso > 20000) { ultimoAviso = Date.now(); toast(`${quem.split(' ')[0]} atualizou o funil.`, { icon: 'users' }); } }

// Lembrete de retorno: notificação do Windows ao abrir e a cada hora.
const avisados = new Set();
function checarRetornos() {
  const r = retornos().filter(l => !avisados.has(l.id + ':' + l.retornoEm));
  if (!r.length) return;
  r.forEach(l => avisados.add(l.id + ':' + l.retornoEm));
  const nomes = r.slice(0, 3).map(l => l.nome).join(', ');
  window.radar.notify(`${r.length} retorno${r.length > 1 ? 's' : ''} para hoje`, `${nomes}${r.length > 3 ? ' e mais ' + (r.length - 3) : ''} ainda não responderam. Hora de chamar de novo.`);
}

// ---------- Login (modo nuvem) ----------
function telaLogin() {
  return new Promise(res => {
    const el = $('#login'); el.hidden = false;
    el.innerHTML = `<form class="card login-box draw-in" id="flogin"><div class="brand-logo" style="width:34px;height:34px"></div><h1>Entrar no Radar</h1><p class="muted small" style="margin:0 0 18px">Use a mesma conta nos dois computadores para ver os mesmos dados.</p>
      <div class="tabs" id="lt" style="margin-bottom:14px"><button type="button" class="on" data-m="entrar">Entrar</button><button type="button" data-m="criar">Criar conta</button></div>
      <div class="field" id="lnome" hidden><label>Seu nome</label><input name="nome" value="${esc(store.settings.nome || '')}"></div>
      <div class="field"><label>E-mail</label><input name="email" type="email" required autocomplete="username"></div>
      <div class="field"><label>Senha</label><input name="senha" type="password" required minlength="6" autocomplete="current-password"></div>
      <button class="coral" style="width:100%">${icon('arrow-right')} Entrar</button><div class="status-line err" id="lerr" style="margin-top:10px"></div>
      <button type="button" class="ghost sm" id="loff" style="margin-top:4px">Usar só neste PC por enquanto</button></form>`;
    let modo = 'entrar';
    $('#lt').onclick = e => { const b = e.target.closest('button'); if (!b) return; modo = b.dataset.m; $$('#lt button').forEach(x => x.classList.toggle('on', x === b)); $('#lnome').hidden = modo !== 'criar'; $('#flogin .coral').innerHTML = `${icon('arrow-right')} ${modo === 'criar' ? 'Criar conta' : 'Entrar'}`; };
    $('#flogin').onsubmit = async e => {
      e.preventDefault(); const f = new FormData(e.target); $('#lerr').textContent = '';
      try { await login(f.get('email').trim(), f.get('senha'), modo === 'criar', (f.get('nome') || '').trim() || f.get('email').split('@')[0]); el.hidden = true; res(); }
      catch (err) { $('#lerr').textContent = err.message; }
    };
    $('#loff').onclick = async () => { await saveSettings({ sbUrl: '', sbKey: '' }); location.reload(); };
  });
}

// Primeira vez: pede o nome.
function pedirNome() {
  return new Promise(res => {
    const el = $('#login'); el.hidden = false;
    el.innerHTML = `<form class="card login-box draw-in" id="fnome"><div class="brand-logo" style="width:34px;height:34px"></div><h1>Bem-vindo ao Radar</h1><p class="muted small" style="margin:0 0 18px">Como você quer aparecer nas mensagens e no diagnóstico?</p>
      <div class="field"><label>Seu nome</label><input name="nome" required autofocus></div><button class="coral" style="width:100%">${icon('arrow-right')} Começar</button></form>`;
    $('#fnome').onsubmit = async e => { e.preventDefault(); await saveSettings({ nome: new FormData(e.target).get('nome').trim() }); el.hidden = true; res(); };
  });
}

// ---------- início ----------
async function boot() {
  await loadSettings();
  const ab = iniciarAbertura();
  ab.log('carregando ajustes… <span class="ok">ok</span>');
  let modo = 'local';
  try { modo = await initStore(); ab.log(`dados: ${modo === 'cloud' ? 'nuvem (Supabase)' : modo === 'login' ? 'nuvem, falta entrar' : 'só neste PC'} · ${store.leads.size} negócios <span class="ok">ok</span>`); }
  catch (e) { ab.log('erro ao carregar: ' + esc(e.message)); toast(e.message, { err: true }); }
  ab.log(`chaves: pagespeed ${store.settings.psiKey ? '<span class="ok">ok</span>' : '—'} · gemini ${store.settings.geminiKey ? '<span class="ok">ok</span>' : '—'} · places ${store.settings.placesKey ? '<span class="ok">ok</span>' : '—'}`);
  ab.pronto();
  await ab.entrou;
  if (modo === 'login') await telaLogin();
  else if (!store.settings.nome && store.mode === 'local') await pedirNome();
  $('#app').hidden = false;
  montarMenu();
  atualizarLateral();
  ir(process_rota());
  on('data', aoMudarDados);
  on('presence', atualizarLateral);
  on('settings', atualizarLateral);
  on('cofre', () => { const n = $('#n-cofre'), q = cofre.pessoas.filter(p => p.papel === 'pendente').length; n.textContent = q || ''; n.title = q ? 'Pedidos de acesso' : ''; });
  iniciarCofre();
  vigiarAtualizacoes();
  on('sync', s => { if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT') toast('Conexão em tempo real caiu. Tentando de novo…', { err: true }); });
  const lp = hashParts().find(p => p.startsWith('lead=')); if (lp) { const [id, tab] = lp.slice(5).split(':'); abrirLead(id, tab); }
  setTimeout(checarRetornos, 3000);
  setInterval(checarRetornos, 3600000);
}
const hashParts = () => (location.hash || '').replace('#', '').split('&');
const process_rota = () => hashParts().find(p => NAV.some(n => n[0] === p)) || 'painel';

boot();
