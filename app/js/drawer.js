// Gaveta com tudo de um negócio: avaliação, análise, antes e depois, mensagem e histórico.
import { $, $$, esc, icon, toast, nota, quando, brl, linkify, waNumber, modal } from './util.js';
import { store, me, saveLead, deleteLead, getPrint, setPrint, getConfig } from './store.js';
import { STATUS, statusNome, getLead, mudarStatus, avaliarLead, presenca, avatar, hist, MSG_PADRAO, atrasado } from './leads.js';
import { problemasDo, textoProblema, PROBLEMAS, analiseRegras, Fatal, siteUrl } from './avaliar.js';
import { analisarComIA, temIA } from './ia.js';
import { gerarDiagnostico } from './pdf.js';
import { pedirValor } from './views.js';

let atual = null, aba = 'avaliacao';
const dr = () => $('#drawer');

export function abrirLead(id, tab) {
  atual = id; if (tab) aba = tab;
  render();
  dr().classList.add('on'); dr().setAttribute('aria-hidden', 'false');
  $('#drawer-scrim').classList.add('on');
}
export function fecharLead() {
  atual = null;
  dr().classList.remove('on'); dr().setAttribute('aria-hidden', 'true');
  $('#drawer-scrim').classList.remove('on');
}
export const leadAberto = () => atual;
export function atualizarGaveta() {
  if (!atual) return;
  if (!getLead(atual)) { fecharLead(); return; }
  const a = document.activeElement;
  if (a && dr().contains(a) && a.matches('input,textarea,select')) return; // não atrapalha quem está digitando
  render();
}

const TABS = [['avaliacao', 'Avaliação', 'gauge'], ['analise', 'Análise', 'sparkles'], ['antesdepois', 'Antes e depois', 'smartphone'], ['mensagem', 'Mensagem', 'message-circle'], ['historico', 'Histórico', 'clock']];

