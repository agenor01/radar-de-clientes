// Regras do funil, histórico, retornos e metas.
import { store, saveLead, me, setPrint, getConfig, fotoDe } from './store.js';
import { avaliarSite, analiseRegras, presenca, oportunidade } from './avaliar.js';
import { inicioMes } from './util.js';
import { registrar } from './github.js';

export const STATUS = [
  { id: 'achado', nome: 'Achado', cor: '#5f6a85' },
  { id: 'avaliado', nome: 'Avaliado', cor: '#8993ac' },
  { id: 'mensagem', nome: 'Mensagem enviada', cor: '#c5cad6' },
  { id: 'respondeu', nome: 'Respondeu', cor: '#f4f5f8' },
  { id: 'fechado', nome: 'Fechado', cor: '#5d7cf5' },
  { id: 'perdido', nome: 'Perdido', cor: '#39425c' }
];
export const statusNome = id => (STATUS.find(s => s.id === id) || STATUS[0]).nome;
export const statusCor = id => (STATUS.find(s => s.id === id) || STATUS[0]).cor;
const DIA = 86400000;

export const leadsArr = () => [...store.leads.values()];
export const getLead = id => store.leads.get(id);

export function novoLead(r) {
  const l = { ...r, status: 'achado', criadoEm: Date.now(), criadoPor: me(), responsavel: me(), historico: [] };
  hist(l, 'criou', 'Adicionou ao funil');
  return l;
}
export function hist(l, tipo, txt) {
  const e = { em: Date.now(), quem: me(), tipo, txt };
  (l.historico ||= []).push(e);
  registrar(l, tipo, txt, e.em, e.quem);
  if (l.historico.length > 60) l.historico = l.historico.slice(-60);
}

export function mudarStatus(l, st) {
  if (l.status === st) return l;
  const antes = l.status;
  l.status = st; l.statusEm = Date.now();
  if (st === 'mensagem') { l.retornoEm = Date.now() + (Number(getConfig('diasRetorno', 3)) || 3) * DIA; hist(l, 'mensagem', 'Mensagem enviada'); }
  else if (st === 'fechado') { l.fechadoEm = Date.now(); l.retornoEm = null; hist(l, 'fechou', 'Fechou negócio' + (l.valor ? ' de R$ ' + l.valor : '')); }
  else { if (st !== 'respondeu') l.retornoEm = null; hist(l, 'status', `${statusNome(antes)} → ${statusNome(st)}`); }
  return l;
}

export const atrasado = l => !!l.retornoEm && l.retornoEm <= Date.now() && (l.status === 'mensagem' || l.status === 'respondeu');
export const retornos = () => leadsArr().filter(atrasado).sort((a, b) => a.retornoEm - b.retornoEm);
export const siteRuim = l => presenca(l) === 'site' && l.avaliacao && (l.avaliacao.down || l.avaliacao.nota < 6);
export { oportunidade, presenca };

// Avalia um lead: PageSpeed (se tiver site), print "antes" e análise por regras.
export async function avaliarLead(l, signal) {
  if (presenca(l) === 'site') {
    const res = await avaliarSite(l.site, signal);
    const { shot, ...av } = res;
    l.avaliacao = { ...av, em: Date.now() };
    if (shot) await setPrint(l.id + ':antes', shot).catch(() => {});
    hist(l, 'avaliou', l.avaliacao.down ? 'Site fora do ar' : `Nota ${String(l.avaliacao.nota).replace('.', ',')}`);
  } else {
    l.avaliacao = { semSite: true, em: Date.now() };
    hist(l, 'avaliou', presenca(l) === 'social' ? 'Só rede social' : 'Sem site');
  }
  if (!l.analise || l.analise.fonte === 'regras') l.analise = analiseRegras(l);
  if (l.status === 'achado') { l.status = 'avaliado'; l.statusEm = Date.now(); }
  await saveLead(l);
  // Print melhor, tirado pelo próprio app (não trava a avaliação).
  if (presenca(l) === 'site' && !l.avaliacao.down) window.radar.capture(l.site).then(r => { if (r.ok) setPrint(l.id + ':antes', r.data); }).catch(() => {});
  return l;
}

// ---------- metas e placar ----------
export function eventosDoMes() {
  const ini = inicioMes(), ev = [];
  for (const l of store.leads.values()) for (const h of l.historico || []) if (h.em >= ini) ev.push({ ...h, lead: l });
  return ev;
}
export function placar() {
  const ev = eventosDoMes(), pessoas = {};
  const p = n => (pessoas[n] ||= { nome: n, avaliados: 0, mensagens: 0, fechados: 0, faturamento: 0 });
  const avaliadosVistos = new Set();
  for (const e of ev) {
    if (e.tipo === 'avaliou' && !avaliadosVistos.has(e.lead.id)) { avaliadosVistos.add(e.lead.id); p(e.quem).avaliados++; }
    if (e.tipo === 'mensagem') p(e.quem).mensagens++;
    if (e.tipo === 'fechou') { p(e.quem).fechados++; p(e.quem).faturamento += Number(e.lead.valor) || 0; }
  }
  const time = Object.values(pessoas).reduce((t, x) => ({ avaliados: t.avaliados + x.avaliados, mensagens: t.mensagens + x.mensagens, fechados: t.fechados + x.fechados, faturamento: t.faturamento + x.faturamento }), { avaliados: 0, mensagens: 0, fechados: 0, faturamento: 0 });
  return { pessoas: Object.values(pessoas).sort((a, b) => b.fechados - a.fechados || b.mensagens - a.mensagens || b.avaliados - a.avaliados), time };
}
export const METAS_PADRAO = { avaliados: 40, mensagens: 20, fechados: 3, faturamento: 2000 };

// Série diária dos últimos N dias (para o gráfico do painel).
export function serie(dias = 30) {
  const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
  const ini = hoje.getTime() - (dias - 1) * DIA;
  const a = Array(dias).fill(0), m = Array(dias).fill(0);
  for (const l of store.leads.values()) for (const h of l.historico || []) {
    if (h.em < ini) continue;
    const i = Math.floor((h.em - ini) / DIA);
    if (i < 0 || i >= dias) continue;
    if (h.tipo === 'avaliou') a[i]++; else if (h.tipo === 'mensagem') m[i]++;
  }
  return { ini, a, m };
}

// Foto da pessoa, ou as iniciais se ela ainda não colocou uma.
export function avatar(nome, cls = '') {
  const foto = fotoDe(nome);
  const ini = String(nome).trim().split(/\s+/).map(s => s[0]).slice(0, 2).join('').toUpperCase();
  return `<span class="avatar ${cls}" role="img" aria-label="${String(nome).replace(/["<>&]/g, '')}">${foto ? `<img src="${foto}" alt="">` : ini}</span>`;
}

// Mensagem padrão com variáveis.
export const MSG_PADRAO = 'Oi, tudo bem? Aqui é {meu_nome}. Encontrei {empresa} no Google e fiz uma avaliação rápida da presença online de vocês: {problema}. Montei uma ideia de como poderia ficar um site simples, rápido e com botão de WhatsApp. Posso te mostrar? Leva 2 minutos.';
