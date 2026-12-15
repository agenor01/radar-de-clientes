// Avaliação de sites com o PageSpeed Insights (Google) e a análise crítica.
import { store } from './store.js';

export class Fatal extends Error {}
const DOWN = /FAILED_DOCUMENT_REQUEST|ERRORED_DOCUMENT_REQUEST|DNS_FAILURE|NO_FCP|NOT_HTML|INSECURE_DOCUMENT_REQUEST|NO_DOCUMENT_REQUEST|PROTOCOL_TIMEOUT|ERR_NAME_NOT_RESOLVED|ERR_CONNECTION|ERR_CERT|ERR_SSL|unable to reliably load|não foi possível carregar/i;
export const SOCIAL = /instagram\.com|facebook\.com|fb\.com|fb\.me|linktr\.ee|linkr\.bio|wa\.me|whatsapp\.com|api\.whatsapp|ifood\.com|tiktok\.com|goo\.gl\/maps|maps\.app\.goo|bit\.ly|beacons\.ai/i;
export const siteUrl = u => { u = String(u || '').trim(); return /^https?:\/\//i.test(u) ? u : 'http://' + u.replace(/^\/+/, ''); };
const sec = ms => (ms / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 });

// Problemas com código, texto curto e "por que importa" (vai pro PDF e pra análise).
export const PROBLEMAS = {
  fora: { t: 'Site fora do ar ou com erro ao abrir', p: 'Quem clica no link vê uma página de erro e desiste. Para o cliente, parece que o negócio fechou.', peso: 3 },
  https: { t: 'Sem cadeado (o navegador mostra "Não seguro")', p: 'O Chrome avisa "Não seguro" ao lado do endereço. Isso passa desconfiança logo no primeiro contato.', peso: 2 },
  mobile: { t: 'Não se ajusta à tela do celular', p: 'A maioria das pessoas procura pelo celular. O texto fica pequeno e é preciso dar zoom para ler ou clicar.', peso: 3 },
  lento: { t: 'Lento no celular', p: 'O conteúdo principal demora para aparecer. No 4G, muita gente fecha antes de carregar.', peso: 2 },
  meio_lento: { t: 'Um pouco lento no celular', p: 'Carrega, mas poderia ser mais rápido. Cada segundo a mais aumenta a chance de a pessoa voltar para o Google.', peso: 1 },
  titulo: { t: 'Sem título para o Google', p: 'Sem título, o Google mostra o site de um jeito confuso nos resultados de busca.', peso: 1 },
  descricao: { t: 'Sem descrição para o Google', p: 'O Google não tem um resumo para mostrar embaixo do nome. O resultado fica menos atraente que o do concorrente.', peso: 1 },
  whatsapp: { t: 'Botão de WhatsApp não encontrado (confira)', p: 'Sem um botão direto, o cliente precisa copiar o número e salvar o contato. Muita gente desiste no caminho.', peso: 1 },
  sem_site: { t: 'Não tem site próprio', p: 'Quem procura no Google encontra só o mapa ou o Instagram, sem preços, horário e serviços num lugar só.', peso: 3 },
  so_rede: { t: 'Só tem rede social', p: 'O Instagram não aparece bem no Google e não mostra preços e horários de forma organizada para quem ainda não segue.', peso: 2 }
};

function grade(lr) {
  const a = lr.audits || {}, cat = lr.categories || {}, sc = id => a[id] ? a[id].score : null;
  const shot = ((a['final-screenshot'] || {}).details || {}).data;
  const base = { shot: /^data:image\//.test(shot || '') ? shot : '' };
  if (lr.runtimeError && lr.runtimeError.code) return { ...base, down: true, nota: 0, problemas: ['fora'] };
  if (sc('http-status-code') === 0) return { ...base, down: true, nota: 0, problemas: ['fora'] };
  const final = lr.finalDisplayedUrl || lr.finalUrl || '';
  const https = sc('is-on-https') === 0 ? false : /^https:/i.test(final) || sc('is-on-https') === 1;
  const vp = sc('viewport-insight') ?? sc('viewport');
  const mobile = vp == null ? null : vp >= 0.9;
  const perf = cat.performance ? cat.performance.score : null;
  const seo = cat.seo ? cat.seo.score : null;
  const lcp = a['largest-contentful-paint'] ? a['largest-contentful-paint'].numericValue : null;
  const title = sc('document-title') !== 0, desc = sc('meta-description') !== 0;
  const reqs = ((a['network-requests'] || {}).details || {}).items || [];
  const wa = reqs.some(r => /whatsapp|wa\.me|joinchat|click-to-chat|getbutton\.io|wati\.io/i.test(r.url || ''));
  let pts = (https ? 2 : 0) + (mobile === null ? 1.25 : mobile ? 2.5 : 0) + (perf == null ? 1.5 : perf * 3) + (title ? .5 : 0) + (desc ? 1 : 0) + (wa ? 1 : 0);
  const problemas = [];
  if (!https) problemas.push('https');
  if (mobile === false) problemas.push('mobile');
  if (lcp != null && lcp > 4000 || perf != null && perf < .5) problemas.push('lento');
  else if (lcp != null && lcp > 2500) problemas.push('meio_lento');
  if (!title) problemas.push('titulo');
  if (!desc) problemas.push('descricao');
  if (!wa) problemas.push('whatsapp');
  if (mobile === false) pts = Math.min(pts, 5);
  if (!https) pts = Math.min(pts, 5.5);
  return {
    ...base, down: false, nota: Math.round(Math.max(0, Math.min(10, pts)) * 10) / 10, problemas,
    metricas: { https, mobile, velocidade: perf == null ? null : Math.round(perf * 100), seo: seo == null ? null : Math.round(seo * 100), lcp: lcp == null ? null : Math.round(lcp), whatsapp: wa, final }
  };
}

export async function avaliarSite(url, signal) {
  const key = store.settings.psiKey;
  if (!key) throw new Fatal('Coloque a chave do PageSpeed em Ajustes para avaliar sites.');
  const u = new URL('https://www.googleapis.com/pagespeedonline/v5/runPagespeed');
  u.searchParams.set('url', siteUrl(url)); u.searchParams.set('strategy', 'mobile'); u.searchParams.set('locale', 'pt_BR');
  for (const c of ['PERFORMANCE', 'BEST_PRACTICES', 'SEO']) u.searchParams.append('category', c);
  u.searchParams.set('key', key);
  const r = await fetch(u, { signal });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const m = (j.error && j.error.message) || ('erro ' + r.status);
    if (r.status === 403 || r.status === 429 || /API key|API_KEY|quota|PERMISSION_DENIED|has not been used|is disabled|billing/i.test(m))
      throw new Fatal(r.status === 429 || /quota/i.test(m) ? 'A cota do PageSpeed acabou por agora. Espere um pouco e tente de novo.' : 'O Google recusou a chave do PageSpeed: ' + m);
    if (DOWN.test(m)) return { down: true, nota: 0, problemas: ['fora'], shot: '' };
    throw new Error('Não deu para avaliar agora (' + m.slice(0, 120) + ').');
  }
  return grade(j.lighthouseResult || {});
}

