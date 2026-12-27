// Telas do menu principal.
import { $, $$, esc, icon, toast, brl, nota, quando, dataBR, norm, emit, modal, sleep } from './util.js';
import { store, me, saveLead, getConfig, setConfig, saveSettings, SQL, testarConexao, localParaNuvem, logout } from './store.js';
import { STATUS, statusNome, statusCor, leadsArr, getLead, novoLead, mudarStatus, atrasado, retornos, siteRuim, avaliarLead, placar, METAS_PADRAO, serie, avatar, oportunidade, presenca, MSG_PADRAO } from './leads.js';
import { buscarOSM, buscarGoogle, PKEYS } from './busca.js';
import { registrarBusca, testarGitHub, religarGitHub } from './github.js';
import { procurarAtualizacao, VERSAO, programaAntigo, popupPrograma } from './atualizar.js';
import { Fatal } from './avaliar.js';
import { abrirLead } from './drawer.js';
import { carregarGoogleMaps, ESTILO_ESCURO } from './gmaps.js';

const main = () => $('#main');
const head = (ic, t, extra = '') => `<div class="page-head draw-in">${icon(ic)}<span>${t}</span><span class="spacer"></span>${extra}</div>`;
export const notaChip = l => {
  const pr = presenca(l);
  if (pr === 'none') return '<span class="chip coral">Sem site</span>';
  if (pr === 'social') return '<span class="chip orange">Só rede social</span>';
  if (!l.avaliacao) return '<span class="chip">Não avaliado</span>';
  if (l.avaliacao.down) return '<span class="chip red">Fora do ar</span>';
  const n = l.avaliacao.nota, c = n < 4 ? 'red' : n < 6 ? 'orange' : n < 8 ? 'yellow' : 'green';
  return `<span class="chip ${c}">${icon('gauge')} ${nota(n)}</span>`;
};

// ============ PAINEL ============
export function painel() {
  const ls = leadsArr(), p = placar(), metas = getConfig('metas', METAS_PADRAO);
  const h = new Date().getHours(), saud = h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
  const ret = retornos();
  const ruins = ls.filter(l => siteRuim(l) || presenca(l) !== 'site').filter(l => !['fechado', 'perdido'].includes(l.status)).length;
  const ev = ls.flatMap(l => (l.historico || []).map(e => ({ ...e, l }))).sort((a, b) => b.em - a.em).slice(0, 8);
  main().innerHTML = `<div class="view">
  ${head('layout-dashboard', 'Painel')}
  <h1 class="hello">${saud}, ${esc(me().split(' ')[0])}!</h1>
  <div class="grid stats">
    ${stat('No funil', ls.filter(l => !['fechado', 'perdido'].includes(l.status)).length, '', 'columns-3')}
    ${stat('Oportunidades', ruins, 'sem site ou site ruim', 'target')}
    ${stat('Mensagens no mês', p.time.mensagens, `meta ${metas.mensagens}`, 'send')}
    ${stat('Fechados no mês', p.time.fechados, brl(p.time.faturamento), 'trophy')}
  </div>
  <div class="grid cols2" style="margin-top:14px">
    <div class="card chart"><div class="card-h"><h2>Atividade nos últimos 30 dias</h2><div class="legend"><span><i></i>Sites avaliados</span><span><i class="d"></i>Mensagens</span></div></div>${grafico()}</div>
    <div class="card"><div class="card-h"><h2>Retornos para hoje</h2><span class="chip ${ret.length ? 'coral' : ''}">${ret.length}</span></div>
      <div class="list">${ret.length ? ret.slice(0, 6).map(l => `<div class="li" data-lead="${esc(l.id)}" data-hover-icon>${icon('bell')}<div style="min-width:0;flex:1"><div class="t1">${esc(l.nome)}</div><div class="t2">${l.status === 'respondeu' ? 'Combinou retorno' : 'Sem resposta'} · mensagem ${quando(l.statusEm)}</div></div>${avatar(l.responsavel || '?')}</div>`).join('') : `<div class="empty">${icon('circle-check')}<br>Nenhum retorno pendente.</div>`}</div>
    </div>
  </div>
  <div class="grid cols2" style="margin-top:14px">
    <div class="card"><div class="card-h"><h2>Metas do mês</h2><button class="ghost sm" data-go="metas">Ver placar ${icon('arrow-right')}</button></div>${barrasMetas(p.time, metas)}</div>
    <div class="card"><div class="card-h"><h2>Atividade da equipe</h2></div><div class="list">${ev.length ? ev.map(e => `<div class="li" data-lead="${esc(e.l.id)}">${avatar(e.quem)}<div style="min-width:0;flex:1"><div class="t1" style="font-weight:400"><b style="font-weight:500">${esc(e.quem.split(' ')[0])}</b> · ${esc(e.txt || e.tipo)}</div><div class="t2">${esc(e.l.nome)} · ${quando(e.em)}</div></div></div>`).join('') : '<div class="empty">Busque negócios para começar.</div>'}</div></div>
  </div></div>`;
}
const stat = (lb, vl, sm, ic) => `<div class="card stat draw-in" data-hover-icon><div class="in"><div class="lb">${lb}</div><div class="vl">${vl}</div>${sm ? `<div class="sm">${esc(sm)}</div>` : ''}</div><div class="art">${icon(ic)}</div></div>`;