function render() {
  const l = getLead(atual); if (!l) return;
  const pr = presenca(l);
  dr().innerHTML = `<div class="dr-h">
    <div class="row"><div style="flex:1;min-width:0"><h2>${esc(l.nome)}</h2><div class="muted small">${esc([l.categoria, l.endereco].filter(Boolean).join(' · '))}${l.reviews ? ` · ★ ${nota(l.rating)} (${l.reviews} avaliações)` : ''}</div></div>
    <button class="ghost" id="d-close" aria-label="Fechar">${icon('x')}</button></div>
    <div class="row wrap" style="margin-top:12px">
      <select id="d-status" style="width:auto">${STATUS.map(s => `<option value="${s.id}" ${l.status === s.id ? 'selected' : ''}>${s.nome}</option>`).join('')}</select>
      <span class="row small muted" title="Responsável">${avatar(l.responsavel || '?')} <select id="d-resp" style="width:auto;padding:5px 8px">${[...new Set([l.responsavel, me(), ...store.online].filter(Boolean))].map(n => `<option ${n === l.responsavel ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></span>
      <span class="spacer"></span>
      ${l.site ? `<button class="ghost sm" data-url="${esc(siteUrl(l.site))}">${icon('globe')} Site</button>` : ''}
      ${l.social ? `<button class="ghost sm" data-url="${esc(linkify(l.social))}">${icon('at-sign')} Rede</button>` : ''}
      <button class="ghost sm" data-url="${esc(l.maps || 'https://www.google.com/search?q=' + encodeURIComponent(l.nome + ' ' + (l.area || '')))}">${icon('map-pin')} Google</button>
      <button class="btn sm" id="d-pdf">${icon('file-text')} Diagnóstico PDF</button>
    </div>
    ${atrasado(l) ? `<div class="row small" style="margin-top:10px;color:var(--coral2)">${icon('bell')} Hora de retornar: mensagem enviada ${quando(l.statusEm)} sem resposta.<span class="spacer"></span><button class="ghost sm" id="d-adiar">Adiar 2 dias</button></div>` : ''}
  </div>
  <div class="dr-tabs draw-in">${TABS.map(([k, n, ic]) => `<button data-tab="${k}" class="${aba === k ? 'on' : ''}">${icon(ic)}${n}</button>`).join('')}</div>
  <div class="dr-b" id="d-body"></div>`;
  ({ avaliacao: tAvaliacao, analise: tAnalise, antesdepois: tAntesDepois, mensagem: tMensagem, historico: tHistorico })[aba](l, pr);

  $('#d-close').onclick = fecharLead;
  $$('[data-url]', dr()).forEach(b => b.onclick = () => window.radar.open(b.dataset.url));
  $$('[data-tab]', dr()).forEach(b => b.onclick = () => { aba = b.dataset.tab; render(); });
  $('#d-status').onchange = async e => {
    const st = e.target.value;
    mudarStatus(l, st);
    if (st === 'fechado' && !l.valor) { const v = await pedirValor(l); if (v != null) { l.valor = v; l.historico[l.historico.length - 1].txt = 'Fechou negócio de ' + brl(v); } }
    await saveLead(l); toast(`${l.nome} → ${statusNome(st)}`);
  };
  $('#d-resp').onchange = async e => { l.responsavel = e.target.value; hist(l, 'status', 'Responsável: ' + l.responsavel); await saveLead(l); };
  $('#d-pdf').onclick = async e => {
    const b = e.currentTarget; b.disabled = true;
    try { const r = await gerarDiagnostico(l); if (r && r.ok) { hist(l, 'pdf', 'Gerou diagnóstico em PDF'); await saveLead(l); toast('PDF salvo. Mande junto com a mensagem!'); } }
    catch (err) { toast(err.message, { err: true }); }
    b.disabled = false;
  };
  const ad = $('#d-adiar'); if (ad) ad.onclick = async () => { l.retornoEm = Date.now() + 2 * 86400000; hist(l, 'status', 'Adiou o retorno'); await saveLead(l); };
}

// ---------- Avaliação ----------
function tAvaliacao(l, pr) {
  const av = l.avaliacao, probs = problemasDo(l);
  const n = pr === 'site' && av && !av.semSite ? av.nota : null;
  const cor = n == null ? 'var(--coral)' : n < 4 ? 'var(--red)' : n < 6 ? 'var(--orange)' : n < 8 ? 'var(--yellow)' : 'var(--green)';
  const met = av && av.metricas;
  $('#d-body').innerHTML = `
  <div class="row" style="gap:18px;align-items:center;margin-bottom:16px">
    <div class="score-ring" style="--v:${n == null ? 100 : n * 10};--c:${cor}"><b>${n == null ? (pr === 'site' ? '?' : '–') : nota(n)}<small>${n == null ? (pr === 'site' ? 'avaliar' : pr === 'social' ? 'só rede' : 'sem site') : 'de 10'}</small></b></div>
    <div style="flex:1"><div style="font-size:15px;font-weight:500">${pr === 'none' ? 'Não tem site próprio' : pr === 'social' ? 'Só tem rede social' : !av ? 'Site ainda não avaliado' : av.down ? 'Site fora do ar' : n < 6 ? 'Site ruim no celular' : 'Site razoável'}</div>
      <div class="muted small" style="margin:4px 0 10px">${av && av.em ? 'Avaliado ' + quando(av.em) : 'Teste de celular do Google (PageSpeed).'}</div>
      <div class="row wrap">${pr === 'site' ? `<button class="coral sm" id="d-aval">${icon('refresh-cw')} ${av ? 'Reavaliar' : 'Avaliar agora'}</button>` : ''}
      ${pr === 'site' && av && !av.down ? `<button class="ghost sm" data-url="https://pagespeed.web.dev/analysis?url=${encodeURIComponent(siteUrl(l.site))}&form_factor=mobile">${icon('external-link')} Relatório do Google</button>` : ''}</div></div></div>
  ${met ? `<div class="metrics">
    <div class="metric"><div class="lb">Velocidade</div><div class="v">${met.velocidade ?? '–'}<span class="dim small">/100</span></div></div>
    <div class="metric"><div class="lb">Carrega em</div><div class="v">${met.lcp ? (met.lcp / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' s' : '–'}</div></div>
    <div class="metric"><div class="lb">Google (SEO)</div><div class="v">${met.seo ?? '–'}<span class="dim small">/100</span></div></div>
    <div class="metric"><div class="lb">Cadeado</div><div class="v">${met.https ? 'Sim' : 'Não'}</div></div>
    <div class="metric"><div class="lb">Celular</div><div class="v">${met.mobile == null ? '?' : met.mobile ? 'Ajusta' : 'Não ajusta'}</div></div>
    <div class="metric"><div class="lb">WhatsApp</div><div class="v">${met.whatsapp ? 'Tem' : 'Não achei'}</div></div></div>` : ''}
  <h2 style="margin:6px 0 10px">${probs.length ? 'Problemas encontrados' : 'Nenhum problema grave'}</h2>
  ${probs.map(c => `<div class="prob">${icon('alert-triangle')}<div><b>${esc(textoProblema(c, l))}</b><span>${esc(PROBLEMAS[c] ? PROBLEMAS[c].p : '')}</span></div></div>`).join('') || '<p class="muted">O site passou no teste. Talvez valha oferecer Instagram ou manutenção.</p>'}
  <div class="card" style="margin-top:16px;padding:14px"><div class="row"><div style="flex:1"><label>Site</label><input id="d-site" value="${esc(l.site || '')}" placeholder="Achou um site? Cole aqui"></div><div style="flex:1"><label>Instagram / rede</label><input id="d-social" value="${esc(l.social || '')}" placeholder="@perfil"></div></div>
  <div class="row" style="margin-top:10px"><div style="flex:1"><label>Telefone / WhatsApp</label><input id="d-tel" value="${esc(l.telefone || '')}"></div><button class="btn sm" id="d-salvar-dados" style="align-self:flex-end">${icon('check')} Salvar</button></div></div>
  <div class="row" style="margin-top:18px"><span class="spacer"></span><button class="ghost sm" id="d-del" style="color:var(--red)">${icon('trash-2')} Excluir do funil</button></div>`;
  $$('[data-url]', $('#d-body')).forEach(b => b.onclick = () => window.radar.open(b.dataset.url));
  const ba = $('#d-aval');
  if (ba) ba.onclick = async () => {
    ba.disabled = true; ba.innerHTML = `${icon('loader', 'spin-forever')} Avaliando (10 a 40 s)…`;
    try { await avaliarLead(l); toast(`${l.nome}: nota ${nota(l.avaliacao.nota)}`); }
    catch (e) { toast(e.message, { err: true }); }
    render();
  };
  $('#d-salvar-dados').onclick = async () => {
    const site = $('#d-site').value.trim(), mudouSite = site !== (l.site || '');
    l.site = site; l.social = $('#d-social').value.trim(); l.telefone = $('#d-tel').value.trim();
    if (mudouSite) { l.avaliacao = null; l.analise = null; }
    await saveLead(l); toast('Dados salvos.');
    if (mudouSite && site && store.settings.psiKey) { aba = 'avaliacao'; render(); $('#d-aval') && $('#d-aval').click(); } else render();
  };
  $('#d-del').onclick = () => {
    const d = modal(`<h3>Excluir ${esc(l.nome)}?</h3><p class="muted">Some do funil dos dois computadores, com histórico e prints.</p><div class="row"><span class="spacer"></span><button class="ghost" onclick="this.closest('dialog').close()">Cancelar</button><button class="coral" id="ok">Excluir</button></div>`);
    d.querySelector('#ok').onclick = async () => { d.close(); fecharLead(); await deleteLead(l.id); toast('Excluído.'); };
  };
}

// ---------- Análise crítica ----------
function tAnalise(l) {
  const an = l.analise || analiseRegras(l);
  $('#d-body').innerHTML = `
  <div class="verdict"><div class="k">Veredito</div><div style="font-size:15px;margin-top:4px">${esc(an.veredito)}</div></div>
  <h2 style="margin-bottom:6px">Situação</h2><p style="margin:0 0 16px;color:#d4d4d8">${esc(an.resumo)}</p>
  <h2 style="margin-bottom:8px">Argumentos para o dono</h2><ul class="args">${an.argumentos.map(a => `<li>${esc(a)}</li>`).join('')}</ul>
  <div class="row" style="margin-top:18px"><span class="dim small">${an.fonte === 'gemini' ? 'Feita com Gemini ' + quando(an.em) : 'Feita pelas regras do app'}</span><span class="spacer"></span>
  <button class="${temIA() ? 'coral' : 'btn'} sm" id="d-ia">${icon('sparkles')} ${an.fonte === 'gemini' ? 'Refazer com IA' : 'Analisar com IA'}</button></div>`;
  $('#d-ia').onclick = async e => {
    if (!temIA()) { toast('Coloque a chave do Gemini em Ajustes (grátis, sem cartão).', { err: true }); return; }
    const b = e.currentTarget; b.disabled = true; b.innerHTML = `${icon('loader', 'spin-forever')} Pensando…`;
    try { l.analise = await analisarComIA(l); if (l.analise.mensagem) l.mensagemIA = l.analise.mensagem; hist(l, 'analise', 'Fez a análise crítica com IA'); await saveLead(l); toast('Análise pronta. A mensagem do WhatsApp também foi personalizada.', { icon: 'sparkles' }); }
    catch (err) { toast(err.message, { err: true }); }
    render();
  };
}

// ---------- Antes e depois ----------
async function tAntesDepois(l, pr) {
  const body = $('#d-body');
  body.innerHTML = `<div class="empty">${icon('loader', 'spin-forever')}</div>`;
  const [antes, depois] = await Promise.all([getPrint(l.id + ':antes'), getPrint(l.id + ':depois')]);
  if (atual !== l.id || aba !== 'antesdepois') return;
  body.innerHTML = `
  ${antes && depois ? `<div class="compare" id="cmp"><img src="${antes}" alt="Antes"><img class="after" src="${depois}" alt="Depois"><div class="handle"></div><span class="lbl a">HOJE</span><span class="lbl b">PRÉVIA</span></div><p class="dim small" style="text-align:center">Arraste para comparar. As duas imagens vão no PDF.</p>`
  : `<div class="phones"><div class="phone">${antes ? `<img src="${antes}" alt="">` : `<div>${pr === 'site' ? 'Avalie o site para tirar o print' : 'Sem site hoje'}</div>`}</div><div class="phone">${depois ? `<img src="${depois}" alt="">` : '<div>Cole o link da sua prévia<br>e clique em Capturar</div>'}</div></div>`}
  <div class="card" style="margin-top:16px;padding:14px">
    <label>Link da prévia (o site que você fez para eles, ex.: Netlify)</label>
    <div class="row"><input id="d-previa" value="${esc(l.previa || '')}" placeholder="https://nome-previa.netlify.app"><button class="coral sm" id="d-cap">${icon('camera')} Capturar</button></div>
    <div class="row wrap" style="margin-top:10px">${pr === 'site' ? `<button class="btn sm" id="d-cap-antes">${icon('refresh-cw')} Novo print do site atual</button>` : ''}<label class="btn sm" style="margin:0">${icon('upload')} Usar imagem do PC<input type="file" accept="image/*" id="d-up" hidden></label></div>
  </div>`;
  const cmp = $('#cmp');
  if (cmp) {
    const mv = e => { const r = cmp.getBoundingClientRect(); cmp.style.setProperty('--x', Math.max(0, Math.min(100, (e.clientX - r.left) / r.width * 100)) + '%'); };
    cmp.onpointerdown = e => { cmp.setPointerCapture(e.pointerId); mv(e); cmp.onpointermove = mv; };
    cmp.onpointerup = () => cmp.onpointermove = null;
  }
  const cap = async (url, tipo, btn) => {
    btn.disabled = true; const old = btn.innerHTML; btn.innerHTML = `${icon('loader', 'spin-forever')} Abrindo o site…`;
    const r = await window.radar.capture(url);
    if (r.ok) { await setPrint(l.id + ':' + tipo, r.data); toast('Print salvo.'); tAntesDepois(l, pr); }
    else { toast(r.error, { err: true }); btn.disabled = false; btn.innerHTML = old; }
  };
  $('#d-cap').onclick = async e => {
    const u = $('#d-previa').value.trim(); if (!u) { toast('Cole o link da prévia.', { err: true }); return; }
    if (u !== l.previa) { l.previa = u; hist(l, 'status', 'Adicionou link da prévia'); await saveLead(l); }
    cap(u, 'depois', e.currentTarget);
  };
  const ca = $('#d-cap-antes'); if (ca) ca.onclick = e => cap(l.site, 'antes', e.currentTarget);
  $('#d-up').onchange = e => {
    const f = e.target.files[0]; if (!f) return;
    const img = new Image(); img.onload = async () => {
      const c = document.createElement('canvas'), w = 390, h = Math.min(844, Math.round(img.height * w / img.width));
      c.width = w; c.height = 844; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, 844); g.drawImage(img, 0, 0, w, Math.round(img.height * w / img.width));
      URL.revokeObjectURL(img.src);
      const d = modal(`<h3>Essa imagem é de qual lado?</h3><div class="row" style="margin-top:14px"><button class="btn" data-t="antes">Hoje (antes)</button><button class="coral" data-t="depois">Prévia (depois)</button></div>`);
      d.onclick = async ev => { const b = ev.target.closest('[data-t]'); if (!b) return; d.close(); await setPrint(l.id + ':' + b.dataset.t, c.toDataURL('image/jpeg', .75)); tAntesDepois(l, pr); };
    };
    img.src = URL.createObjectURL(f);
  };
}

// ---------- Mensagem (WhatsApp Web) ----------
const fixo = t => { const d = waNumber(t).replace(/^55/, ''); return d.length === 10 && /^[1-9]{2}[2-5]/.test(d); };
export function montarMensagem(l) {
  const base = l.mensagemIA || getConfig('msgPadrao', MSG_PADRAO);
  const probs = problemasDo(l);
  const p1 = probs.length ? textoProblema(probs[0], l).replace(/ \(confira\)$/, '').toLowerCase() : 'dá para melhorar a forma como vocês aparecem no Google';
  return base.replaceAll('{empresa}', l.nome).replaceAll('{meu_nome}', me()).replaceAll('{problema}', p1)
    .replaceAll('{nota}', l.avaliacao && l.avaliacao.nota != null ? nota(l.avaliacao.nota) : '—').replaceAll('{link_previa}', l.previa || '');
}
function tMensagem(l) {
  const num = l.whats || waNumber(l.telefone);
  $('#d-body').innerHTML = `
  <div class="field"><label>Número do WhatsApp (com DDD)</label><input id="d-num" value="${esc(l.whats || l.telefone || '')}" placeholder="(82) 99999-9999">
  <div class="small" style="margin-top:4px;color:${num ? 'var(--tx3)' : 'var(--orange)'}">${num ? 'Vai abrir: +' + num : 'Número não reconhecido. Confira o DDD.'}${fixo(l.whats || l.telefone) ? ' · Parece telefone fixo: confira se tem WhatsApp.' : ''}</div></div>
  <div class="field"><label>Mensagem ${l.mensagemIA ? '<span class="chip coral">' + icon('sparkles') + ' personalizada pela IA</span>' : ''}</label><textarea id="d-msg" rows="8">${esc(montarMensagem(l))}</textarea>
  <div class="dim small" style="margin-top:4px">Edite à vontade antes de enviar. O WhatsApp Web abre com o texto pronto; você só aperta Enviar lá.</div></div>
  <div class="row wrap"><button class="wa" id="d-wa">${icon('send')} Abrir no WhatsApp Web</button><button class="btn" id="d-copy">${icon('copy')} Copiar</button>
  <span class="spacer"></span>${l.mensagemIA ? `<button class="ghost sm" id="d-padrao">${icon('undo-2')} Usar mensagem padrão</button>` : `<button class="ghost sm" id="d-ia2">${icon('wand-2')} Personalizar com IA</button>`}</div>
  <p class="dim small" style="margin-top:16px">Dica: gere o Diagnóstico em PDF (botão lá em cima) e mande logo depois da mensagem. Ao abrir o WhatsApp, o negócio vai para "Mensagem enviada" e o app te lembra de retornar em ${getConfig('diasRetorno', 3)} dias.</p>`;
  $('#d-num').onchange = async e => { l.whats = waNumber(e.target.value); await saveLead(l); tMensagem(l); };
  $('#d-copy').onclick = () => { navigator.clipboard.writeText($('#d-msg').value); toast('Mensagem copiada.'); };
  $('#d-wa').onclick = async () => {
    const n = waNumber($('#d-num').value); if (!n) { toast('Confira o número do WhatsApp.', { err: true }); return; }
    window.radar.open(`https://web.whatsapp.com/send?phone=${n}&text=${encodeURIComponent($('#d-msg').value)}`);
    const antes = JSON.parse(JSON.stringify(l));
    l.ultimaMsg = $('#d-msg').value;
    if (!['mensagem', 'respondeu', 'fechado'].includes(l.status)) mudarStatus(l, 'mensagem');
    else { l.retornoEm = Date.now() + (Number(getConfig('diasRetorno', 3)) || 3) * 86400000; hist(l, 'mensagem', 'Mandou nova mensagem'); }
    l.whats = n;
    await saveLead(l);
    toast('WhatsApp Web aberto. Marcado como "Mensagem enviada".', { undo: () => saveLead(antes) });
  };
  const p = $('#d-padrao'); if (p) p.onclick = async () => { l.mensagemIA = ''; await saveLead(l); tMensagem(l); };
  const i2 = $('#d-ia2'); if (i2) i2.onclick = () => { aba = 'analise'; render(); $('#d-ia').click(); };
}

