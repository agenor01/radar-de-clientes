// Telas do menu principal.
import { $, $$, esc, icon, toast, brl, nota, quando, dataBR, norm, emit, painelLateral, deslizar, sleep, on } from './util.js';
import { store, me, saveLead, getConfig, setConfig, saveSettings, SQL, testarConexao, localParaNuvem, logout, minhaFoto } from './store.js';
import { STATUS, statusNome, statusCor, leadsArr, getLead, novoLead, mudarStatus, atrasado, retornos, siteRuim, avaliarLead, placar, METAS_PADRAO, serie, avatar, oportunidade, presenca, MSG_PADRAO } from './leads.js';
import { buscarOSM, buscarGoogle, PKEYS } from './busca.js';
import { registrarBusca, testarGitHub, religarGitHub } from './github.js';
import { procurarAtualizacao, VERSAO, programaAntigo, popupPrograma } from './atualizar.js';
import { Fatal } from './avaliar.js';
import { abrirLead } from './drawer.js';
import { conjuntos, porLead, painelConjunto, barraSelecao, selecao, ligarSelecao } from './conjuntos.js';
import { trocarFoto } from './equipe.js';
import { carregarGoogleMaps, ESTILO_ESCURO } from './gmaps.js';

const main = () => $('#main');
const head = (t, extra = '', sub = '') => `<div class="page-head"><div><h1>${t}</h1>${sub ? `<p>${sub}</p>` : ''}</div><span class="spacer"></span>${extra}</div>`;
// Situação do site em texto. "forte" é o que vale a pena olhar: sem site, fora do ar ou nota baixa.
export const notaChip = l => {
  const pr = presenca(l), t = (txt, forte) => `<span class="chip ${forte ? 'forte' : ''}">${txt}</span>`;
  if (pr === 'none') return t('Sem site', true);
  if (pr === 'social') return t('Só rede social', true);
  if (!l.avaliacao) return t('Não avaliado');
  if (l.avaliacao.down) return t('Site fora do ar', true);
  return t(`Nota ${nota(l.avaliacao.nota)}`, l.avaliacao.nota < 6);
};

// ============ PAINEL ============
export function painel() {
  const ls = leadsArr(), p = placar(), metas = getConfig('metas', METAS_PADRAO);
  const ret = retornos();
  const ruins = ls.filter(l => siteRuim(l) || presenca(l) !== 'site').filter(l => !['fechado', 'perdido'].includes(l.status)).length;
  const ev = ls.flatMap(l => (l.historico || []).map(e => ({ ...e, l }))).sort((a, b) => b.em - a.em).slice(0, 8);
  main().innerHTML = `<div class="view">
  ${head('Painel', `<button class="pri" data-go="buscar">${icon('search')} Buscar negócios</button>`, ls.length ? (ret.length ? `${ret.length} ${ret.length > 1 ? 'negócios esperam' : 'negócio espera'} seu retorno hoje.` : 'Nenhum retorno para hoje.') : 'Seu funil está vazio. Busque um tipo de negócio e um bairro para ver quem ainda não tem site.')}
  <div class="card grid stats">
    ${stat('No funil', ls.filter(l => !['fechado', 'perdido'].includes(l.status)).length, '')}
    ${stat('Oportunidades', ruins, 'sem site ou site ruim')}
    ${stat('Mensagens no mês', p.time.mensagens, `meta ${metas.mensagens}`)}
    ${stat('Fechados no mês', p.time.fechados, brl(p.time.faturamento))}
  </div>
  <div class="grid cols2" style="margin-top:14px">
    <div class="card chart"><div class="card-h"><h2>Atividade nos últimos 30 dias</h2><div class="legend"><span><i></i>Sites avaliados</span><span><i class="d"></i>Mensagens</span></div></div>${grafico()}</div>
    <div class="card"><div class="card-h"><h2>Retornos para hoje</h2><span class="muted">${ret.length || ''}</span></div>
      <div class="list">${ret.length ? ret.slice(0, 6).map(l => `<div class="li" data-lead="${esc(l.id)}" data-hover-icon>${icon('bell')}<div style="min-width:0;flex:1"><div class="t1">${esc(l.nome)}</div><div class="t2">${l.status === 'respondeu' ? 'Combinou retorno' : 'Sem resposta'} · mensagem ${quando(l.statusEm)}</div></div>${avatar(l.responsavel || '?')}</div>`).join('') : `<div class="empty">${icon('circle-check')}<br>Nenhum retorno pendente.</div>`}</div>
    </div>
  </div>
  <div class="grid cols2" style="margin-top:14px">
    <div class="card"><div class="card-h"><h2>Metas do mês</h2><button class="ghost sm" data-go="metas">Ver placar ${icon('arrow-right')}</button></div>${barrasMetas(p.time, metas)}</div>
    <div class="card"><div class="card-h"><h2>Atividade da equipe</h2></div><div class="list">${ev.length ? ev.map(e => `<div class="li" data-lead="${esc(e.l.id)}">${avatar(e.quem)}<div style="min-width:0;flex:1"><div class="t1" style="font-weight:400"><b style="font-weight:500">${esc(e.quem.split(' ')[0])}</b> · ${esc(e.txt || e.tipo)}</div><div class="t2">${esc(e.l.nome)} · ${quando(e.em)}</div></div></div>`).join('') : '<div class="empty">Busque negócios para começar.</div>'}</div></div>
  </div></div>`;
}
const stat = (lb, vl, sm) => `<div class="stat"><div class="lb">${lb}</div><div class="vl">${vl}</div>${sm ? `<div class="sm">${esc(sm)}</div>` : ''}</div>`;

