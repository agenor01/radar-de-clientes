// Conjuntos: várias empresas juntas com um nome. Uma empresa pode estar em mais de um.
import { $, $$, esc, icon, toast, norm, uid, emit, painelLateral } from './util.js';
import { me, conjuntosSalvos, gravarConfig } from './store.js';
import { getLead, statusNome, avatar, presenca } from './leads.js';
import { notaChip, verConjunto } from './views.js';

// Empresas excluídas do funil somem do conjunto.
export const conjuntos = () => conjuntosSalvos().map(c => ({ ...c, ids: c.ids.filter(getLead) })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true }));
export function porLead(cs) { const m = new Map(); for (const c of cs) for (const id of c.ids) m.set(id, [...(m.get(id) || []), c.nome]); return m; }
const salvar = c => gravarConfig('conjunto:' + c.id, { nome: c.nome, ids: c.ids, por: c.por, em: c.em });
const empresas = n => `${n} ${n === 1 ? 'empresa' : 'empresas'}`;
const repetido = (nome, menos) => conjuntos().some(c => c.id !== menos && norm(c.nome) === norm(nome));

// ---------- seleção ----------
export const selecao = { ligada: false, ids: new Set() }; // a do Funil
export function sairDaSelecao() { const estava = selecao.ligada; selecao.ligada = false; selecao.ids.clear(); return estava; }

export function barraSelecao(el, ids, { limpar, juntar, todas }) {
  if (!el) return;
  if (!ids.size && !todas) { el.innerHTML = ''; return; }
  el.innerHTML = `<div class="sel-barra"><span role="status">${ids.size ? `${empresas(ids.size)} ${ids.size === 1 ? 'selecionada' : 'selecionadas'}` : 'Clique nas empresas que quer juntar.'}</span><span class="spacer"></span>
    ${todas ? '<button class="ghost sm" data-b="todas">Selecionar todas</button>' : ''}${ids.size ? '<button class="ghost sm" data-b="limpar">Limpar</button>' : ''}<button class="pri sm" data-b="juntar" ${ids.size ? '' : 'disabled'}>${icon('layers')} Juntar em conjunto</button></div>`;
  const b = { limpar, juntar, todas };
  el.onclick = e => { const x = e.target.closest('[data-b]'); if (x) b[x.dataset.b](); };
}

// Modo de seleção do Funil: o clique marca em vez de abrir.
export function ligarSelecao(quadro, barra, redesenhar) {
  const cards = $$('.kcard', quadro), ids = selecao.ids;
  for (const id of ids) if (!getLead(id)) ids.delete(id);
  const pintar = () => {
    for (const k of cards) { const on = ids.has(k.dataset.lead); k.classList.toggle('marcado', on); k.setAttribute('aria-checked', on); }
    barraSelecao(barra, ids, {
      todas: () => { cards.forEach(k => ids.add(k.dataset.lead)); pintar(); },
      limpar: () => { ids.clear(); pintar(); },
      juntar: () => painelConjunto([...ids], { depois: () => { sairDaSelecao(); redesenhar(); } })
    });
  };
  for (const k of cards) {
    k.draggable = false; k.tabIndex = 0; k.setAttribute('role', 'checkbox'); k.setAttribute('aria-label', k.querySelector('.nm').textContent);
    k.insertAdjacentHTML('beforeend', `<span class="marca-sel">${icon('check')}</span>`);
    const trocar = e => { e.preventDefault(); e.stopPropagation(); const id = k.dataset.lead; ids.has(id) ? ids.delete(id) : ids.add(id); pintar(); };
    k.onclick = trocar; k.onkeydown = e => { if (e.key === ' ' || e.key === 'Enter') trocar(e); };
  }
  pintar();
}

