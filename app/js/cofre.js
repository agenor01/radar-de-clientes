// Aba Cofre: lista de notas à esquerda, nota à direita.
import { $, $$, esc, icon, toast, norm, quando, on } from './util.js';
import { store } from './store.js';
import { cofre, vivas, porCaminho, podeEditar, carregarCofre, salvarNota, apagarNota, pedirAcesso, definirPapel, escolherCofre, liberarPasta, sincronizar, estouEm } from './cofre-dados.js';
import { sqlCofre } from './cofre-sql.js';
import { mostrarNota } from './cofre-md.js';
import { popupPrograma } from './atualizar.js';

const main = () => $('#main');
const aberta = () => !!$('#cofre');
const nome = p => p.split('/').pop().replace(/\.md$/i, '');
const primeiro = n => String(n || 'Alguém').split(' ')[0];
const lf = t => String(t).replace(/\r\n/g, '\n');

let sel = null, modo = 'ver', busca = '', ocupado = false, avisoCopia = '', mostrada = '';
const fechadas = new Set();

// Rascunhos ficam guardados neste PC até salvar ou descartar: fechar o app não perde texto.
const RASC = () => 'cofre-rascunhos-' + (store.user ? store.user.id : '');
const rascunhos = () => { try { return JSON.parse(localStorage.getItem(RASC())) || {}; } catch { return {}; } };
const rascunho = id => rascunhos()[id];
function guardarRascunho(id, r) { const t = rascunhos(); if (r) t[id] = r; else delete t[id]; localStorage.setItem(RASC(), JSON.stringify(t)); }

// ---------- estrutura ----------
export function cofreView() {
  const pronto = cofre.estado === 'pronto';
  main().innerHTML = `<div class="view" id="cofre">
    <div class="page-head draw-in">${icon('folder')}<span>Cofre</span><span class="spacer"></span>
      ${pronto && cofre.papel === 'dono' ? `<button class="btn sm" id="cf-acesso">${icon('users')} Pastas e pessoas</button>` : ''}
      ${pronto && podeEditar() && cofre.pastas.length ? `<button class="pri sm" id="cf-nova">${icon('plus')} Nova nota</button>` : ''}</div>
    <div id="cf-corpo"></div></div>`;
  $('#cofre').dataset.estado = cofre.estado + '|' + cofre.papel + '|' + !!cofre.pastas.length;
  const c = $('#cf-corpo');
  if (!pronto) { c.innerHTML = antes(); ligarAntes(); return; }
  c.innerHTML = `<div class="cofre">
    <section class="card cf-lado" aria-label="Notas"><input id="cf-busca" type="search" placeholder="Procurar no cofre" aria-label="Procurar no cofre" value="${esc(busca)}"><div id="cf-lista"></div></section>
    <section class="card cf-nota-area" id="cf-area" aria-label="Nota aberta"></section></div>`;
  $('#cf-busca').oninput = e => { busca = e.target.value; lista(); };
  $('#cf-busca').onkeydown = e => { if (e.key === 'ArrowDown' || e.key === 'Enter') { const n = $('#cf-lista [data-nota]'); if (n) { e.preventDefault(); e.key === 'Enter' ? n.click() : n.focus(); } } };
  if ($('#cf-nova')) $('#cf-nova').onclick = () => { modo = 'nova'; area(); };
  if ($('#cf-acesso')) $('#cf-acesso').onclick = () => { modo = modo === 'acesso' ? 'ver' : 'acesso'; area(); };
  const l = $('#cf-lista');
  l.onclick = e => {
    const p = e.target.closest('[data-pasta]'), n = e.target.closest('[data-nota]');
    if (p) { fechadas.has(p.dataset.pasta) ? fechadas.delete(p.dataset.pasta) : fechadas.add(p.dataset.pasta); lista(); }
    if (n) abrir(n.dataset.nota);
  };
  l.onkeydown = e => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const b = $$('#cf-lista button'), i = b.indexOf(document.activeElement) + (e.key === 'ArrowDown' ? 1 : -1);
    if (b[i]) { e.preventDefault(); b[i].focus(); }
  };
  lista(); area();
}