export function barrasMetas(t, m) {
  const bar = (lb, v, alvo, fmt = x => x) => { const pc = Math.min(100, alvo ? v / alvo * 100 : 0); return `<div class="field"><div class="row small"><span>${lb}</span><span class="spacer"></span><span class="muted">${fmt(v)} de ${fmt(alvo)}</span></div><div class="prog" style="margin-top:6px"><i style="width:${pc}%"></i></div></div>`; };
  return bar('Sites avaliados', t.avaliados, m.avaliados) + bar('Mensagens enviadas', t.mensagens, m.mensagens) + bar('Negócios fechados', t.fechados, m.fechados) + bar('Faturamento', t.faturamento, m.faturamento, brl);
}

function grafico() {
  const { ini, a, m } = serie(30), W = 640, H = 230, L = 30, B = 24, T = 10, R = 26;
  const max = Math.max(4, ...a, ...m), step = (W - L - R) / (a.length - 1);
  const x = i => L + i * step, y = v => T + (H - T - B) * (1 - v / max);
  const path = arr => arr.map((v, i) => [x(i), y(v)]).reduce((d, [px, py], i, pts) => {
    if (!i) return `M${px},${py}`;
    const [qx, qy] = pts[i - 1], cx = (qx + px) / 2;
    return d + ` C${cx},${qy} ${cx},${py} ${px},${py}`;
  }, '');
  const ticks = [0, .25, .5, .75, 1].map(f => Math.round(max * f));
  const pa = path(a);
  const lbls = [0, 7, 14, 21, 29].map(i => `<text class="ax" x="${x(i)}" y="${H - 6}" text-anchor="middle">${dataBR(ini + i * 86400000)}</text>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
    ${ticks.map(t => `<line x1="${L}" x2="${W - R}" y1="${y(t)}" y2="${y(t)}" stroke="#1f2538"/><text class="ax" x="${L - 8}" y="${y(t) + 4}" text-anchor="end">${t}</text>`).join('')}
    <path d="${path(m)}" fill="none" stroke="#939bae" stroke-width="2" stroke-dasharray="5 5" class="ln"/>
    <path d="${pa}" fill="none" stroke="#f4f5f8" stroke-width="2.2" class="ln" pathLength="1" style="stroke-dasharray:1;animation:ic-draw 1.4s ease both"/>
    ${lbls}</svg>`;
}

// ============ BUSCAR ============
let resultados = [], buscando = false;
const marcados = new Set(); // empresas marcadas na busca
// Junta as marcadas. Quem ainda não está no funil entra nele primeiro.
function barraBusca() {
  barraSelecao($('#b-sel'), marcados, {
    limpar: () => { marcados.clear(); tabela(); },
    juntar: () => painelConjunto([...marcados], {
      antes: async () => { for (const r of resultados) if (marcados.has(r.id) && !getLead(r.id)) await saveLead(novoLead(r)); },
      depois: () => { marcados.clear(); tabela(); }, aviso: 'Quem ainda não está no funil entra nele também.'
    })
  });
}
export function buscar() {
  const s = store.settings;
  main().innerHTML = `<div class="view">
  ${head('Buscar negócios', `<button class="btn sm" id="add-manual">${icon('plus')} Adicionar manualmente</button>`)}
  <form class="card" id="fbusca"><div class="row" style="align-items:flex-end">
    <div style="flex:1.2"><label>Tipo de negócio</label><input id="b-term" list="b-presets" placeholder="barbearia, pizzaria, açaí…" required value="${esc(s.ultBusca || '')}"><datalist id="b-presets">${PKEYS.map(k => `<option value="${esc(k)}">`).join('')}</datalist></div>
    <div style="flex:1"><label>Bairro e cidade</label><input id="b-place" placeholder="Jatiúca, Maceió" required value="${esc(s.ultLugar || 'Maceió')}"></div>
    <div style="width:210px"><label>Fonte</label><select id="b-src"><option value="osm">Mapa aberto (grátis)</option><option value="google" ${s.ultFonte === 'google' ? 'selected' : ''}>Google Places</option></select></div>
    <button class="pri" style="height:38px">${icon('search')} Buscar</button></div>
    <div class="status-line" id="b-status" style="margin-top:10px"></div></form>
  <div class="card" style="margin-top:14px"><div class="card-h"><h2>Resultados <span class="dim" id="b-n"></span></h2>
    <div class="row"><div class="tabs" id="b-filt"><button class="on" data-f="all">Todos</button><button data-f="none">Sem site</button><button data-f="social">Só rede social</button><button data-f="site">Tem site</button></div>
    <button class="btn sm" id="b-addall">${icon('plus')} Adicionar sem site</button><button class="pri sm" id="b-check">${icon('gauge')} Avaliar sites</button></div></div>
    <div id="b-tbl"></div></div><div id="b-sel"></div></div>`;
  $('#fbusca').onsubmit = async e => {
    e.preventDefault(); if (buscando) return;
    const term = $('#b-term').value.trim(), place = $('#b-place').value.trim(), src = $('#b-src').value;
    saveSettings({ ultBusca: term, ultLugar: place, ultFonte: src });
    const st = t => { const el = $('#b-status'); if (el) { el.classList.remove('err'); el.innerHTML = `${icon('loader', 'spin-forever')} ${esc(t)}`; } };
    buscando = true;
    try {
      marcados.clear();
      resultados = await (src === 'google' ? buscarGoogle : buscarOSM)(term, place, st);
      resultados.forEach(r => { presenca(r); r.op = oportunidade(r); });
      resultados.sort((a, b) => b.op - a.op);
      registrarBusca(term, place, src, resultados);
      $('#b-status').textContent = `${resultados.length} negócios encontrados. ${resultados.filter(r => presenca(r) === 'none').length} sem site.`;
      tabela();
    } catch (err) { const el = $('#b-status'); el.classList.add('err'); el.textContent = err.message; }
    buscando = false;
  };
  $('#b-filt').onclick = e => { const b = e.target.closest('button'); if (!b) return; $$('#b-filt button').forEach(x => x.classList.toggle('on', x === b)); deslizar($('#b-filt'), 'busca'); tabela(); };
  deslizar($('#b-filt'), 'busca');
  $('#b-addall').onclick = async () => {
    const novos = resultados.filter(r => presenca(r) !== 'site' && !getLead(r.id) && !r.fechado);
    for (const r of novos) await saveLead(novoLead(r));
    toast(`${novos.length} negócios adicionados ao funil.`); tabela();
  };
  $('#b-check').onclick = () => avaliarVarios(resultados.filter(r => presenca(r) === 'site').map(r => r.id));
  $('#add-manual').onclick = manual;
  tabela();
}
function tabela() {
  const el = $('#b-tbl'); if (!el) return;
  barraBusca();
  const f = ($('#b-filt .on') || {}).dataset?.f || 'all';
  const list = resultados.filter(r => f === 'all' || presenca(r) === f);
  $('#b-n').textContent = resultados.length ? `· ${list.length}` : '';
  if (!list.length) { el.innerHTML = `<div class="empty">${resultados.length ? 'Nada neste filtro.' : 'Faça uma busca acima. Dica: o Google traz telefone e avaliações; o mapa aberto é grátis mas tem menos dados.'}</div>`; return; }
  el.innerHTML = `<table class="t"><thead><tr><th class="sel"><input type="checkbox" id="b-todos" aria-label="Selecionar todos desta lista"></th><th>Negócio</th><th>Presença</th><th>Contato</th><th style="width:70px">Chance</th><th style="width:150px"></th></tr></thead><tbody>${list.map(r => {
    const l = getLead(r.id) || r, noFunil = !!getLead(r.id);
    return `<tr data-id="${esc(r.id)}"><td class="sel"><input type="checkbox" data-sel aria-label="Selecionar ${esc(r.nome)}" ${marcados.has(r.id) ? 'checked' : ''}></td><td><div class="nm">${esc(r.nome)}</div><div class="dim small">${esc(r.categoria)}${r.endereco ? ' · ' + esc(r.endereco) : ''}${r.reviews ? ` · ★ ${nota(r.rating)} (${r.reviews})` : ''}</div></td>
    <td>${notaChip(l)}${r.site ? `<div class="dim small" style="margin-top:4px">${esc(r.site.replace(/^https?:\/\//, '').slice(0, 34))}</div>` : ''}</td>
    <td class="small">${esc(r.telefone || 'sem telefone')}</td>
    <td><div class="prog"><i style="width:${r.op}%"></i></div><div class="dim small">${r.op}</div></td>
    <td style="text-align:right">${noFunil ? `<button class="btn sm" data-open>${icon('eye')} Abrir</button><div class="dim small" style="margin-top:4px">${esc(statusNome(l.status))} · ${esc((l.responsavel || '').split(' ')[0])}</div>` : `<button class="btn sm" data-add>${icon('plus')} Funil</button>`}</td></tr>`;
  }).join('')}</tbody></table>`;
  const todos = $('#b-todos'), pintar = () => { const n = list.filter(r => marcados.has(r.id)).length; todos.checked = n === list.length; todos.indeterminate = n > 0 && n < list.length; };
  pintar();
  el.onchange = e => {
    if (e.target === todos) { for (const r of list) todos.checked ? marcados.add(r.id) : marcados.delete(r.id); $$('[data-sel]', el).forEach(c => { c.checked = todos.checked; }); }
    else if (e.target.matches('[data-sel]')) { const id = e.target.closest('tr').dataset.id; e.target.checked ? marcados.add(id) : marcados.delete(id); }
    pintar(); barraBusca();
  };
  el.onclick = async e => {
    const tr = e.target.closest('tr[data-id]'); if (!tr) return;
    const r = resultados.find(x => x.id === tr.dataset.id);
    if (e.target.closest('[data-add]')) { await saveLead(novoLead(r)); toast(`${r.nome} entrou no funil.`); tabela(); }
    else if (e.target.closest('[data-open]')) abrirLead(r.id);
  };
}
let avaliando = null;
export async function avaliarVarios(ids) {
  if (avaliando) { avaliando.abort(); return; }
  if (!store.settings.psiKey) { toast('Coloque a chave do PageSpeed em Ajustes.', { err: true }); return; }
  const ctl = new AbortController(); avaliando = ctl;
  const fila = [...ids]; let feitos = 0, ruins = 0, falhas = 0, fatal = '';
  const btn = $('#b-check'); if (btn) btn.innerHTML = `${icon('x')} Parar`;
  const st = t => { const el = $('#b-status'); if (el) el.innerHTML = t; };
  st(`${icon('loader', 'spin-forever')} Avaliando ${fila.length} sites. Cada um leva de 10 a 40 segundos…`);
  async function worker() {
    while (fila.length && !ctl.signal.aborted && !fatal) {
      const id = fila.shift(); let l = getLead(id);
      if (!l) { const r = resultados.find(x => x.id === id); if (!r) continue; l = novoLead(r); }
      try { await avaliarLead(l, ctl.signal); if (siteRuim(l)) ruins++; }
      catch (e) { if (ctl.signal.aborted) break; if (e instanceof Fatal) { fatal = e.message; break; } falhas++; }
      feitos++;
      if (!fatal && !ctl.signal.aborted) st(`${icon('loader', 'spin-forever')} Avaliando sites: ${feitos} de ${ids.length}…`);
      tabela();
    }
  }
  await Promise.all([worker(), worker(), worker()]);
  avaliando = null;
  const b2 = $('#b-check'); if (b2) b2.innerHTML = `${icon('gauge')} Avaliar sites`;
  if (fatal) { st(esc(fatal)); $('#b-status') && $('#b-status').classList.add('err'); }
  else st(`${ctl.signal.aborted ? 'Avaliação parada. ' : ''}${feitos - falhas} avaliados, ${ruins} ruins ou fora do ar.${falhas ? ` ${falhas} não deu para avaliar agora.` : ''} Todos entraram no funil.`);
}
function manual() {
  const d = painelLateral(`<h3>Adicionar negócio</h3><p class="muted small" style="margin:0 0 14px">Para quem você achou no Instagram, na rua ou por indicação.</p>
  <form method="dialog" id="fm"><div class="field"><label>Nome</label><input name="nome" required></div>
  <div class="row"><div class="field" style="flex:1"><label>Tipo</label><input name="categoria" placeholder="barbearia"></div><div class="field" style="flex:1"><label>WhatsApp ou telefone</label><input name="telefone" placeholder="(82) 9…"></div></div>
  <div class="row"><div class="field" style="flex:1"><label>Site (se tiver)</label><input name="site"></div><div class="field" style="flex:1"><label>Instagram</label><input name="social" placeholder="@perfil"></div></div>
  <div class="field"><label>Endereço / bairro</label><input name="endereco"></div>
  <div class="row"><span class="spacer"></span><button type="button" class="ghost" data-fechar>Cancelar</button><button class="pri">Adicionar</button></div></form>`);
  d.querySelector('form').onsubmit = async e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    if (f.social && !/^https?:/.test(f.social)) f.social = 'https://instagram.com/' + f.social.replace(/^@/, '');
    const l = novoLead({ id: 'm-' + Date.now().toString(36), fonte: 'manual', ...f, rating: null, reviews: null, lat: null, lng: null, maps: 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(f.nome + ' ' + (f.endereco || 'Maceió')) });
    await saveLead(l); d.close(); abrirLead(l.id);
  };
}