// Pergunta o nome, ou em qual conjunto colocar.
export function painelConjunto(ids, { antes, depois, aviso = '' } = {}) {
  const cs = conjuntos();
  const d = painelLateral(`<h3>Juntar ${empresas(ids.length)}</h3><p class="muted" style="margin:0 0 18px">O conjunto aparece na aba Conjuntos e no filtro do Funil. ${esc(aviso)}</p>
    <form>${cs.length ? `<div class="field"><label for="cj-onde">Onde colocar</label><select id="cj-onde"><option value="">Novo conjunto</option>${cs.map(c => `<option value="${esc(c.id)}">${esc(c.nome)} (${c.ids.length})</option>`).join('')}</select></div>` : ''}
    <div class="field" id="cj-campo"><label for="cj-nome">Nome do conjunto</label><input id="cj-nome" maxlength="60" placeholder="Ex.: Barbearias da Jatiúca" autocomplete="off" required></div>
    <p class="status-line err" role="alert"></p>
    <div class="row"><span class="spacer"></span><button type="button" class="ghost" data-fechar>Cancelar</button><button class="pri">${icon('check')} Juntar</button></div></form>`);
  const q = s => d.querySelector(s), onde = q('#cj-onde'), nome = q('#cj-nome'), err = q('.err');
  nome.focus();
  if (onde) onde.onchange = () => { const novo = !onde.value; q('#cj-campo').hidden = !novo; nome.disabled = !novo; err.textContent = ''; };
  q('form').onsubmit = async e => {
    e.preventDefault(); err.textContent = '';
    const b = q('.pri'), c = onde && onde.value ? conjuntos().find(x => x.id === onde.value) : { id: uid(), nome: nome.value.trim(), ids: [], por: me(), em: Date.now() };
    if (!c) { err.textContent = 'Esse conjunto foi excluído. Escolha outro.'; return; }
    if (!c.nome) { err.textContent = 'Escreva um nome.'; return; }
    if (!(onde && onde.value) && repetido(c.nome)) { err.textContent = 'Já existe um conjunto com esse nome.'; return; }
    b.disabled = true;
    try {
      if (antes) await antes();
      await salvar({ ...c, ids: [...new Set([...c.ids, ...ids])] });
      aberto = c.id; d.close(); depois && depois();
      toast(`${empresas(ids.length)} em ${c.nome}.`, { acao: ['Abrir conjunto', () => emit('ir', 'conjuntos')] });
    } catch (x) { err.textContent = x.message; b.disabled = false; }
  };
}