// Presença: sem site, só rede social, ou site próprio.
export function presenca(l) {
  if (l.site && SOCIAL.test(l.site)) { l.social = l.social || l.site; l.site = ''; }
  return l.site ? 'site' : l.social ? 'social' : 'none';
}

// Oportunidade de 0 a 100 (quanto maior, mais vale abordar).
export function oportunidade(l) {
  const pr = presenca(l), av = l.avaliacao;
  let s = pr === 'none' ? 50 : pr === 'social' ? 40 : 5;
  if (pr === 'site' && av) s = av.down ? 45 : Math.round(5 + (10 - av.nota) * 4.5);
  if (l.telefone) s += 15;
  if (l.reviews >= 50) s += 20; else if (l.reviews >= 10) s += 10;
  if (l.rating >= 4) s += 10;
  if (l.fechado) s = 0;
  return Math.max(0, Math.min(100, s));
}

// Lista de problemas de um lead (com ou sem site).
export function problemasDo(l) {
  const pr = presenca(l);
  if (pr === 'none') return ['sem_site'];
  if (pr === 'social') return ['so_rede'];
  return l.avaliacao ? l.avaliacao.problemas || [] : [];
}
export const textoProblema = (c, l) => {
  const p = PROBLEMAS[c]; if (!p) return c;
  if ((c === 'lento' || c === 'meio_lento') && l && l.avaliacao && l.avaliacao.metricas && l.avaliacao.metricas.lcp) return `${p.t} (o conteúdo principal leva ${sec(l.avaliacao.metricas.lcp)} s)`;
  return p.t;
};

// Análise crítica sem IA: resumo, argumentos e veredito, montados pelas regras.
export function analiseRegras(l) {
  const pr = presenca(l), probs = problemasDo(l).sort((a, b) => (PROBLEMAS[b]?.peso || 0) - (PROBLEMAS[a]?.peso || 0));
  const nome = l.nome;
  let resumo, veredito;
  if (pr === 'none') { resumo = `${nome} não tem site próprio. Quem pesquisa no Google encontra, no máximo, o mapa e as avaliações.`; veredito = 'Vale abordar: oferta de site novo do zero.'; }
  else if (pr === 'social') { resumo = `${nome} usa só rede social como "site". Funciona para quem já segue, mas não para quem pesquisa no Google.`; veredito = 'Vale abordar: site simples que reúne tudo e aponta para o Instagram.'; }
  else if (!l.avaliacao) { resumo = `${nome} tem site, mas ele ainda não foi avaliado.`; veredito = 'Avalie o site antes de abordar.'; }
  else if (l.avaliacao.down) { resumo = `O site de ${nome} está fora do ar ou abre com erro.`; veredito = 'Vale muito abordar: o cliente pode nem saber que o site caiu.'; }
  else if (l.avaliacao.nota < 6) { resumo = `O site de ${nome} tirou ${String(l.avaliacao.nota).replace('.', ',')} de 10 no teste de celular do Google.`; veredito = 'Vale abordar: site ruim no celular, com problemas fáceis de mostrar.'; }
  else { resumo = `O site de ${nome} tirou ${String(l.avaliacao.nota).replace('.', ',')} de 10. Está razoável.`; veredito = probs.length ? 'Abordagem fraca: só pequenos ajustes. Ofereça Instagram ou manutenção.' : 'Não vale abordar com site novo.'; }
  const argumentos = probs.slice(0, 4).map(c => `${textoProblema(c, l)}: ${PROBLEMAS[c] ? PROBLEMAS[c].p : ''}`);
  if (l.reviews >= 30) argumentos.push(`Tem ${l.reviews} avaliações no Google${l.rating ? ` (nota ${String(l.rating).replace('.', ',')})` : ''}: já tem clientes procurando, falta uma vitrine à altura.`);
  return { resumo, argumentos, veredito, fonte: 'regras', em: Date.now() };
}