// ============ FUNIL ============
let filtroFunil = 'todos', filtroConjunto = '';
export function verConjunto(id) { filtroConjunto = id; filtroFunil = 'todos'; }
export function setFiltroFunil(f) { filtroFunil = f; filtroConjunto = ''; }
export function funil() {
  const meus = filtroFunil === 'meus', so = ['retorno', 'ruim', 'semsite'].includes(filtroFunil) ? filtroFunil : null;
  let ls = leadsArr();
  if (meus) ls = ls.filter(l => l.responsavel === me());
  if (so === 'retorno') ls = ls.filter(atrasado);
  if (so === 'ruim') ls = ls.filter(siteRuim);
  if (so === 'semsite') ls = ls.filter(l => presenca(l) !== 'site');
  const cjs = conjuntos(), cj = cjs.find(c => c.id === filtroConjunto);
  if (cj) ls = ls.filter(l => cj.ids.includes(l.id)); else filtroConjunto = '';
  const nomes = porLead(cjs), marcando = selecao.ligada;
  const cols = STATUS.filter(s => s.id !== 'perdido');
  const perdidos = ls.filter(l => l.status === 'perdido').length;
  main().innerHTML = `<div class="view">
  ${head('Funil', `${cjs.length ? `<select id="f-cj" aria-label="Conjunto"><option value="">Todos os conjuntos</option>${cjs.map(c => `<option value="${esc(c.id)}" ${c.id === filtroConjunto ? 'selected' : ''}>${esc(c.nome)}</option>`).join('')}</select>` : ''}<div class="tabs" id="f-filt">${[['todos', 'Todos'], ['meus', 'Só meus'], ['retorno', 'Retornos'], ['ruim', 'Site ruim'], ['semsite', 'Sem site']].map(([k, n]) => `<button data-f="${k}" class="${filtroFunil === k ? 'on' : ''}">${n}</button>`).join('')}</div><button class="btn sm" id="f-sel" aria-pressed="${marcando}">${marcando ? 'Cancelar seleção' : `${icon('check')} Selecionar`}</button>`)}
  <div style="overflow:auto;padding-bottom:10px"><div class="board ${marcando ? 'marcando' : ''}">${cols.map(c => {
    const items = ls.filter(l => (l.status || 'achado') === c.id).sort((a, b) => (atrasado(b) - atrasado(a)) || (b.atualizadoEm || 0) - (a.atualizadoEm || 0));
    return `<div class="col" data-st="${c.id}"><div class="col-h">${c.nome}<span class="n">${items.length}</span>${c.id === 'fechado' ? `<span class="spacer"></span><span class="dim small">${brl(items.reduce((s, l) => s + (Number(l.valor) || 0), 0))}</span>` : ''}</div>
    ${items.map(l => kcard(l, nomes.get(l.id))).join('') || '<div class="empty" style="padding:16px 4px">Arraste para cá</div>'}</div>`;
  }).join('')}</div></div>
  ${perdidos ? `<p class="dim small">${perdidos} marcado(s) como perdido ficam fora do quadro. Abra pela busca (/) se precisar.</p>` : ''}<div id="f-barra"></div></div>`;
  $('#f-filt').onclick = e => { const b = e.target.closest('button'); if (b) { filtroFunil = b.dataset.f; funil(); } };
  deslizar($('#f-filt'), 'funil');
  if ($('#f-cj')) $('#f-cj').onchange = e => { filtroConjunto = e.target.value; funil(); };
  $('#f-sel').onclick = () => { selecao.ligada = !selecao.ligada; selecao.ids.clear(); funil(); };
  if (marcando) { ligarSelecao($('.board'), $('#f-barra'), funil); return; }
  let drag = null;
  for (const k of $$('.kcard')) {
    k.ondragstart = e => { drag = k.dataset.lead; k.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; };
    k.ondragend = () => k.classList.remove('dragging');
    k.onclick = e => { if (!e.ctrlKey && !e.metaKey) return abrirLead(k.dataset.lead); e.stopPropagation(); selecao.ligada = true; selecao.ids.add(k.dataset.lead); funil(); };
  }
  for (const c of $$('.col')) {
    c.ondragover = e => { e.preventDefault(); c.classList.add('over'); };
    c.ondragleave = () => c.classList.remove('over');
    c.ondrop = async e => {
      e.preventDefault(); c.classList.remove('over');
      const l = getLead(drag); if (!l || l.status === c.dataset.st) return;
      const antes = JSON.parse(JSON.stringify(l));
      mudarStatus(l, c.dataset.st);
      if (c.dataset.st === 'fechado' && !l.valor) { const v = await pedirValor(l); if (v == null) { store.leads.set(l.id, antes); funil(); return; } l.valor = v; l.historico[l.historico.length - 1].txt = 'Fechou negócio de ' + brl(v); }
      await saveLead(l);
      toast(`${l.nome} → ${statusNome(l.status)}${l.status === 'mensagem' ? '. Lembrete de retorno em ' + getConfig('diasRetorno', 3) + ' dias.' : ''}`, { undo: () => saveLead(antes) });
    };
  }
}
const kcard = (l, nomes = []) => `<div class="kcard ${atrasado(l) ? 'late' : ''}" draggable="true" data-lead="${esc(l.id)}">
  <div class="nm">${esc(l.nome)}</div><div class="sub">${esc([l.categoria, l.endereco].filter(Boolean).join(' · '))}</div>
  <div class="meta">${notaChip(l)}${atrasado(l) ? `<span class="chip forte">Retornar hoje</span>` : l.retornoEm && l.status === 'mensagem' ? `<span class="chip">${icon('clock')} ${dataBR(l.retornoEm)}</span>` : ''}${l.status === 'fechado' && l.valor ? `<span class="chip forte">${brl(l.valor)}</span>` : ''}${nomes.map(n => `<span class="chip cj">${icon('layers')}<span>${esc(n)}</span></span>`).join('')}</div>${avatar(l.responsavel || '?')}</div>`;