// ---------- tela ----------
let aberto = '', rascunho = null; // rascunho: nome que está sendo trocado
export function conjuntosView() {
  const cs = conjuntos(), c = cs.find(x => x.id === aberto) || cs[0];
  if (!c || c.id !== aberto) rascunho = null;
  const topo = `<div class="page-head"><div><h1>Conjuntos</h1><p>Empresas que você juntou para trabalhar de uma vez.</p></div><span class="spacer"></span>${cs.length ? `<button class="pri" id="cj-novo">${icon('plus')} Novo conjunto</button>` : ''}</div>`;
  const escolher = () => { emit('ir', 'funil'); selecao.ligada = true; emit('ir', 'funil'); };
  if (!c) {
    $('#main').innerHTML = `<div class="view">${topo}<div class="card empty" style="padding:48px 20px"><p style="margin:0 0 16px;color:var(--tx2);font-size:14.5px">Nenhum conjunto ainda. No Funil, clique em Selecionar, marque as empresas e dê um nome.</p><button class="pri" id="cj-novo">${icon('plus')} Escolher empresas</button></div></div>`;
    $('#cj-novo').onclick = escolher; return;
  }
  aberto = c.id;
  const ls = c.ids.map(getLead), sem = ls.filter(l => presenca(l) !== 'site').length, fech = ls.filter(l => l.status === 'fechado').length;
  $('#main').innerHTML = `<div class="view">${topo}<div class="cjs">
    <nav class="card cj-lado" aria-label="Conjuntos">${cs.map(x => `<button data-cj="${esc(x.id)}" ${x === c ? 'aria-current="true"' : ''}><span>${esc(x.nome)}</span><small>${x.ids.length}</small></button>`).join('')}</nav>
    <section class="card">${rascunho === null
      ? `<div class="cj-h"><div><h2>${esc(c.nome)}</h2><p>${empresas(ls.length)}${sem ? ` · ${sem} sem site` : ''}${fech ? ` · ${fech} ${fech === 1 ? 'fechada' : 'fechadas'}` : ''}${c.por ? ` · criado por ${esc(c.por.split(' ')[0])}` : ''}</p></div><button class="btn sm" id="cj-ren">${icon('pencil')} Renomear</button><button class="btn sm" id="cj-funil">${icon('columns-3')} Ver no Funil</button><button class="ghost sm" id="cj-del">${icon('trash-2')} Excluir</button></div>`
      : `<form class="cj-h" id="cj-fren"><input id="cj-nome2" aria-label="Novo nome" maxlength="60" required value="${esc(rascunho)}"><button type="button" class="ghost sm" id="cj-canc">Cancelar</button><button class="pri sm">${icon('check')} Salvar</button></form>`}
      <div class="list">${ls.map(l => `<div class="li" data-lead="${esc(l.id)}">${avatar(l.responsavel || '?')}<div style="flex:1;min-width:0"><div class="t1">${esc(l.nome)}</div><div class="t2">${esc([statusNome(l.status), l.categoria, l.endereco].filter(Boolean).join(' · '))}</div></div>${notaChip(l)}<button class="ghost sm" data-tirar="${esc(l.id)}" aria-label="Tirar ${esc(l.nome)} do conjunto">${icon('x')} Tirar</button></div>`).join('') || '<div class="empty">Conjunto vazio. No Funil, clique em Selecionar e escolha este conjunto.</div>'}</div>
    </section></div></div>`;
  const falhou = e => toast(e.message, { err: true });
  $('#cj-novo').onclick = escolher;
  $('.cj-lado').onclick = e => { const b = e.target.closest('[data-cj]'); if (b) { aberto = b.dataset.cj; rascunho = null; conjuntosView(); } };
  $$('[data-tirar]').forEach(b => { b.onclick = e => {
    e.stopPropagation(); const l = getLead(b.dataset.tirar);
    salvar({ ...c, ids: c.ids.filter(i => i !== b.dataset.tirar) }).then(() => toast(`${l.nome} saiu de ${c.nome}.`, { undo: () => { const a = conjuntos().find(x => x.id === c.id); if (a) salvar({ ...a, ids: [...new Set([...a.ids, l.id])] }).catch(falhou); } }), falhou);
  }; });
  if (rascunho !== null) {
    const i = $('#cj-nome2'); i.focus(); if (i.value === c.nome) i.select();
    i.oninput = () => { rascunho = i.value; i.setCustomValidity(''); };
    const sair = () => { rascunho = null; conjuntosView(); };
    $('#cj-canc').onclick = sair; i.onkeydown = e => { if (e.key === 'Escape') { e.stopPropagation(); sair(); } };
    $('#cj-fren').onsubmit = async e => {
      e.preventDefault(); const nome = i.value.trim();
      if (!nome || repetido(nome, c.id)) { i.setCustomValidity(nome ? 'Já existe um conjunto com esse nome.' : 'Escreva um nome.'); i.reportValidity(); return; }
      const atual = conjuntos().find(x => x.id === c.id);
      if (!atual) { toast('Esse conjunto foi excluído por outra pessoa.', { err: true }); return sair(); }
      try { await salvar({ ...atual, nome }); sair(); toast('Conjunto renomeado.'); } catch (x) { falhou(x); }
    };
    return;
  }
  $('#cj-ren').onclick = () => { rascunho = c.nome; conjuntosView(); };
  $('#cj-funil').onclick = () => { verConjunto(c.id); emit('ir', 'funil'); };
  $('#cj-del').onclick = () => gravarConfig('conjunto:' + c.id, undefined).then(() => toast(`Conjunto ${c.nome} excluído. As empresas continuam no funil.`, { undo: () => salvar(c).catch(falhou) }), falhou);
}