// ---------- telas de antes de entrar ----------
function antes() {
  const caixa = (ic, t, p, extra = '') => `<div class="card cf-vazio">${icon(ic)}<h2>${t}</h2><p>${p}</p>${extra}</div>`;
  switch (cofre.estado) {
    case 'carregando': return `<div class="cofre" aria-busy="true" aria-label="Carregando o cofre"><div class="card cf-lado">${esqueleto(9)}</div><div class="card cf-nota-area">${esqueleto(6)}</div></div>`;
    case 'local': return caixa('cloud-off', 'O cofre precisa da nuvem', 'É por ela que as notas chegam para as outras pessoas. Conecte em Ajustes e volte aqui.', '<button class="pri" data-go="ajustes">Conectar nuvem</button>');
    case 'erro': return caixa('alert-triangle', 'Não deu para abrir o cofre', esc(cofre.erro), '<button class="pri" id="cf-tentar">Tentar de novo</button>');
    case 'pendente': return caixa('clock', 'Pedido enviado', 'Quando a pessoa dona do cofre liberar, as notas aparecem aqui sozinhas.');
    case 'sem-acesso': return caixa('lock', 'Você ainda não tem acesso', 'A pessoa dona do cofre vai ver seu nome e seu e-mail para decidir se libera. Mais ninguém vê.', '<button class="pri" id="cf-pedir">Pedir acesso</button>');
    default: return caixa('folder', 'Falta preparar o cofre na nuvem', 'Quem faz isto é a pessoa dona do cofre, uma vez só. A conta que copiar o código vira a dona. Se o cofre não é seu, peça para ela fazer.',
      `<ol class="steps"><li>Clique em Copiar código.</li><li>Abra seu projeto em supabase.com e entre em SQL Editor.</li><li>Cole, clique em Run e volte aqui.</li></ol>
       <div class="row"><button class="pri" id="cf-sql">${icon('copy')} Copiar código</button><button class="btn" id="cf-tentar">Já colei, continuar</button></div>`);
  }
}
const esqueleto = n => Array.from({ length: n }, (_, i) => `<div class="cf-osso" style="width:${[70, 92, 55, 84, 63][i % 5]}%"></div>`).join('');
function ligarAntes() {
  const t = $('#cf-tentar'), s = $('#cf-sql'), p = $('#cf-pedir');
  if (t) t.onclick = async () => { t.disabled = true; await carregarCofre(); if (cofre.estado === 'sem-tabelas') toast('O código ainda não foi rodado no Supabase.', { err: true }); if (aberta()) cofreView(); };
  if (s) s.onclick = async () => { try { await navigator.clipboard.writeText(sqlCofre(store.user.id)); toast('Código copiado. Agora cole no SQL Editor do Supabase.'); } catch (e) { toast(e.message, { err: true }); } };
  if (p) p.onclick = async () => { p.disabled = true; try { await pedirAcesso(); } catch (e) { toast(e.message, { err: true }); p.disabled = false; } };
}