export function pedirValor(l) {
  return new Promise(res => {
    let ok = false;
    const d = painelLateral(`<h3>Fechou com ${esc(l.nome)}</h3><p class="muted small" style="margin:0 0 14px">Qual o valor do negócio? Entra no placar do mês.</p><form id="fv"><div class="field"><label>Valor (R$)</label><input name="v" type="number" min="0" step="10" value="${esc(l.valor || 700)}" required></div><div class="row"><span class="spacer"></span><button type="button" class="ghost" data-fechar>Cancelar</button><button class="pri">Salvar</button></div></form>`, { onClose: () => { if (!ok) res(null); } });
    d.querySelector('form').onsubmit = e => { e.preventDefault(); ok = true; res(Number(new FormData(e.target).get('v')) || 0); d.close(); };
  });
}

// ============ MAPA ============
let mapa = null;
export async function mapaView() {
  const com = leadsArr().filter(l => l.lat && l.lng);
  const key = store.settings.mapsKey || store.settings.placesKey;
  main().innerHTML = `<div class="view">${head('Mapa', `<div class="map-legend">${STATUS.map(s => `<span><i style="background:${s.cor}"></i>${s.nome}</span>`).join('')}</div>`)}
  <div id="map"></div><p class="dim small" id="map-nota" style="margin:8px 0 0">${com.length} de ${leadsArr().length} negócios têm localização. O tamanho do ponto mostra a chance de fechar.</p></div>`;
  $('#map').addEventListener('click', e => { const b = e.target.closest('[data-open]'); if (b) abrirLead(b.dataset.open); });
  if (mapa && mapa.remove) mapa.remove();
  mapa = null;
  const popup = l => `<div style="color:#f4f5f8;min-width:170px"><b>${esc(l.nome)}</b><br><span style="color:#c5cad6">${esc(statusNome(l.status))}</span><div style="margin:6px 0">${notaChip(l)}</div><button class="btn sm" data-open="${esc(l.id)}">Abrir</button></div>`;
  if (key) {
    try {
      const gm = await carregarGoogleMaps(key);
      if (!$('#map')) return;
      const m = new gm.Map($('#map'), { center: { lat: -9.6498, lng: -35.7089 }, zoom: 12, styles: ESTILO_ESCURO, backgroundColor: '#0a0d18', disableDefaultUI: true, zoomControl: true, fullscreenControl: true, clickableIcons: false, gestureHandling: 'greedy' });
      const info = new gm.InfoWindow(), bounds = new gm.LatLngBounds();
      for (const l of com) {
        const op = oportunidade(l), cor = statusCor(l.status);
        const mk = new gm.Marker({ map: m, position: { lat: l.lat, lng: l.lng }, icon: { path: gm.SymbolPath.CIRCLE, scale: 5 + op / 12, fillColor: cor, fillOpacity: .4, strokeColor: cor, strokeWeight: 2 } });
        mk.addListener('click', () => { info.setContent(popup(l)); info.open({ map: m, anchor: mk }); });
        bounds.extend(mk.getPosition());
      }
      if (com.length > 1) m.fitBounds(bounds, 40); else if (com.length) m.setCenter(bounds.getCenter());
      mapa = { remove() {} };
      $('#map-nota').textContent += ' Mapa: Google Maps.';
      document.addEventListener('radar-maps-erro', () => { const n0 = $('#map-nota'); if (!n0) return; osm(com, popup, motivoMaps(window.__radarMapsAuthErro)); const n = $('#map-nota'); if (n) n.style.color = 'var(--tx)'; }, { once: true });
      if (window.__radarMapsAuthErro) document.dispatchEvent(new CustomEvent('radar-maps-erro'));
      return;
    } catch (e) { toast(e.message + ' Mostrando o mapa aberto.', { err: true }); }
  }
  osm(com, popup);
}