export function barrasMetas(t, m) {
  const bar = (lb, v, alvo, fmt = x => x) => { const pc = Math.min(100, alvo ? v / alvo * 100 : 0); return `<div class="field"><div class="row small"><span>${lb}</span><span class="spacer"></span><span class="muted">${fmt(v)} de ${fmt(alvo)}</span></div><div class="prog" style="margin-top:6px"><i style="width:${pc}%;${pc >= 100 ? 'background:var(--green)' : ''}"></i></div></div>`; };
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
    <defs><pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="#3a3a40" stroke-width="1"/></pattern>
    <linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient><mask id="fm"><rect width="${W}" height="${H}" fill="url(#fade)"/></mask></defs>
    ${ticks.map(t => `<line x1="${L}" x2="${W - R}" y1="${y(t)}" y2="${y(t)}" stroke="#1f1f23"/><text class="ax" x="${L - 8}" y="${y(t) + 4}" text-anchor="end">${t}</text>`).join('')}
    <path d="${pa} L${x(a.length - 1)},${y(0)} L${x(0)},${y(0)} Z" fill="url(#hatch)" mask="url(#fm)"/>
    <path d="${path(m)}" fill="none" stroke="#8a8a92" stroke-width="2" stroke-dasharray="5 5" class="ln"/>
    <path d="${pa}" fill="none" stroke="#fff" stroke-width="2.2" class="ln" pathLength="1" style="stroke-dasharray:1;animation:ic-draw 1.4s ease both"/>
    ${lbls}</svg>`;
}

// ============ BUSCAR ============
let resultados = [], buscando = false;
export function buscar() {
  const s = store.settings;
  main().innerHTML = `<div class="view">
  ${head('search', 'Buscar negócios', `<button class="btn sm" id="add-manual">${icon('plus')} Adicionar manualmente</button>`)}
  <form class="card" id="fbusca"><div class="row" style="align-items:flex-end">
    <div style="flex:1.2"><label>Tipo de negócio</label><input id="b-term" list="b-presets" placeholder="barbearia, pizzaria, açaí…" required value="${esc(s.ultBusca || '')}"><datalist id="b-presets">${PKEYS.map(k => `<option value="${esc(k)}">`).join('')}</datalist></div>
    <div style="flex:1"><label>Bairro e cidade</label><input id="b-place" placeholder="Jatiúca, Maceió" required value="${esc(s.ultLugar || 'Maceió')}"></div>
    <div style="width:210px"><label>Fonte</label><select id="b-src"><option value="osm">Mapa aberto (grátis)</option><option value="google" ${s.ultFonte === 'google' ? 'selected' : ''}>Google Places</option></select></div>
    <button class="pri" style="height:38px">${icon('search')} Buscar</button></div>
    <div class="status-line" id="b-status" style="margin-top:10px"></div></form>
  <div class="card" style="margin-top:14px"><div class="card-h"><h2>Resultados <span class="dim" id="b-n"></span></h2>
    <div class="row"><div class="tabs" id="b-filt"><button class="on" data-f="all">Todos</button><button data-f="none">Sem site</button><button data-f="social">Só rede social</button><button data-f="site">Tem site</button></div>
    <button class="btn sm" id="b-addall">${icon('plus')} Adicionar sem site</button><button class="coral sm" id="b-check">${icon('gauge')} Avaliar sites</button></div></div>
    <div id="b-tbl"></div></div></div>`;
  $('#fbusca').onsubmit = async e => {
    e.preventDefault(); if (buscando) return;
    const term = $('#b-term').value.trim(), place = $('#b-place').value.trim(), src = $('#b-src').value;
    saveSettings({ ultBusca: term, ultLugar: place, ultFonte: src });
    const st = t => { const el = $('#b-status'); if (el) { el.classList.remove('err'); el.innerHTML = `${icon('loader', 'spin-forever')} ${esc(t)}`; } };
    buscando = true;
    try {
      resultados = await (src === 'google' ? buscarGoogle : buscarOSM)(term, place, st);
      resultados.forEach(r => { presenca(r); r.op = oportunidade(r); });
      resultados.sort((a, b) => b.op - a.op);
      registrarBusca(term, place, src, resultados);
      $('#b-status').textContent = `${resultados.length} negócios encontrados. ${resultados.filter(r => presenca(r) === 'none').length} sem site.`;
      tabela();
    } catch (err) { const el = $('#b-status'); el.classList.add('err'); el.textContent = err.message; }
    buscando = false;
  };
  $('#b-filt').onclick = e => { const b = e.target.closest('button'); if (!b) return; $$('#b-filt button').forEach(x => x.classList.toggle('on', x === b)); tabela(); };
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
  const f = ($('#b-filt .on') || {}).dataset?.f || 'all';
  const list = resultados.filter(r => f === 'all' || presenca(r) === f);
  $('#b-n').textContent = resultados.length ? `· ${list.length}` : '';
  if (!list.length) { el.innerHTML = `<div class="empty">${resultados.length ? 'Nada neste filtro.' : 'Faça uma busca acima. Dica: o Google traz telefone e avaliações; o mapa aberto é grátis mas tem menos dados.'}</div>`; return; }
  el.innerHTML = `<table class="t"><thead><tr><th>Negócio</th><th>Presença</th><th>Contato</th><th style="width:70px">Chance</th><th style="width:150px"></th></tr></thead><tbody>${list.map(r => {
    const l = getLead(r.id) || r, noFunil = !!getLead(r.id);
    return `<tr data-id="${esc(r.id)}"><td><div class="nm">${esc(r.nome)}</div><div class="dim small">${esc(r.categoria)}${r.endereco ? ' · ' + esc(r.endereco) : ''}${r.reviews ? ` · ★ ${nota(r.rating)} (${r.reviews})` : ''}</div></td>
    <td>${notaChip(l)}${r.site ? `<div class="dim small" style="margin-top:4px">${esc(r.site.replace(/^https?:\/\//, '').slice(0, 34))}</div>` : ''}</td>
    <td class="small">${esc(r.telefone || '—')}</td>
    <td><div class="prog"><i style="width:${r.op}%;background:${r.op >= 60 ? 'var(--coral)' : r.op >= 35 ? 'var(--yellow)' : '#555'}"></i></div><div class="dim small">${r.op}</div></td>
    <td style="text-align:right">${noFunil ? `<button class="btn sm" data-open>${icon('eye')} Abrir</button><div class="dim small" style="margin-top:4px">${esc(statusNome(l.status))} · ${esc((l.responsavel || '').split(' ')[0])}</div>` : `<button class="btn sm" data-add>${icon('plus')} Funil</button>`}</td></tr>`;
  }).join('')}</tbody></table>`;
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
  const d = modal(`<h3>Adicionar negócio</h3><p class="muted small" style="margin:0 0 14px">Para quem você achou no Instagram, na rua ou por indicação.</p>
  <form method="dialog" id="fm"><div class="field"><label>Nome</label><input name="nome" required></div>
  <div class="row"><div class="field" style="flex:1"><label>Tipo</label><input name="categoria" placeholder="barbearia"></div><div class="field" style="flex:1"><label>WhatsApp ou telefone</label><input name="telefone" placeholder="(82) 9…"></div></div>
  <div class="row"><div class="field" style="flex:1"><label>Site (se tiver)</label><input name="site"></div><div class="field" style="flex:1"><label>Instagram</label><input name="social" placeholder="@perfil"></div></div>
  <div class="field"><label>Endereço / bairro</label><input name="endereco"></div>
  <div class="row"><span class="spacer"></span><button type="button" class="ghost" value="x" onclick="this.closest('dialog').close()">Cancelar</button><button class="pri">Adicionar</button></div></form>`);
  d.querySelector('form').onsubmit = async e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    if (f.social && !/^https?:/.test(f.social)) f.social = 'https://instagram.com/' + f.social.replace(/^@/, '');
    const l = novoLead({ id: 'm-' + Date.now().toString(36), fonte: 'manual', ...f, rating: null, reviews: null, lat: null, lng: null, maps: 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(f.nome + ' ' + (f.endereco || 'Maceió')) });
    await saveLead(l); d.close(); abrirLead(l.id);
  };
}

// ============ FUNIL ============
let filtroFunil = 'todos';
export function setFiltroFunil(f) { filtroFunil = f; }
export function funil() {
  const meus = filtroFunil === 'meus', so = ['retorno', 'ruim', 'semsite'].includes(filtroFunil) ? filtroFunil : null;
  let ls = leadsArr();
  if (meus) ls = ls.filter(l => l.responsavel === me());
  if (so === 'retorno') ls = ls.filter(atrasado);
  if (so === 'ruim') ls = ls.filter(siteRuim);
  if (so === 'semsite') ls = ls.filter(l => presenca(l) !== 'site');
  const cols = STATUS.filter(s => s.id !== 'perdido');
  const perdidos = ls.filter(l => l.status === 'perdido').length;
  main().innerHTML = `<div class="view">
  ${head('columns-3', 'Funil', `<div class="tabs" id="f-filt">${[['todos', 'Todos'], ['meus', 'Só meus'], ['retorno', 'Retornos'], ['ruim', 'Site ruim'], ['semsite', 'Sem site']].map(([k, n]) => `<button data-f="${k}" class="${filtroFunil === k ? 'on' : ''}">${n}</button>`).join('')}</div>`)}
  <div style="overflow:auto;padding-bottom:10px"><div class="board">${cols.map(c => {
    const items = ls.filter(l => (l.status || 'achado') === c.id).sort((a, b) => (atrasado(b) - atrasado(a)) || (b.atualizadoEm || 0) - (a.atualizadoEm || 0));
    return `<div class="col" data-st="${c.id}"><div class="col-h"><span class="dot" style="background:${c.cor}"></span>${c.nome}<span class="n">${items.length}</span>${c.id === 'fechado' ? `<span class="spacer"></span><span class="dim small">${brl(items.reduce((s, l) => s + (Number(l.valor) || 0), 0))}</span>` : ''}</div>
    ${items.map(kcard).join('') || '<div class="empty" style="padding:16px 4px">Arraste para cá</div>'}</div>`;
  }).join('')}</div></div>
  ${perdidos ? `<p class="dim small">${perdidos} marcado(s) como perdido ficam fora do quadro. Abra pela busca (/) se precisar.</p>` : ''}</div>`;
  $('#f-filt').onclick = e => { const b = e.target.closest('button'); if (b) { filtroFunil = b.dataset.f; funil(); } };
  let drag = null;
  for (const k of $$('.kcard')) {
    k.ondragstart = e => { drag = k.dataset.lead; k.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; };
    k.ondragend = () => k.classList.remove('dragging');
    k.onclick = () => abrirLead(k.dataset.lead);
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
const kcard = l => `<div class="kcard ${atrasado(l) ? 'late' : ''}" draggable="true" data-lead="${esc(l.id)}">
  <div class="nm">${esc(l.nome)}</div><div class="sub">${esc([l.categoria, l.endereco].filter(Boolean).join(' · '))}</div>
  <div class="meta">${notaChip(l)}${atrasado(l) ? `<span class="chip coral">${icon('bell')} retorno</span>` : l.retornoEm && l.status === 'mensagem' ? `<span class="chip">${icon('clock')} ${dataBR(l.retornoEm)}</span>` : ''}${l.status === 'fechado' && l.valor ? `<span class="chip green">${brl(l.valor)}</span>` : ''}<span class="spacer"></span>${avatar(l.responsavel || '?')}</div></div>`;
export function pedirValor(l) {
  return new Promise(res => {
    let ok = false;
    const d = modal(`<h3>Fechou com ${esc(l.nome)}! 🎉</h3><p class="muted small" style="margin:0 0 14px">Qual o valor do negócio? Entra no placar do mês.</p><form id="fv"><div class="field"><label>Valor (R$)</label><input name="v" type="number" min="0" step="10" value="${esc(l.valor || 700)}" required></div><div class="row"><span class="spacer"></span><button type="button" class="ghost" onclick="this.closest('dialog').close()">Cancelar</button><button class="coral">Salvar</button></div></form>`, { onClose: () => { if (!ok) res(null); } });
    d.querySelector('form').onsubmit = e => { e.preventDefault(); ok = true; res(Number(new FormData(e.target).get('v')) || 0); d.close(); };
  });
}

// ============ MAPA ============
let mapa = null;
export async function mapaView() {
  const com = leadsArr().filter(l => l.lat && l.lng);
  const key = store.settings.mapsKey || store.settings.placesKey;
  main().innerHTML = `<div class="view">${head('map', 'Mapa', `<div class="map-legend">${STATUS.map(s => `<span><i style="background:${s.cor}"></i>${s.nome}</span>`).join('')}</div>`)}
  <div id="map"></div><p class="dim small" id="map-nota" style="margin:8px 0 0">${com.length} de ${leadsArr().length} negócios têm localização. O tamanho do ponto mostra a chance de fechar.</p></div>`;
  $('#map').addEventListener('click', e => { const b = e.target.closest('[data-open]'); if (b) abrirLead(b.dataset.open); });
  if (mapa && mapa.remove) mapa.remove();
  mapa = null;
  const popup = l => `<div style="color:#f4f4f5;min-width:170px"><b>${esc(l.nome)}</b><br><span style="color:#a1a1aa">${esc(statusNome(l.status))}</span><div style="margin:6px 0">${notaChip(l)}</div><button class="btn sm" data-open="${esc(l.id)}">Abrir</button></div>`;
  if (key) {
    try {
      const gm = await carregarGoogleMaps(key);
      if (!$('#map')) return;
      const m = new gm.Map($('#map'), { center: { lat: -9.6498, lng: -35.7089 }, zoom: 12, styles: ESTILO_ESCURO, backgroundColor: '#0b0b0c', disableDefaultUI: true, zoomControl: true, fullscreenControl: true, clickableIcons: false, gestureHandling: 'greedy' });
      const info = new gm.InfoWindow(), bounds = new gm.LatLngBounds();
      for (const l of com) {
        const op = oportunidade(l), cor = statusCor(l.status);
        const mk = new gm.Marker({ map: m, position: { lat: l.lat, lng: l.lng }, title: l.nome, icon: { path: gm.SymbolPath.CIRCLE, scale: 5 + op / 12, fillColor: cor, fillOpacity: .4, strokeColor: cor, strokeWeight: 2 } });
        mk.addListener('click', () => { info.setContent(popup(l)); info.open({ map: m, anchor: mk }); });
        bounds.extend(mk.getPosition());
      }
      if (com.length > 1) m.fitBounds(bounds, 40); else if (com.length) m.setCenter(bounds.getCenter());
      mapa = { remove() {} };
      $('#map-nota').textContent += ' Mapa: Google Maps.';
      document.addEventListener('radar-maps-erro', () => { const n0 = $('#map-nota'); if (!n0) return; osm(com, popup, motivoMaps(window.__radarMapsAuthErro)); const n = $('#map-nota'); if (n) n.style.color = 'var(--orange)'; }, { once: true });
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
  main().innerHTML = `<div class="view">${head('target', 'Metas e placar', `<span class="muted">${mes}</span>`)}
  <div class="grid cols2"><div class="card"><div class="card-h"><h2>Metas da dupla</h2></div>${barrasMetas(p.time, m)}</div>
  <form class="card" id="fmetas"><div class="card-h"><h2>Editar metas do mês</h2></div>
    <div class="row"><div class="field" style="flex:1"><label>Sites avaliados</label><input type="number" name="avaliados" value="${m.avaliados}"></div><div class="field" style="flex:1"><label>Mensagens</label><input type="number" name="mensagens" value="${m.mensagens}"></div></div>
    <div class="row"><div class="field" style="flex:1"><label>Fechados</label><input type="number" name="fechados" value="${m.fechados}"></div><div class="field" style="flex:1"><label>Faturamento (R$)</label><input type="number" name="faturamento" value="${m.faturamento}"></div></div>
    <div class="row"><span class="spacer"></span><button class="pri">${icon('check')} Salvar metas</button></div></form></div>
  <div class="card" style="margin-top:14px"><div class="card-h"><h2>Placar do mês</h2>${icon('trophy')}</div>
  ${p.pessoas.length ? `<table class="t"><thead><tr><th>#</th><th>Pessoa</th><th>Avaliados</th><th>Mensagens</th><th>Fechados</th><th>Faturamento</th></tr></thead><tbody>${p.pessoas.map((x, i) => `<tr><td>${i === 0 ? '🏆' : i + 1}</td><td><span class="row">${avatar(x.nome)} ${esc(x.nome)}</span></td><td>${x.avaliados}</td><td>${x.mensagens}</td><td>${x.fechados}</td><td>${brl(x.faturamento)}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">Ninguém pontuou este mês ainda. Avaliar um site já conta!</div>'}</div></div>`;
  $('#fmetas').onsubmit = async e => { e.preventDefault(); const f = Object.fromEntries([...new FormData(e.target)].map(([k, v]) => [k, Number(v) || 0])); await setConfig('metas', f); toast('Metas salvas para a dupla.'); metasView(); };
}

// ============ AJUSTES ============
export function ajustes() {
  const s = store.settings, nuvem = store.mode === 'cloud';
  const k = (id, lb, ph, help) => `<div class="field"><label>${lb}</label><input id="${id}" type="password" placeholder="${ph}" value="${esc(s[id] || '')}" autocomplete="off"><div class="dim small" style="margin-top:4px">${help}</div></div>`;
  main().innerHTML = `<div class="view">${head('settings', 'Ajustes')}
  <div class="grid settings">
  <form class="card" id="f-perfil"><div class="card-h"><h2>Você</h2></div>
    <div class="field"><label>Seu nome (aparece nas mensagens e no PDF)</label><input id="nome" value="${esc(s.nome || '')}" ${nuvem ? 'disabled title="Na nuvem o nome vem da sua conta"' : ''}></div>
    <div class="row"><div class="field" style="flex:1"><label>Seu WhatsApp</label><input id="whats" value="${esc(s.whats || '')}" placeholder="(82) 9…"></div><div class="field" style="flex:1"><label>Seu Instagram</label><input id="insta" value="${esc(s.insta || '')}" placeholder="@seuperfil"></div></div>
    <div class="card-h" style="margin-top:8px"><h2>Chaves de API (ficam só neste PC)</h2></div>
    ${k('psiKey', 'PageSpeed Insights', 'AIza…', 'Grátis, sem cartão. console.cloud.google.com → ative "PageSpeed Insights API" → Credenciais.')}
    ${k('geminiKey', 'Gemini (análise com IA)', 'AIza…', 'Grátis, sem cartão: aistudio.google.com → Get API key.')}
    ${k('placesKey', 'Google Places API (New) — opcional', 'AIza…', 'Pede cartão. Limite as chamadas por dia em Cotas.')}
    ${k('mapsKey', 'Google Maps (tela Mapa) — opcional', 'Se vazio, usa a chave da Places', 'Ative a "Maps JavaScript API" no mesmo projeto. Sem chave, o app usa o mapa aberto.')}
    <div class="row"><span class="spacer"></span><button class="pri">${icon('check')} Salvar</button></div></form>
  <div class="grid">
  <div class="card"><div class="card-h"><h2>Nuvem (dados com seu amigo)</h2>${nuvem ? `<span class="chip green">${icon('cloud')} conectado</span>` : '<span class="chip">só neste PC</span>'}</div>
    ${nuvem ? `<p class="muted small" style="margin-top:0">Conectado como <b>${esc(store.user.email)}</b>. Tudo que vocês fizerem aparece na hora nos dois computadores.</p>
      <div class="row wrap"><button class="btn sm" id="convite">${icon('copy')} Copiar código de convite</button><button class="btn sm" id="subir">${icon('upload')} Enviar dados deste PC</button><button class="ghost sm" id="sair">${icon('log-out')} Sair da conta</button></div>`
    : `<ol class="steps small"><li>Crie uma conta grátis em <b>supabase.com</b> e um projeto (região São Paulo).</li><li>Em <b>SQL Editor</b>, cole o código abaixo e clique em Run.</li><li>Em <b>Authentication → Sign In / Providers → Email</b>, desligue "Confirm email".</li><li>Em <b>Project Settings → API</b>, copie o "Project URL" e a chave "anon public" e cole aqui.</li><li>Depois que você e seu amigo criarem as contas, desligue "Allow new users to sign up" para ninguém mais entrar.</li></ol>
      <div class="row" style="margin-bottom:8px"><button class="btn sm" id="copiar-sql">${icon('copy')} Copiar SQL</button><button class="ghost sm" id="ver-sql">${icon('eye')} Ver</button></div><pre class="sql" id="sql" hidden>${esc(SQL)}</pre>
      <div class="field"><label>Project URL</label><input id="sbUrl" value="${esc(s.sbUrl || '')}" placeholder="https://xxxx.supabase.co"></div>
      <div class="field"><label>Chave anon public</label><input id="sbKey" type="password" value="${esc(s.sbKey || '')}" placeholder="eyJ…"></div>
      <div class="row wrap"><button class="coral" id="conectar">${icon('cloud')} Conectar</button><button class="ghost sm" id="colar-convite">${icon('download')} Tenho um código de convite</button></div>
      <div class="status-line" id="sb-st" style="margin-top:8px"></div>`}
  </div>
  <form class="card" id="f-msg"><div class="card-h"><h2>Mensagem padrão do WhatsApp</h2></div>
    <div class="field"><textarea id="tpl" rows="6">${esc(getConfig('msgPadrao', MSG_PADRAO))}</textarea><div class="dim small" style="margin-top:4px">Variáveis: {empresa} {meu_nome} {problema} {nota} {link_previa}. Vale para a dupla.</div></div>
    <div class="row"><div class="field" style="width:220px;margin:0"><label>Lembrar de retornar após</label><select id="dias">${[2, 3, 4, 5, 7].map(d => `<option value="${d}" ${Number(getConfig('diasRetorno', 3)) === d ? 'selected' : ''}>${d} dias</option>`).join('')}</select></div><span class="spacer"></span><button class="pri" style="align-self:flex-end">${icon('check')} Salvar</button></div></form>
  <div class="card"><div class="card-h"><h2>Atualizações</h2><span class="chip">versão ${VERSAO}</span></div>
    <p class="muted small" style="margin-top:0">O app procura sozinho ao abrir e a cada 30 minutos. Use o botão para conferir agora.</p>
    ${programaAntigo() ? '<p class="small">Tem um programa novo para instalar. Ele liga a pasta do Obsidian na aba Cofre. <button class="btn sm" id="upd-prog" style="margin-left:6px">Baixar instalador</button></p>' : ''}
    <div class="row"><span class="spacer"></span><button class="btn sm" id="upd">${icon('refresh-cw')} Procurar atualizações</button></div></div>
  <form class="card" id="f-gh"><div class="card-h"><h2>Registro no GitHub</h2>${getConfig('ghRepo') && getConfig('ghToken') ? `<span class="chip green">${icon('check')} ligado</span>` : '<span class="chip">desligado</span>'}</div>
    <p class="muted small" style="margin-top:0">Cada busca, avaliação, análise, PDF, mensagem e mudança de etapa vira registro em issues de um repositório <b>privado</b>: uma issue por negócio (com comentários) e uma por busca. Vale para a dupla.</p>
    <ol class="steps small"><li>No GitHub, crie um repositório <b>Private</b> (ex.: radar-registros).</li><li>Em Settings → Developer settings → Fine-grained tokens, gere um token só para esse repositório, com <b>Issues: Read and write</b>.</li><li>Cole abaixo e clique em Salvar e testar.</li></ol>
    <div class="field"><label>Repositório</label><input id="ghRepo" value="${esc(getConfig('ghRepo', ''))}" placeholder="usuario/radar-registros"></div>
    <div class="field"><label>Token</label><input id="ghToken" type="password" value="${esc(getConfig('ghToken', ''))}" placeholder="github_pat_…" autocomplete="off"></div>
    <div class="row"><div class="status-line" id="gh-st"></div><span class="spacer"></span>${getConfig('ghRepo') ? `<button type="button" class="ghost sm" id="gh-off">${icon('x')} Desligar</button>` : ''}<button class="pri">${icon('check')} Salvar e testar</button></div></form>
  </div></div></div>`;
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
    $('#convite').onclick = () => { navigator.clipboard.writeText('RADAR:' + btoa(JSON.stringify({ u: s.sbUrl, k: s.sbKey }))); toast('Código copiado. Mande para seu amigo colar em Ajustes.'); };
    $('#subir').onclick = async () => { try { const n = await localParaNuvem(); toast(`${n} negócios enviados para a nuvem.`); } catch (err) { toast(err.message, { err: true }); } };
    $('#sair').onclick = async () => { await logout(); location.reload(); };
  } else {
    $('#copiar-sql').onclick = () => { navigator.clipboard.writeText(SQL); toast('SQL copiado.'); };
    $('#ver-sql').onclick = () => $('#sql').hidden = !$('#sql').hidden;
    $('#colar-convite').onclick = () => {
      const d = modal(`<h3>Código de convite</h3><form><div class="field"><input name="c" placeholder="RADAR:…" required></div><div class="row"><span class="spacer"></span><button class="pri">Usar</button></div></form>`);
      d.querySelector('form').onsubmit = e => { e.preventDefault(); try { const j = JSON.parse(atob(new FormData(e.target).get('c').trim().replace(/^RADAR:/, ''))); $('#sbUrl').value = j.u; $('#sbKey').value = j.k; d.close(); } catch { toast('Código inválido.', { err: true }); } };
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
  const d = modal(`<div class="palette"><input placeholder="Procurar negócio no funil…" autofocus><div class="res"></div></div>`);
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