// ---------- lista ----------
function lista() {
  const el = $('#cf-lista'); if (!el) return;
  const q = norm(busca), foco = el.contains(document.activeElement) && document.activeElement.dataset, topo = el.scrollTop, rs = rascunhos();
  const todas = vivas(), achadas = todas.filter(n => !q || norm(n.caminho).includes(q) || norm(n.conteudo).includes(q));
  const grupos = cofre.pastas.map(p => [p, achadas.filter(n => n.caminho.startsWith(p + '/')).sort((a, b) => a.caminho.localeCompare(b.caminho, 'pt-BR'))]).filter(([, ns]) => ns.length || !q);
  el.innerHTML = grupos.map(([p, ns]) => {
    const abre = !!q || !fechadas.has(p);
    return `<button class="cf-pasta" data-pasta="${esc(p)}" aria-expanded="${abre}">${icon('chevron-right')}<span>${esc(p.replace(/^\d+ /, ''))}</span><span class="n">${ns.length}</span></button>
    ${abre ? ns.map(n => {
      const quem = cofre.presentes.filter(x => x.nota === n.id && x.editando).map(x => primeiro(x.nome));
      const sub = n.caminho.slice(p.length + 1).split('/').slice(0, -1).join(' / ');
      return `<button class="cf-item" data-nota="${n.id}" ${n.id === sel ? 'aria-current="true"' : ''}><span class="t">${esc(nome(n.caminho))}</span><span class="s">${quem.length ? esc(quem.join(' e ')) + ' editando' : rs[n.id] ? 'Rascunho não salvo' : (sub ? esc(sub) + ', ' : '') + quando(Date.parse(n.atualizado_em))}</span></button>`;
    }).join('') || '<p class="cf-nada">Nenhuma nota aqui.</p>' : ''}`;
  }).join('') || `<p class="cf-nada">${q ? 'Nada encontrado para "' + esc(busca) + '".' : 'Nenhuma pasta compartilhada.'}</p>`;
  el.scrollTop = topo;
  if (foco) { const v = foco.nota ? `[data-nota="${CSS.escape(foco.nota)}"]` : `[data-pasta="${CSS.escape(foco.pasta)}"]`; const b = $(v, el); if (b) b.focus({ preventScroll: true }); }
}
function abrir(id) { sel = id; avisoCopia = ''; modo = rascunho(id) && podeEditar() ? 'editar' : 'ver'; lista(); area(); $('#cf-area').scrollTop = 0; }

// ---------- nota ----------
function area() {
  const el = $('#cf-area'); if (!el) return;
  const n = cofre.notas.get(sel);
  mostrada = n ? n.id + n.versao : '';
  if ($('#cf-acesso')) $('#cf-acesso').setAttribute('aria-pressed', modo === 'acesso');
  estouEm(modo === 'acesso' || modo === 'nova' ? null : sel, modo === 'editar');
  if (modo === 'acesso') return acesso(el);
  if (modo === 'nova') return nova(el);
  if (!n || (n.apagada && modo !== 'editar')) {
    const tem = vivas().length;
    el.innerHTML = n ? `<div class="cf-vazio">${icon('trash-2')}<h2>Nota apagada</h2><p>${esc(primeiro(n.autor_nome))} apagou "${esc(nome(n.caminho))}" ${quando(Date.parse(n.atualizado_em))}.</p></div>`
      : `<div class="cf-vazio">${icon('file-text')}<h2>${tem ? 'Escolha uma nota' : 'O cofre está vazio'}</h2><p>${tem ? 'Clique em uma nota da lista para ler.'
        : cofre.papel === 'dono' && !store.settings.cofrePasta ? 'Diga onde está seu cofre do Obsidian e as notas das pastas liberadas aparecem aqui.' : podeEditar() ? 'Crie a primeira nota no botão Nova nota.' : 'As notas aparecem aqui quando alguém escrever.'}</p>
        ${!tem && cofre.papel === 'dono' && !store.settings.cofrePasta ? '<button class="pri" id="cf-ligar">Escolher pasta do cofre</button>' : ''}</div>`;
    if ($('#cf-ligar')) $('#cf-ligar').onclick = conectarPasta;
    return;
  }
  if (modo === 'editar') return editor(el, n);
  el.innerHTML = `<header class="cf-topo"><div><h2>${esc(nome(n.caminho))}</h2><p>${esc(n.caminho.split('/').slice(0, -1).join(' / '))}. ${esc(primeiro(n.autor_nome))} salvou ${quando(Date.parse(n.atualizado_em))}.</p></div>
    ${podeEditar() ? `<div class="row"><button class="ghost sm" id="cf-apagar" title="Vai para a lixeira do Obsidian">${icon('trash-2')} Apagar</button><button class="pri sm" id="cf-editar">${icon('pencil')} Editar</button></div>` : '<span class="cf-so">Só leitura</span>'}</header>
    <div id="cf-aviso" aria-live="polite"></div><article class="cf-texto">${mostrarNota(n.conteudo) || '<p class="cf-nada">Nota vazia.</p>'}</article>`;
  aviso();
  $('.cf-texto', el).onclick = e => {
    const a = e.target.closest('[data-url]'), w = e.target.closest('[data-wiki]');
    if (a) { e.preventDefault(); window.radar.open(a.dataset.url); }
    if (w) {
      const alvo = w.dataset.wiki.split('#')[0].replace(/\.md$/i, '');
      const x = vivas().find(v => norm(v.caminho.replace(/\.md$/i, '')) === norm(alvo)) || vivas().find(v => norm(nome(v.caminho)) === norm(alvo.split('/').pop()));
      x ? abrir(x.id) : toast(`"${alvo}" não está nas pastas compartilhadas.`, { err: true });
    }
  };
  if ($('#cf-editar')) $('#cf-editar').onclick = () => { avisoCopia = ''; modo = 'editar'; area(); $('#cf-txt').focus(); };
  if ($('#cf-apagar')) $('#cf-apagar').onclick = async e => {
    e.currentTarget.disabled = true;
    try {
      const r = await apagarNota(n);
      if (r.status === 'mudou') toast(`${primeiro(r.nota.autor_nome)} mudou esta nota agora. Leia de novo antes de apagar.`, { err: true });
      else toast(`"${nome(n.caminho)}" foi apagada.`, { ms: 9000, undo: async () => { try { const v = await salvarNota(n.caminho, n.conteudo, r.nota ? r.nota.versao : null); abrir(v.nota.id); } catch (x) { toast(x.message, { err: true }); } } });
    } catch (x) { toast(x.message, { err: true }); }
    area();
  };
}