function motivoMaps(e) {
  const M = {
    BillingNotEnabledMapError: 'O Google Maps ainda não está com o faturamento ativo no projeto desta chave. Confira em Google Cloud › Faturamento se o projeto está vinculado e se o pré-pagamento foi concluído.',
    ApiNotActivatedMapError: 'A "Maps JavaScript API" não está ativada no projeto desta chave.',
    RefererNotAllowedMapError: 'A chave tem restrição por site (referenciador). Troque para "Nenhuma" em Restrições do aplicativo.',
    ApiTargetBlockedMapError: 'A chave não libera a "Maps JavaScript API". Adicione ela em Restrições de API.',
    InvalidKeyMapError: 'A chave do mapa está errada. Copie de novo do Google Cloud.',
    ExpiredKeyMapError: 'A chave do mapa expirou ou foi apagada.'
  };
  return (M[e] || 'O Google recusou a chave do mapa.') + (e && e !== 'AuthFailure' ? ` (${e})` : '');
}

function osm(com, popup, aviso) {
  const el = $('#map'); if (!el) return;
  const novo = document.createElement('div'); novo.id = 'map'; el.replaceWith(novo);
  novo.addEventListener('click', e => { const b = e.target.closest('[data-open]'); if (b) abrirLead(b.dataset.open); });
  const lm = L.map('map', { zoomControl: true, attributionControl: true }).setView([-9.6498, -35.7089], 12);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(lm);
  $('#map').classList.add('osm');
  const pts = [];
  for (const l of com) {
    const op = oportunidade(l), r = 5 + op / 12;
    L.circleMarker([l.lat, l.lng], { radius: r, color: statusCor(l.status), weight: 2, fillColor: statusCor(l.status), fillOpacity: .35 }).addTo(lm).bindPopup(popup(l));
    pts.push([l.lat, l.lng]);
  }
  if (pts.length) lm.fitBounds(pts, { padding: [40, 40], maxZoom: 15 });
  mapa = lm;
  $('#map-nota').textContent = (aviso || '') + ' Mapa aberto (OpenStreetMap). Coloque a chave do Google em Ajustes para usar o Google Maps.';
}

