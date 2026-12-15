// Registro das operações em issues de um repositório PRIVADO do GitHub.
// Uma issue por negócio (cada operação vira um comentário) e uma issue por busca.
// Repo e token ficam na config da dupla, então o PC do amigo registra no mesmo lugar.
import { store, saveLead, getConfig, me } from './store.js';
import { presenca, problemasDo, textoProblema } from './avaliar.js';
import { toast } from './util.js';

const API = 'https://api.github.com/';
const STATUS = { achado: 'Achado', avaliado: 'Avaliado', mensagem: 'Mensagem enviada', respondeu: 'Respondeu', fechado: 'Fechado', perdido: 'Perdido' };
const cfg = () => ({ repo: getConfig('ghRepo', ''), token: getConfig('ghToken', '') });
export const githubAtivo = () => { const c = cfg(); return !!(c.repo && c.token) && !desligado; };

let desligado = false, avisou = false;
let fila = Promise.resolve();
const espera = ms => new Promise(r => setTimeout(r, ms));
const quandoTxt = (t = Date.now()) => new Date(t).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
const md = s => String(s ?? '').replace(/([\\`*_[\]<>|])/g, '\\$1');
const notaTxt = n => n == null ? '–' : String(n).replace('.', ',');

async function gh(caminho, metodo = 'GET', corpo, c = cfg()) {
  const r = await fetch(API + caminho, {
    method: metodo,
    headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + c.token, 'X-GitHub-Api-Version': '2022-11-28', ...(corpo ? { 'Content-Type': 'application/json' } : {}) },
    body: corpo ? JSON.stringify(corpo) : undefined
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j.message || 'HTTP ' + r.status); e.status = r.status; throw e; }
  return j;
}

function enfileirar(fn) {
  if (!githubAtivo()) return;
  fila = fila.then(async () => {
    for (let t = 0; t < 3; t++) {
      try { await fn(); await espera(700); return; }
      catch (e) {
        if (e.status === 401 || e.status === 404 || e.status === 410) { desligado = true; toast('Registro no GitHub parou: ' + (e.status === 401 ? 'token inválido ou vencido.' : 'repositório não encontrado ou sem permissão.') + ' Confira em Ajustes.', { err: true }); return; }
        if (t === 2) { if (!avisou) { avisou = true; toast('Não consegui registrar no GitHub: ' + e.message, { err: true }); } return; }
        await espera(e.status === 403 || e.status === 429 ? 60000 : 3000);
      }
    }
  });
}

function corpoNegocio(l) {
  const linhas = [
    `**${md(l.nome)}**`, '',
    l.categoria && `- Tipo: ${md(l.categoria)}`,
    l.endereco && `- Endereço: ${md(l.endereco)}`,
    l.telefone && `- Telefone: ${md(l.telefone)}`,
    l.site && `- Site: ${l.site}`,
    l.maps && `- Google Maps: ${l.maps}`,
    l.reviews && `- Avaliações no Google: ${notaTxt(l.rating)} (${l.reviews})`,
    `- Presença: ${{ none: 'sem site', social: 'só rede social', site: 'tem site' }[presenca(l)] || '–'}`,
    `- Adicionado por ${md(l.criadoPor || me())} em ${quandoTxt(l.criadoEm)}`,
    '', '_Registro automático do Radar de Clientes. Cada operação aparece nos comentários._'
  ];
  return linhas.filter(x => x !== undefined && x !== null && x !== false && x !== 0).join('\n');
}

function detalhe(l, tipo) {
  if (tipo === 'avaliou') {
    const a = l.avaliacao || {}, probs = problemasDo(l);
    const cab = a.semSite ? '' : a.down ? '**Site fora do ar.**' : `**Nota ${notaTxt(a.nota)} de 10**`;
    return [cab, probs.length ? 'Problemas:\n' + probs.map(c => `- ${md(textoProblema(c, l))}`).join('\n') : ''].filter(Boolean).join('\n\n');
  }
  if (tipo === 'analise') {
    const an = l.analise || {};
    return [`**Veredito:** ${md(an.veredito)}`, md(an.resumo), (an.argumentos || []).length ? 'Argumentos:\n' + an.argumentos.map(a => `- ${md(a)}`).join('\n') : '', an.mensagem ? '**Mensagem sugerida:**\n> ' + String(an.mensagem).replace(/\n/g, '\n> ') : ''].filter(Boolean).join('\n\n');
  }
  if (tipo === 'mensagem' && l.ultimaMsg) return '**Mensagem:**\n> ' + md(l.ultimaMsg).replace(/\n/g, '\n> ');
  return '';
}

const rotulos = l => ['negócio', 'status: ' + (STATUS[l.status] || 'Achado')];

async function garantirIssue(l) {
  if (l.issue) return l.issue;
  const { repo } = cfg();
  const j = await gh(`repos/${repo}/issues`, 'POST', { title: `${l.nome}${l.categoria ? ' · ' + l.categoria : ''}`, body: corpoNegocio(l), labels: rotulos(l) });
  const atual = store.leads.get(l.id) || l;
  atual.issue = j.number; l.issue = j.number;
  await saveLead(atual).catch(() => {});
  return j.number;
}

// Chamado pelo histórico de cada negócio (leads.js → hist).
export function registrar(lead, tipo, txt, em = Date.now(), quem = me()) {
  if (!githubAtivo()) return;
  const id = lead.id;
  enfileirar(async () => {
    const l = store.leads.get(id) || lead;
    if (!l.nome) return;
    const { repo } = cfg();
    const n = await garantirIssue(l);
    if (tipo === 'criou') return; // a própria issue já registra a entrada no funil
    const corpo = `**${md(quem)}** · ${quandoTxt(em)}\n\n${md(txt)}` + (detalhe(l, tipo) ? '\n\n' + detalhe(l, tipo) : '');
    await gh(`repos/${repo}/issues/${n}/comments`, 'POST', { body: corpo });
    if (['status', 'mensagem', 'fechou', 'avaliou'].includes(tipo)) {
      const fechada = l.status === 'fechado' || l.status === 'perdido';
      await gh(`repos/${repo}/issues/${n}`, 'PATCH', { labels: rotulos(l), state: fechada ? 'closed' : 'open', ...(fechada ? { state_reason: l.status === 'fechado' ? 'completed' : 'not_planned' } : {}) });
    }
  });
}

// Uma issue por busca, com a lista do que apareceu.
export function registrarBusca(termo, lugar, fonte, resultados) {
  if (!githubAtivo()) return;
  const quem = me(), em = Date.now();
  enfileirar(async () => {
    const { repo } = cfg();
    const sem = resultados.filter(r => presenca(r) === 'none').length, social = resultados.filter(r => presenca(r) === 'social').length;
    const linhas = resultados.slice(0, 150).map(r => `| ${md(r.nome)} | ${{ none: 'sem site', social: 'só rede', site: 'site' }[presenca(r)]} | ${md(r.telefone || '–')} | ${r.op ?? ''} |`);
    const body = `**${md(quem)}** buscou **${md(termo)}** em **${md(lugar)}** pelo ${fonte === 'google' ? 'Google Places' : 'mapa aberto'} · ${quandoTxt(em)}\n\n${resultados.length} encontrados: ${sem} sem site, ${social} só com rede social.\n\n| Negócio | Presença | Telefone | Chance |\n|---|---|---|---|\n${linhas.join('\n')}${resultados.length > 150 ? `\n\n_…e mais ${resultados.length - 150}._` : ''}`;
    await gh(`repos/${repo}/issues`, 'POST', { title: `Busca: ${termo} em ${lugar} (${resultados.length})`, body, labels: ['busca'] });
  });
}

// Testa repo e token. Recusa repositório público.
export async function testarGitHub(repo, token) {
  repo = String(repo || '').trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$|\/+$/g, '');
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new Error('Use o formato usuario/repositorio.');
  let j;
  try { j = await gh(`repos/${repo}`, 'GET', null, { repo, token }); }
  catch (e) { throw new Error(e.status === 401 ? 'Token inválido.' : e.status === 404 ? 'Não achei o repositório (ou o token não tem acesso a ele).' : e.message); }
  if (!j.private) throw new Error('Esse repositório é público: todo mundo veria as issues. Use um repositório privado.');
  if (j.permissions && !j.permissions.push && !j.permissions.triage) throw new Error('O token não pode escrever issues nesse repositório.');
  if (j.has_issues === false) throw new Error('As issues estão desligadas nesse repositório (Settings → Features → Issues).');
  return repo;
}
export function religarGitHub() { desligado = false; avisou = false; }