function editor(el, n) {
  const r = rascunho(n.id) || { texto: lf(n.conteudo), base: n.versao };
  el.innerHTML = `<header class="cf-topo"><div><h2>${esc(nome(n.caminho))}</h2><p id="cf-st" role="status"></p></div>
    <div class="row"><button class="ghost sm" id="cf-descartar">Descartar</button><button class="pri sm" id="cf-salvar" title="Ctrl + S">${icon('check')} Salvar</button></div></header>
    <div id="cf-aviso" aria-live="polite"></div><textarea id="cf-txt" aria-label="Texto da nota" spellcheck="true"></textarea>`;
  const t = $('#cf-txt'); t.value = r.texto;
  const st = () => { const igual = t.value === lf(n.conteudo) && r.base === n.versao; $('#cf-st').textContent = igual ? 'Sem alterações.' : 'Alterações não salvas. O rascunho fica guardado neste PC.'; return igual; };
  st(); aviso();
  t.oninput = () => { r.texto = t.value; guardarRascunho(n.id, st() ? null : r); };
  $('#cf-descartar').onclick = () => {
    const tinha = rascunho(n.id); guardarRascunho(n.id, null); modo = 'ver'; lista(); area();
    if (tinha) toast('Alterações descartadas.', { undo: () => { guardarRascunho(n.id, tinha); abrir(n.id); } });
  };
  const salvar = async () => {
    if (ocupado) return;
    if (st()) { modo = 'ver'; return area(); }
    ocupado = true; $('#cf-salvar').disabled = true; $('#cf-st').textContent = 'Salvando…';
    const texto = t.value;
    try {
      const s = await salvarNota(n.caminho, texto, r.base);
      // Digitou mais enquanto salvava: continua editando em cima da versão nova.
      if (s.status !== 'copia' && $('#cf-txt') === t && t.value !== texto) { guardarRascunho(n.id, { texto: t.value, base: s.nota.versao }); return area(); }
      guardarRascunho(n.id, null);
      if (sel === n.id && modo === 'editar') { modo = 'ver'; if (s.status === 'copia') avisoCopia = s.copia; }
      if (s.status !== 'copia') toast('Nota salva.');
      lista(); area();
    } catch (e) { toast(e.message, { err: true }); if ($('#cf-st')) { $('#cf-st').textContent = 'Não salvou. ' + e.message + ' O rascunho está guardado.'; $('#cf-salvar').disabled = false; } }
    finally { ocupado = false; }
  };
  $('#cf-salvar').onclick = salvar;
  t.onkeydown = e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); salvar(); } };
}