// ============ METAS ============
export function metasView() {
  const p = placar(), m = getConfig('metas', METAS_PADRAO);
  const mes = new Date().toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  main().innerHTML = `<div class="view">${head('Metas e placar', `<span class="muted">${mes}</span>`)}
  <div class="grid cols2"><div class="card"><div class="card-h"><h2>Metas da dupla</h2></div>${barrasMetas(p.time, m)}</div>
  <form class="card" id="fmetas"><div class="card-h"><h2>Editar metas do mês</h2></div>
    <div class="row"><div class="field" style="flex:1"><label>Sites avaliados</label><input type="number" name="avaliados" value="${m.avaliados}"></div><div class="field" style="flex:1"><label>Mensagens</label><input type="number" name="mensagens" value="${m.mensagens}"></div></div>
    <div class="row"><div class="field" style="flex:1"><label>Fechados</label><input type="number" name="fechados" value="${m.fechados}"></div><div class="field" style="flex:1"><label>Faturamento (R$)</label><input type="number" name="faturamento" value="${m.faturamento}"></div></div>
    <div class="row"><span class="spacer"></span><button class="pri">${icon('check')} Salvar metas</button></div></form></div>
  <div class="card" style="margin-top:14px"><div class="card-h"><h2>Placar do mês</h2></div>
  ${p.pessoas.length ? `<table class="t"><thead><tr><th>#</th><th>Pessoa</th><th>Avaliados</th><th>Mensagens</th><th>Fechados</th><th>Faturamento</th></tr></thead><tbody>${p.pessoas.map((x, i) => `<tr><td>${i + 1}</td><td><span class="row">${avatar(x.nome)} ${esc(x.nome)}</span></td><td>${x.avaliados}</td><td>${x.mensagens}</td><td>${x.fechados}</td><td>${brl(x.faturamento)}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">Ninguém pontuou este mês ainda. Avaliar um site já conta!</div>'}</div></div>`;
  $('#fmetas').onsubmit = async e => { e.preventDefault(); const f = Object.fromEntries([...new FormData(e.target)].map(([k, v]) => [k, Number(v) || 0])); await setConfig('metas', f); toast('Metas salvas para a dupla.'); metasView(); };
}

