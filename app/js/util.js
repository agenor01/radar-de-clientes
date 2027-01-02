import ICONS from '../vendor/icons.js';

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
export const sleep = ms => new Promise(r => setTimeout(r, ms));
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// ---------- eventos simples ----------
const bus = new EventTarget();
export const emit = (n, d) => bus.dispatchEvent(new CustomEvent(n, { detail: d }));
export const on = (n, f) => bus.addEventListener(n, e => f(e.detail));

// ---------- ícones animados ----------
// Cada ícone desenha o traço ao aparecer e tem um movimento próprio no hover (data-anim).
const ANIM = {
  search: 'wiggle', bell: 'ring', 'map-pin': 'bounce', map: 'unfold', target: 'pulse', settings: 'spin', 'columns-3': 'slide',
  'layout-dashboard': 'pop', 'message-circle': 'pop', send: 'fly', 'file-text': 'draw', sparkles: 'twinkle', 'refresh-cw': 'spin',
  trophy: 'bounce', radar: 'spin', 'trending-up': 'draw', camera: 'pop', 'wand-2': 'wiggle', plus: 'spin', gauge: 'draw',
  'calendar-clock': 'ring', clock: 'spin', 'external-link': 'fly', download: 'drop', upload: 'lift', cloud: 'float', 'trash-2': 'wiggle',
  'arrow-right': 'nudge', 'chevron-right': 'nudge', users: 'pop', 'user-plus': 'pop', zap: 'twinkle', eye: 'blink', copy: 'pop'
};
export function icon(name, cls = '') {
  const node = ICONS[name];
  if (!node) return '';
  const inner = node.map(([tag, at]) => `<${tag} ${Object.entries(at).map(([k, v]) => `${k}="${esc(v)}"`).join(' ')} pathLength="1"/>`).join('');
  return `<svg class="ic ${cls}" data-anim="${ANIM[name] || 'pop'}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
}
// Liga a animação de hover no elemento pai (botão, item de menu) para o ícone dentro dele.
document.addEventListener('pointerover', e => {
  const host = e.target.closest && e.target.closest('button, a, .nav-item, .card-link, [data-hover-icon]');
  if (!host || host.contains(e.relatedTarget)) return;
  for (const svg of host.querySelectorAll('svg.ic')) { svg.classList.remove('hov'); void svg.getBoundingClientRect(); svg.classList.add('hov'); }
});
document.addEventListener('animationend', e => { if (e.target.classList && e.target.classList.contains('hov') && e.animationName.startsWith('ic-')) e.target.classList.remove('hov'); });

// ---------- avisos ----------
// Uma faixa no pé da tela, sem cobrir nada: diz o que aconteceu e oferece desfazer. O aviso novo troca o anterior.
export function toast(msg, opts = {}) {
  const t = document.createElement('div');
  t.className = 'toast' + (opts.err ? ' err' : '');
  t.innerHTML = `${icon(opts.err ? 'alert-triangle' : (opts.icon || 'check'))}<span>${esc(msg)}</span>${opts.undo ? '<button class="btn sm">Desfazer</button>' : ''}${opts.acao ? `<button class="btn sm">${esc(opts.acao[0])}</button>` : ''}`;
  if (opts.undo) t.querySelector('button').onclick = () => { opts.undo(); t.remove(); };
  if (opts.acao) t.querySelector('button').onclick = () => { opts.acao[1](); t.remove(); };
  $('#toasts').replaceChildren(t);
  const ms = opts.ms || (opts.undo ? 8000 : 5000);
  setTimeout(() => t.classList.add('out'), ms);
  setTimeout(() => t.remove(), ms + 400);
}

// ---------- marcador que desliza até o item ativo ----------
// "chave" guarda o último lugar: telas que se redesenham continuam o movimento em vez de recomeçar.
const lugares = {};
export function deslizar(el, chave) {
  const b = el && el.querySelector(':scope>.active,:scope>.on'); if (!b) return;
  let m = el.querySelector(':scope>.marca');
  const por = o => { for (const k in o) m.style.setProperty('--' + k, o[k] + 'px'); };
  el.classList.add('desliza');
  if (!m) { m = document.createElement('span'); m.className = 'marca'; el.prepend(m); m.style.transition = 'none'; if (lugares[chave]) { por(lugares[chave]); m.getBoundingClientRect(); m.style.transition = ''; } else requestAnimationFrame(() => { m.style.transition = ''; }); }
  por(lugares[chave] = { x: b.offsetLeft, y: b.offsetTop, w: b.offsetWidth, h: b.offsetHeight });
}

// ---------- formatos ----------
export const brl = n => (Number(n) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
export const nota = n => n == null ? '–' : Number(n).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
export function quando(ts) {
  if (!ts) return '';
  const d = (Date.now() - ts) / 1000;
  if (d < 60) return 'agora';
  if (d < 3600) return `há ${Math.floor(d / 60)} min`;
  if (d < 86400) return `há ${Math.floor(d / 3600)} h`;
  if (d < 86400 * 2) return 'ontem';
  if (d < 86400 * 30) return `há ${Math.floor(d / 86400)} dias`;
  return new Date(ts).toLocaleDateString('pt-BR');
}
export const dataBR = ts => new Date(ts).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
export const inicioMes = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1).getTime(); };

export function waNumber(p) {
  let d = String(p || '').replace(/\D/g, '');
  if (!d) return '';
  d = d.replace(/^0+/, '');
  if (d.startsWith('55') && d.length >= 12) return d;
  if (d.length === 10 || d.length === 11) return '55' + d;
  return '';
}
export const linkify = u => !u ? '' : /^https?:\/\//i.test(u) ? u : u.startsWith('@') ? 'https://instagram.com/' + u.slice(1) : 'https://' + u;

// ---------- painel lateral e pop-up ----------
// O painel abre ao lado e o pop-up no meio. Nenhum trava a tela: dá para continuar usando o app.
export const popup = (html, op) => painelLateral(html, { ...op, cls: 'popup' });
export function painelLateral(html, { onClose, cls = 'painel' } = {}) {
  document.querySelector('dialog[open]')?.close();
  const d = document.createElement('dialog');
  d.className = cls;
  d.innerHTML = html;
  document.body.append(d);
  const esc = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); d.close(); } };
  document.addEventListener('keydown', esc, true);
  d.addEventListener('close', () => { document.removeEventListener('keydown', esc, true); d.remove(); onClose && onClose(); });
  d.querySelectorAll('[data-fechar]').forEach(b => { b.onclick = () => d.close(); });
  d.show();
  return d;
}