// Faixa de aviso da nota: alguém editando junto, versão nova ou cópia criada.
function aviso() {
  const el = $('#cf-aviso'), n = cofre.notas.get(sel); if (!el || !n) return;
  const r = modo === 'editar' && rascunho(sel);
  const juntos = [...new Set(cofre.presentes.filter(p => p.nota === sel && p.editando).map(p => primeiro(p.nome)))].join(' e ');
  let h = '';
  if (r && r.base !== n.versao) h = `<span>${esc(primeiro(n.autor_nome))} ${n.apagada ? 'apagou esta nota' : 'salvou outra versão'} enquanto você escrevia. ${n.apagada ? 'Se você salvar, ela volta com o seu texto.' : 'Se você salvar, as duas ficam guardadas.'}</span>${n.apagada ? '' : '<button class="btn sm" id="cf-usar">Ver a versão nova</button>'}`;
  else if (avisoCopia) h = `<span>${esc(primeiro(n.autor_nome))} salvou antes de você. Seu texto ficou em outra nota, sem perder nada.</span><button class="btn sm" id="cf-copia">Abrir a minha</button>`;
  else if (juntos) h = `<span>${esc(juntos)} está editando esta nota agora.</span>`;
  if (el.dataset.h === h) return;
  el.dataset.h = h; el.innerHTML = h ? `<div class="cf-faixa">${h}</div>` : '';
  if ($('#cf-usar')) $('#cf-usar').onclick = () => { const x = rascunho(sel), id = sel; guardarRascunho(id, null); modo = 'ver'; lista(); area(); toast('Mostrando a versão nova.', { ms: 9000, undo: () => { guardarRascunho(id, x); abrir(id); } }); };
  if ($('#cf-copia')) $('#cf-copia').onclick = () => { const c = porCaminho(avisoCopia); if (c) abrir(c.id); };
}