// ============ AJUSTES ============
// Troca só a foto, para não apagar o que estiver sendo digitado nos outros campos.
on('foto', () => { const a = $('#f-perfil .avatar'); if (a) { a.outerHTML = avatar(me(), 'gg'); $('#foto').innerHTML = `${icon('camera')} ${minhaFoto() ? 'Trocar foto' : 'Colocar foto'}`; } });
export function ajustes() {
  const s = store.settings, nuvem = store.mode === 'cloud';
  const k = (id, lb, ph, help) => `<div class="field"><label>${lb}</label><input id="${id}" type="password" placeholder="${ph}" value="${esc(s[id] || '')}" autocomplete="off"><div class="dim small" style="margin-top:4px">${help}</div></div>`;
  main().innerHTML = `<div class="view">${head('Ajustes')}
  <div class="grid settings">
  <form class="card" id="f-perfil"><div class="card-h"><h2>Você</h2></div>
    <div class="row" style="margin-bottom:16px;gap:14px">${avatar(me(), 'gg')}<button type="button" class="btn sm" id="foto">${icon('camera')} ${minhaFoto() ? 'Trocar foto' : 'Colocar foto'}</button></div>
    <div class="field"><label>Seu nome (aparece nas mensagens e no PDF)</label><input id="nome" value="${esc(s.nome || '')}" ${nuvem ? 'disabled' : ''}>${nuvem ? '<div class="dim small" style="margin-top:4px">Com a nuvem ligada, o nome vem da sua conta.</div>' : ''}</div>
    <div class="row"><div class="field" style="flex:1"><label>Seu WhatsApp</label><input id="whats" value="${esc(s.whats || '')}" placeholder="(82) 9…"></div><div class="field" style="flex:1"><label>Seu Instagram</label><input id="insta" value="${esc(s.insta || '')}" placeholder="@seuperfil"></div></div>
    <div class="card-h" style="margin-top:8px"><h2>Chaves de API (ficam só neste PC)</h2></div>
    ${k('psiKey', 'PageSpeed Insights', 'AIza…', 'Grátis, sem cartão. console.cloud.google.com → ative "PageSpeed Insights API" → Credenciais.')}
    ${k('geminiKey', 'Gemini (análise com IA)', 'AIza…', 'Grátis, sem cartão: aistudio.google.com → Get API key.')}
    ${k('placesKey', 'Google Places API (New) (opcional)', 'AIza…', 'Pede cartão. Limite as chamadas por dia em Cotas.')}
    ${k('mapsKey', 'Google Maps (tela Mapa) (opcional)', 'Se vazio, usa a chave da Places', 'Ative a "Maps JavaScript API" no mesmo projeto. Sem chave, o app usa o mapa aberto.')}
    <div class="row"><span class="spacer"></span><button class="pri">${icon('check')} Salvar</button></div></form>
  <div class="grid">
  <div class="card"><div class="card-h"><h2>Nuvem (dados com seu amigo)</h2>${nuvem ? `<span class="chip forte">${icon('cloud')} conectado</span>` : '<span class="chip">só neste PC</span>'}</div>
    ${nuvem ? `<p class="muted small" style="margin-top:0">Conectado como <b>${esc(store.user.email)}</b>. Tudo que vocês fizerem aparece na hora nos dois computadores.</p>
      <div class="row wrap"><button class="btn sm" id="convite">${icon('copy')} Copiar código de convite</button><button class="btn sm" id="subir">${icon('upload')} Enviar dados deste PC</button><button class="ghost sm" id="sair">${icon('log-out')} Sair da conta</button></div>`
    : `<ol class="steps small"><li>Crie uma conta grátis em <b>supabase.com</b> e um projeto (região São Paulo).</li><li>Em <b>SQL Editor</b>, cole o código abaixo e clique em Run.</li><li>Em <b>Authentication → Sign In / Providers → Email</b>, desligue "Confirm email".</li><li>Em <b>Project Settings → API</b>, copie o "Project URL" e a chave "anon public" e cole aqui.</li><li>Depois que você e seu amigo criarem as contas, desligue "Allow new users to sign up" para ninguém mais entrar.</li></ol>
      <div class="row" style="margin-bottom:8px"><button class="btn sm" id="copiar-sql">${icon('copy')} Copiar SQL</button><button class="ghost sm" id="ver-sql">${icon('eye')} Ver</button></div><pre class="sql" id="sql" hidden>${esc(SQL)}</pre>
      <div class="field"><label>Project URL</label><input id="sbUrl" value="${esc(s.sbUrl || '')}" placeholder="https://xxxx.supabase.co"></div>
      <div class="field"><label>Chave anon public</label><input id="sbKey" type="password" value="${esc(s.sbKey || '')}" placeholder="eyJ…"></div>
      <div class="row wrap"><button class="pri" id="conectar">${icon('cloud')} Conectar</button><button class="ghost sm" id="colar-convite">${icon('download')} Tenho um código de convite</button></div>
      <div class="status-line" id="sb-st" style="margin-top:8px"></div>`}
  </div>
  <form class="card" id="f-msg"><div class="card-h"><h2>Mensagem padrão do WhatsApp</h2></div>
    <div class="field"><textarea id="tpl" rows="6">${esc(getConfig('msgPadrao', MSG_PADRAO))}</textarea><div class="dim small" style="margin-top:4px">Variáveis: {empresa} {meu_nome} {problema} {nota} {link_previa}. Vale para a dupla.</div></div>
    <div class="row"><div class="field" style="width:220px;margin:0"><label>Lembrar de retornar após</label><select id="dias">${[2, 3, 4, 5, 7].map(d => `<option value="${d}" ${Number(getConfig('diasRetorno', 3)) === d ? 'selected' : ''}>${d} dias</option>`).join('')}</select></div><span class="spacer"></span><button class="pri" style="align-self:flex-end">${icon('check')} Salvar</button></div></form>
  <div class="card"><div class="card-h"><h2>Atualizações</h2><span class="chip">versão ${VERSAO}</span></div>
    <p class="muted small" style="margin-top:0">O app procura sozinho ao abrir e a cada 30 minutos. Use o botão para conferir agora.</p>
    ${programaAntigo() ? `<p class="small">Tem um programa novo para instalar. ${window.radar.cofre ? 'Ele troca o nome e o ícone do app para Orluva no Windows.' : 'Ele troca o nome e o ícone para Orluva e liga a pasta do Obsidian na aba Cofre.'} <button class="btn sm" id="upd-prog" style="margin-left:6px">Baixar instalador</button></p>` : ''}
    <div class="row"><span class="spacer"></span><button class="btn sm" id="upd">${icon('refresh-cw')} Procurar atualizações</button></div></div>
  <form class="card" id="f-gh"><div class="card-h"><h2>Registro no GitHub</h2>${getConfig('ghRepo') && getConfig('ghToken') ? `<span class="chip forte">${icon('check')} ligado</span>` : '<span class="chip">desligado</span>'}</div>
    <p class="muted small" style="margin-top:0">Cada busca, avaliação, análise, PDF, mensagem e mudança de etapa vira registro em issues de um repositório <b>privado</b>: uma issue por negócio (com comentários) e uma por busca. Vale para a dupla.</p>
    <ol class="steps small"><li>No GitHub, crie um repositório <b>Private</b> (ex.: orluva-registros).</li><li>Em Settings → Developer settings → Fine-grained tokens, gere um token só para esse repositório, com <b>Issues: Read and write</b>.</li><li>Cole abaixo e clique em Salvar e testar.</li></ol>
    <div class="field"><label>Repositório</label><input id="ghRepo" value="${esc(getConfig('ghRepo', ''))}" placeholder="usuario/orluva-registros"></div>
    <div class="field"><label>Token</label><input id="ghToken" type="password" value="${esc(getConfig('ghToken', ''))}" placeholder="github_pat_…" autocomplete="off"></div>
    <div class="row"><div class="status-line" id="gh-st"></div><span class="spacer"></span>${getConfig('ghRepo') ? `<button type="button" class="ghost sm" id="gh-off">${icon('x')} Desligar</button>` : ''}<button class="pri">${icon('check')} Salvar e testar</button></div></form>
  </div></div></div>`;
  $('#foto').onclick = trocarFoto;
  $('#f-perfil').onsubmit = async e => {
    e.preventDefault();
    const v = id => ($('#' + id) || {}).value?.trim() ?? '';
    const patch = { whats: v('whats'), insta: v('insta'), psiKey: v('psiKey'), geminiKey: v('geminiKey'), placesKey: v('placesKey'), mapsKey: v('mapsKey') };
    if (!nuvem) patch.nome = v('nome');
    if (patch.geminiKey !== s.geminiKey) patch.geminiModel = '';
    await saveSettings(patch); toast('Ajustes salvos neste computador.'); emit('settings');
  };
  if ($('#upd-prog')) $('#upd-prog').onclick = () => popupPrograma();
  $('#upd').onclick = async e => { const b = e.currentTarget; b.disabled = true; b.innerHTML = `${icon('loader', 'spin-forever')} Procurando…`; await procurarAtualizacao(); b.disabled = false; b.innerHTML = `${icon('refresh-cw')} Procurar atualizações`; };
  $('#f-gh').onsubmit = async e => {
    e.preventDefault(); const st = $('#gh-st'); st.classList.remove('err'); st.innerHTML = `${icon('loader', 'spin-forever')} Testando…`;
    try { const repo = await testarGitHub($('#ghRepo').value, $('#ghToken').value.trim()); await setConfig('ghRepo', repo); await setConfig('ghToken', $('#ghToken').value.trim()); religarGitHub(); toast('Registro no GitHub ligado. As próximas operações vão aparecer nas issues.'); ajustes(); }
    catch (err) { st.classList.add('err'); st.textContent = err.message; }
  };
  const off = $('#gh-off'); if (off) off.onclick = async () => { await setConfig('ghRepo', ''); await setConfig('ghToken', ''); toast('Registro no GitHub desligado.'); ajustes(); };
  $('#f-msg').onsubmit = async e => { e.preventDefault(); await setConfig('msgPadrao', $('#tpl').value); await setConfig('diasRetorno', Number($('#dias').value)); toast('Mensagem padrão salva para a dupla.'); };
  if (nuvem) {
    $('#convite').onclick = () => { navigator.clipboard.writeText('ORLUVA:' + btoa(JSON.stringify({ u: s.sbUrl, k: s.sbKey }))); toast('Código copiado. Mande para seu amigo colar em Ajustes.'); };
    $('#subir').onclick = async () => { try { const n = await localParaNuvem(); toast(`${n} negócios enviados para a nuvem.`); } catch (err) { toast(err.message, { err: true }); } };
    $('#sair').onclick = async () => { await logout(); location.reload(); };
  } else {
    $('#copiar-sql').onclick = () => { navigator.clipboard.writeText(SQL); toast('SQL copiado.'); };
    $('#ver-sql').onclick = () => $('#sql').hidden = !$('#sql').hidden;
    $('#colar-convite').onclick = () => {
      const d = painelLateral(`<h3>Código de convite</h3><form><div class="field"><input name="c" placeholder="ORLUVA:…" required></div><div class="row"><span class="spacer"></span><button class="pri">Usar</button></div></form>`);
      d.querySelector('form').onsubmit = e => { e.preventDefault(); try { const j = JSON.parse(atob(new FormData(e.target).get('c').trim().replace(/^(ORLUVA|RADAR):/, ''))); $('#sbUrl').value = j.u; $('#sbKey').value = j.k; d.close(); } catch { toast('Código inválido.', { err: true }); } };
    };
    $('#conectar').onclick = async () => {
      const url = $('#sbUrl').value.trim().replace(/\/+$/, ''), key = $('#sbKey').value.trim(), st = $('#sb-st');
      st.classList.remove('err'); st.innerHTML = `${icon('loader', 'spin-forever')} Testando conexão…`;
      try {
        if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url)) throw new Error('O endereço deve ser como https://xxxx.supabase.co');
        const r = await testarConexao(url, key);
        if (r === 'sem-tabelas') throw new Error('Conectou, mas as tabelas não existem. Rode o SQL (passo 2) e tente de novo.');
        await saveSettings({ sbUrl: url, sbKey: key });
        st.textContent = 'Conectado! Reiniciando para entrar…'; await sleep(700); location.reload();
      } catch (err) { st.classList.add('err'); st.textContent = err.message; }
    };
  }
}