// ---------- Histórico e observações ----------
function tHistorico(l) {
  $('#d-body').innerHTML = `
  <div class="field"><label>Observações da dupla</label><textarea id="d-obs" rows="4" placeholder="Ex.: dono se chama João, prefere falar à tarde…">${esc(l.obs || '')}</textarea></div>
  <div class="row" style="margin-bottom:18px"><div class="field" style="margin:0;width:200px"><label>Valor do negócio (R$)</label><input id="d-valor" type="number" value="${esc(l.valor || '')}"></div>
  <div class="field" style="margin:0;width:200px"><label>Lembrar de retornar em</label><input id="d-ret" type="date" value="${l.retornoEm ? new Date(l.retornoEm - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10) : ''}"></div>
  <span class="spacer"></span><button class="btn sm" id="d-obs-ok" style="align-self:flex-end">${icon('check')} Salvar</button></div>
  <h2 style="margin-bottom:8px">Histórico</h2>
  <div class="list">${(l.historico || []).slice().reverse().map(h => `<div class="li" style="cursor:default">${avatar(h.quem)}<div style="flex:1"><div class="t1" style="font-weight:400">${esc(h.txt || h.tipo)}</div><div class="t2">${esc(h.quem)} · ${new Date(h.em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</div></div></div>`).join('')}</div>`;
  $('#d-obs-ok').onclick = async () => {
    l.obs = $('#d-obs').value; l.valor = Number($('#d-valor').value) || l.valor || null;
    const r = $('#d-ret').value; l.retornoEm = r ? new Date(r + 'T09:00').getTime() : null;
    await saveLead(l); toast('Salvo.'); render();
  };
}