function nova(el) {
  const at = cofre.notas.get(sel), pasta = at ? cofre.pastas.find(p => at.caminho.startsWith(p + '/')) : cofre.pastas[0], g = rascunho('nova') || {};
  el.innerHTML = `<form id="cf-fnova"><header class="cf-topo"><div><h2>Nova nota</h2><p id="cf-st" role="status"></p></div><div class="row"><button type="button" class="ghost sm" id="cf-cancelar">Cancelar</button><button class="pri sm">${icon('check')} Criar nota</button></div></header>
    <div class="row cf-campos"><div style="flex:1"><label for="cf-nome">Nome</label><input id="cf-nome" required maxlength="120" value="${esc(g.nome || '')}"></div>
    <div style="width:240px"><label for="cf-pasta">Pasta</label><select id="cf-pasta">${cofre.pastas.map(p => `<option ${p === (g.pasta || pasta) ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select></div></div>
    <label for="cf-txt">Texto</label><textarea id="cf-txt" spellcheck="true"></textarea></form>`;
  $('#cf-txt').value = g.texto || ''; $('#cf-nome').focus();
  const f = $('#cf-fnova');
  f.oninput = () => { $('#cf-st').textContent = ''; guardarRascunho('nova', { nome: $('#cf-nome').value, pasta: $('#cf-pasta').value, texto: $('#cf-txt').value }); };
  $('#cf-cancelar').onclick = () => { guardarRascunho('nova', null); modo = 'ver'; area(); };
  f.onkeydown = e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); f.requestSubmit(); } };
  f.onsubmit = async e => {
    e.preventDefault(); if (ocupado) return;
    const st = $('#cf-st'), nm = $('#cf-nome').value.trim().replace(/\.md$/i, ''), p = $('#cf-pasta').value, caminho = `${p}/${nm}.md`;
    st.classList.add('cf-err');
    if (!nm || /[\\/:*?"<>|#^[\]]/.test(nm)) { st.textContent = 'O nome não pode ter \\ / : * ? " < > | # ^ [ ]'; $('#cf-nome').focus(); return; }
    if (porCaminho(caminho)) { st.textContent = 'Já existe uma nota com esse nome nessa pasta.'; $('#cf-nome').focus(); return; }
    ocupado = true;
    try {
      const tipo = { '02 Ideias': '---\ntipo: ideia\nstatus: nova\n---\n\n', '03 Referências': '---\ntipo: referencia\n---\n\n' }[p] || '';
      const txt = $('#cf-txt').value, r = await salvarNota(caminho, txt.startsWith('---') ? txt : tipo + txt, null);
      guardarRascunho('nova', null); toast('Nota criada.'); fechadas.delete(p); busca = ''; $('#cf-busca').value = '';
      abrir(r.nota.id);
    } catch (x) { st.textContent = x.message; } finally { ocupado = false; }
  };
}

// ---------- pastas e pessoas (dono) ----------
async function conectarPasta() {
  if (!window.radar.cofre) return popupPrograma();
  const r = await escolherCofre();
  if (r && r.erro) toast(r.erro, { err: true }); else if (r) toast('Cofre ligado. As notas das pastas liberadas estão subindo.');
  if (aberta()) area();
}
function textoPonte() {
  const p = cofre.ponte;
  if (!window.radar.cofre) return 'Para ligar a pasta do Obsidian, instale o programa novo do Radar neste PC.';
  if (!store.settings.cofrePasta) return 'Este PC ainda não está ligado a um cofre. Ligue no PC onde fica o seu Obsidian.';
  if (p.erro) return p.erro;
  return p.em ? `Sincronizado ${quando(p.em)}. Funciona enquanto o Radar está aberto.` : 'Sincronizando…';
}
async function acesso(el) {
  const p = cofre.ponte, ligado = !!store.settings.cofrePasta && !!window.radar.cofre;
  const li = (c, m) => `<li><span>${esc(c)}</span><span>${esc(m)}</span></li>`;
  const pend = cofre.pessoas.filter(x => x.papel === 'pendente'), gente = cofre.pessoas.filter(x => x.papel !== 'pendente');
  el.innerHTML = `<header class="cf-topo"><div><h2>Pastas e pessoas</h2><p>Só você, dono do cofre, vê esta parte.</p></div><button class="ghost sm" id="cf-voltar">Voltar às notas</button></header>
    <section class="cf-sec"><h3>Pessoas</h3>
      ${pend.map(x => `<div class="cf-pessoa"><div><b>${esc(x.nome)}</b><span>${esc(x.email)} pediu acesso</span></div><button class="ghost sm" data-pessoa="${x.user_id}" data-papel="remover">Recusar</button><button class="btn sm" data-pessoa="${x.user_id}" data-papel="ler">Deixar ler</button><button class="btn sm" data-pessoa="${x.user_id}" data-papel="editar">Deixar editar</button></div>`).join('')}
      ${gente.map(x => `<div class="cf-pessoa"><div><b>${esc(x.nome)}</b><span>${esc(x.email)}</span></div>${x.papel === 'dono' ? '<span class="cf-so">Dono</span>' : `<select data-mudar="${x.user_id}" aria-label="Permissão de ${esc(x.nome)}"><option value="ler" ${x.papel === 'ler' ? 'selected' : ''}>Pode ler</option><option value="editar" ${x.papel === 'editar' ? 'selected' : ''}>Pode editar</option><option value="remover">Tirar acesso</option></select>`}</div>`).join('')}
      <p class="cf-ajuda">Para chamar alguém: mande o código de convite que está em Ajustes. A pessoa entra, abre a aba Cofre e pede acesso. Quem edita escreve direto no seu Obsidian, então libere só quem você confia.</p></section>
    <section class="cf-sec"><h3>Cofre neste PC</h3><p class="cf-caminho">${esc(store.settings.cofrePasta || '')}</p><p id="cf-ponte" role="status">${esc(textoPonte())}</p>
      <div id="cf-confirma"></div><button class="${ligado ? 'btn' : 'pri'} sm" id="cf-ligar">${ligado ? 'Trocar pasta' : 'Escolher pasta do cofre'}</button>
      ${p.seguradas.length ? `<h4>Não subiram porque parecem ter senha ou chave</h4><ul class="cf-lst">${p.seguradas.map(c => li(c, 'tire a senha da nota')).join('')}</ul>` : ''}
      ${p.ignoradas.length ? `<h4>Não subiram</h4><ul class="cf-lst">${p.ignoradas.map(i => li(i.caminho, i.motivo)).join('')}</ul>` : ''}</section>
    ${ligado ? `<section class="cf-sec"><h3>Pastas compartilhadas</h3><p class="cf-ajuda">Só as notas de texto das pastas marcadas vão para a nuvem. Desmarcar tira da nuvem e não mexe nos seus arquivos.</p><div id="cf-pastas">${esqueleto(4)}</div></section>` : ''}`;
  $('#cf-voltar').onclick = () => { modo = 'ver'; area(); };
  $('#cf-ligar').onclick = conectarPasta;
  confirmarApagar();
  const papel = async (id, v, b) => { b.disabled = true; try { await definirPapel(id, v); toast(v === 'remover' ? 'Acesso retirado.' : 'Acesso atualizado.'); } catch (x) { toast(x.message, { err: true }); } if (modo === 'acesso') area(); };
  $$('[data-pessoa]', el).forEach(b => b.onclick = () => papel(b.dataset.pessoa, b.dataset.papel, b));
  $$('[data-mudar]', el).forEach(s => s.onchange = () => papel(s.dataset.mudar, s.value, s));
  if (!ligado) return;
  let cand; try { cand = await window.radar.cofre.candidatas(); } catch { cand = null; }
  const box = $('#cf-pastas'); if (!box) return;
  if (!cand) { box.innerHTML = '<p class="cf-ajuda">Não consegui ler a pasta do cofre.</p>'; return; }
  box.innerHTML = [...new Set([...cofre.pastas, ...cand])].sort((a, b) => a.localeCompare(b, 'pt-BR')).map(c => `<label class="cf-check"><input type="checkbox" value="${esc(c)}" ${cofre.pastas.includes(c) ? 'checked' : ''}><span>${esc(c)}</span></label>`).join('');
  box.onchange = async e => {
    const i = e.target; $$('input', box).forEach(x => x.disabled = true);
    try { await liberarPasta(i.value, i.checked); toast(i.checked ? `"${i.value}" compartilhada.` : `"${i.value}" saiu da nuvem.`); } catch (x) { toast(x.message, { err: true }); }
    if (aberta()) { cofreView(); }
  };
}
function confirmarApagar() {
  const el = $('#cf-confirma'), n = cofre.ponte.confirmar; if (!el) return;
  if (el.dataset.n === String(n)) return; el.dataset.n = n;
  el.innerHTML = n ? `<div class="cf-faixa"><span>${n} notas sumiram da pasta do cofre de uma vez. Elas continuam na nuvem até você confirmar.</span><button class="btn sm" id="cf-sim">Apagar da nuvem</button></div>` : '';
  if (n) $('#cf-sim').onclick = async () => { await sincronizar({ confirmado: true }); toast('Notas apagadas da nuvem.'); };
}

// ---------- mudanças que chegam de fora ----------
on('cofre', d => {
  if (!aberta()) return;
  if ($('#cofre').dataset.estado !== cofre.estado + '|' + cofre.papel + '|' + !!cofre.pastas.length) { if (cofre.estado !== 'pronto') { sel = null; modo = 'ver'; if (cofre.estado === 'sem-acesso') localStorage.removeItem(RASC()); } return cofreView(); }
  if (cofre.estado !== 'pronto') return;
  lista();
  if (modo === 'acesso') { if (d && d.ponte) { $('#cf-ponte').textContent = textoPonte(); confirmarApagar(); } else if (!(d && (d.presenca || d.remoto)) && !$('#cf-area').contains(document.activeElement)) area(); return; }
  if (modo === 'nova') return;
  const n = cofre.notas.get(sel), agora = n ? n.id + n.versao : '';
  if (modo === 'ver' && agora !== mostrada) area(); else aviso();
});