// ============ PROCURAR (/) ============
export function paleta() {
  const d = painelLateral(`<div class="palette"><input placeholder="Procurar negócio no funil…" autofocus><div class="res"></div></div>`);
  const inp = d.querySelector('input'), res = d.querySelector('.res');
  const draw = () => {
    const q = norm(inp.value);
    const ls = leadsArr().filter(l => !q || norm(l.nome + ' ' + (l.endereco || '') + ' ' + (l.categoria || '')).includes(q)).slice(0, 30);
    res.innerHTML = ls.map(l => `<div class="li" data-id="${esc(l.id)}">${avatar(l.responsavel || '?')}<div style="flex:1;min-width:0"><div class="t1">${esc(l.nome)}</div><div class="t2">${esc(statusNome(l.status))} · ${esc(l.categoria || '')}</div></div>${notaChip(l)}</div>`).join('') || '<div class="empty">Nada encontrado.</div>';
  };
  inp.oninput = draw; draw();
  res.onclick = e => { const li = e.target.closest('[data-id]'); if (li) { d.close(); abrirLead(li.dataset.id); } };
  inp.onkeydown = e => { if (e.key === 'Enter') { const f = res.querySelector('[data-id]'); if (f) { d.close(); abrirLead(f.dataset.id); } } };
}
