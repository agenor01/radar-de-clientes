// Atualizações: procura versão nova no GitHub, baixa e mostra o painel para reiniciar.
import { VERSAO, NOTAS } from './versao.js';
import { toast, popup as abrirPopup, esc, icon } from './util.js';
import { minhaFoto } from './store.js';
import { trocarFoto } from './equipe.js';

const FONTE = 'https://raw.githubusercontent.com/agenor01/radar-de-clientes/main/app/versao.json';
const INSTALADOR = 'https://github.com/agenor01/radar-de-clientes/releases/latest/download/Orluva-Instalador.exe';
const PROGRAMA = 3;                 // programa (main.js) que as telas novas aproveitam por inteiro
const PROCURAR = 1800000;           // a cada 30 min com o app aberto
const LEMBRAR = 4 * 3600000;        // quem clicou em "Depois" é lembrado depois de 4 h
export { VERSAO };
export const programaAntigo = () => (window.radar.casca || (window.radar.cofre ? 2 : 1)) < PROGRAMA; // o instalador da versão 9 saiu sem o número, mas já é o novo

async function lerRemoto() {
  const r = await fetch(FONTE + '?t=' + Date.now(), { cache: 'no-store' });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}

// ---------- pop-up ----------
let ultimaTecla = 0, mostrada = '', mostradaEm = 0, espera = null, baixada = 0;
document.addEventListener('keydown', () => { ultimaTecla = Date.now(); }, true);

// Uma novidade por linha.
const lista = notas => { const n = String(notas).split('\n').map(x => x.trim()).filter(Boolean); return n.length > 1 ? `<ul>${n.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : `<p>${esc(notas)}</p>`; };
function popup(titulo, texto, notas, botao, acao) {
  const d = abrirPopup(`<h3 id="upd-t">${esc(titulo)}</h3><p class="muted" style="margin:0 0 14px">${esc(texto)}</p>
    ${notas ? `<p class="tit">O que mudou</p>${lista(notas)}` : ''}
    <div class="row"><span class="spacer"></span><button type="button" class="ghost" id="upd-depois">Depois</button><button type="button" class="pri" id="upd-agora">${icon('download')} ${esc(botao)}</button></div>`);
  d.setAttribute('aria-labelledby', 'upd-t');
  d.querySelector('#upd-depois').onclick = () => d.close();
  d.querySelector('#upd-agora').onclick = e => { e.currentTarget.disabled = true; acao(d); };
}
// Depois de atualizar: o que chegou. A foto é novidade da versão 12, então quem vem de antes dela já pode colocar.
function popupNovidades(antes) {
  const convida = antes < 12 && !minhaFoto();
  const d = abrirPopup(`<h3 id="nov-t">Orluva atualizada para a versão ${VERSAO}</h3>${NOTAS ? `<p class="tit">O que mudou</p>${lista(NOTAS)}` : ''}
    <div class="row"><span class="spacer"></span>${convida ? `<button type="button" class="ghost" data-fechar>Agora não</button><button type="button" class="pri" id="nov-foto">${icon('camera')} Colocar minha foto</button>` : '<button type="button" class="pri" data-fechar>Entendi</button>'}</div>`);
  d.setAttribute('aria-labelledby', 'nov-t');
  if (convida) d.querySelector('#nov-foto').onclick = trocarFoto;
}
export const popupPrograma = notas => popup('Tem um programa novo da Orluva', 'Esta parte precisa do instalador novo. Baixe, abra e instale por cima: seus clientes e ajustes continuam.', notas, 'Baixar instalador', d => { window.radar.open(INSTALADOR); d.close(); });
const popupPronta = (versao, notas) => popup('Atualização pronta', `A versão ${versao} já foi baixada. O app fecha e abre sozinho em alguns segundos, e seus dados continuam iguais.`, notas, 'Atualizar agora', () => window.radar.reiniciar());
// O programa v1.1 só baixa ao abrir: reiniciar faz ele baixar, e aí vem o aviso de pronta.
const popupReabrir = (versao, notas) => popup('Saiu uma atualização', `Reinicie para o app baixar a versão ${versao}. Ele avisa quando estiver pronta, e seus dados continuam iguais.`, notas, 'Atualizar agora', () => window.radar.reiniciar());

// tipo: 'pronta' (já baixada), 'casca' (precisa do instalador) ou 'reabrir'.
// Só aparece quando a pessoa não está digitando nem com outra janela aberta.
function avisar(versao, notas, tipo, agora = false) {
  if (tipo === 'pronta') baixada = versao; else if (tipo === 'reabrir' && baixada === versao) tipo = 'pronta';
  if (!agora && mostrada === versao + tipo && Date.now() - mostradaEm < LEMBRAR) return;
  clearTimeout(espera);
  if (document.querySelector('dialog[open]') || (!agora && Date.now() - ultimaTecla < 5000)) { espera = setTimeout(() => avisar(versao, notas, tipo, agora), 1500); return; }
  mostrada = versao + tipo; mostradaEm = Date.now();
  if (tipo === 'casca') popupPrograma(notas); else (tipo === 'reabrir' ? popupReabrir : popupPronta)(versao, notas);
}

// ---------- procurar ----------
let manual = false;
async function procurar() {
  const remoto = await lerRemoto();
  if (!remoto.versao || remoto.versao <= VERSAO) return 'em-dia';
  if (!window.radar.verificarAtualizacao) { avisar(remoto.versao, remoto.notas, 'reabrir', manual); return 'reabrir'; }
  const st = await window.radar.verificarAtualizacao();
  // 'baixada' e 'casca' avisam por onAtualizacao; nos outros casos a versão já estava no PC.
  if (st === 'em-dia' || st === 'pronta') avisar(remoto.versao, remoto.notas, 'pronta', manual);
  return st;
}
export async function procurarAtualizacao() {
  manual = true;
  try {
    const st = await procurar();
    if (st === 'em-dia' && !document.querySelector('dialog[open]')) toast(`Você já está na versão mais nova (${VERSAO}).`);
    if (st === 'ocupado') toast('A atualização já está sendo baixada. O aviso aparece em instantes.', { icon: 'download' });
    if (st === 'erro') toast('Não consegui baixar a atualização agora. Tente de novo.', { err: true });
    return st;
  } catch { toast('Não consegui procurar atualizações. Confira a internet.', { err: true }); return 'erro'; }
  finally { manual = false; }
}
export function vigiarAtualizacoes() {
  window.radar.onAtualizacao(u => avisar(u.versao || 0, u.notas, u.tipo, manual));
  const quieto = () => procurar().catch(() => {}); // sem internet: tenta na próxima
  if (window.radar.verificarAtualizacao) quieto(); // o v1.1 já procura sozinho ao abrir
  setInterval(quieto, PROCURAR);
  const antes = Number(localStorage.getItem('radar-versao'));
  if (antes && antes < VERSAO) popupNovidades(antes);
  localStorage.setItem('radar-versao', VERSAO);
}
