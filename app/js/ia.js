// Análise crítica e mensagem personalizada com a API do Gemini (plano grátis).
import { store, saveSettings, me } from './store.js';
import { presenca, problemasDo, textoProblema, PROBLEMAS } from './avaliar.js';

const API = 'https://generativelanguage.googleapis.com/v1beta/';

// Lista de modelos Flash da chave, do preferido ao reserva (o "lite" entra como reserva).
let cacheModelos = null;
async function listarModelos(key) {
  if (cacheModelos && cacheModelos.key === key) return cacheModelos.lista;
  const r = await fetch(API + 'models?pageSize=200', { headers: { 'x-goog-api-key': key } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error('O Google recusou a chave do Gemini: ' + ((j.error && j.error.message) || r.status));
  const ok = (j.models || []).filter(m => (m.supportedGenerationMethods || []).includes('generateContent') && /flash/.test(m.name) && !/image|tts|live|audio|thinking|exp|preview/.test(m.name)).map(m => m.name);
  const ordem = n => (n === 'models/gemini-flash-latest' ? 0 : n === 'models/gemini-flash-lite-latest' ? 2 : /lite/.test(n) ? 3 : 1);
  const lista = ok.sort((a, b) => ordem(a) - ordem(b) || b.localeCompare(a, undefined, { numeric: true })).slice(0, 5);
  if (!lista.length) throw new Error('Não achei um modelo Gemini Flash disponível para essa chave.');
  cacheModelos = { key, lista };
  return lista;
}
async function escolherModelos(key) {
  const lista = await listarModelos(key), fav = store.settings.geminiModel;
  return fav && lista.includes(fav) ? [fav, ...lista.filter(n => n !== fav)] : lista;
}
const espera = ms => new Promise(r => setTimeout(r, ms));

export const temIA = () => !!store.settings.geminiKey;

export async function analisarComIA(l) {
  const key = store.settings.geminiKey;
  if (!key) throw new Error('Coloque a chave do Gemini em Ajustes.');
  const modelos = await escolherModelos(key);
  const pr = presenca(l), probs = problemasDo(l);
  const dados = {
    negocio: l.nome, categoria: l.categoria, bairro: l.endereco, avaliacoes_google: l.reviews, nota_google: l.rating,
    presenca: pr === 'none' ? 'sem site' : pr === 'social' ? 'só rede social: ' + l.social : 'site: ' + l.site,
    nota_do_site_0a10: l.avaliacao ? l.avaliacao.nota : null, site_fora_do_ar: l.avaliacao ? !!l.avaliacao.down : null,
    metricas: l.avaliacao && l.avaliacao.metricas, problemas: probs.map(c => textoProblema(c, l) + ' — ' + (PROBLEMAS[c] ? PROBLEMAS[c].p : ''))
  };
  const prompt = `Você ajuda ${me()}, que faz sites de 1 página e organiza Instagram para pequenos negócios locais em Maceió (preço do site entre R$ 400 e R$ 700).
Analise criticamente se vale oferecer um site novo para este negócio, com base nos dados reais abaixo. Seja honesto: se o site atual já é bom, diga que não vale.
Regras: português do Brasil, linguagem simples, sem jargão técnico. Nunca prometa "vender mais" ou números de faturamento; fale em "ser encontrado no Google" e "facilitar o cliente chamar". Não invente dados que não estão abaixo.
Responda só com JSON: {"resumo": "2 frases sobre a situação atual", "argumentos": ["3 ou 4 argumentos curtos e concretos para o dono"], "veredito": "1 frase: vale ou não abordar e com qual oferta", "mensagem": "mensagem curta de WhatsApp para o dono, primeira pessoa, educada, sem parecer spam, até 450 caracteres, citando 1 problema concreto e oferecendo mostrar uma prévia. Assine como ${me()}."}

Dados: ${JSON.stringify(dados)}`;
  const corpo = JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { responseMimeType: 'application/json', temperature: 0.6 } });
  // Google sobrecarregado (503/500) ou cota do modelo (429): espera um pouco e tenta outro modelo.
  let j = null, ultimo = '', so429 = true;
  for (const modelo of modelos) {
    for (let t = 0; t < 2 && !j; t++) {
      const r = await fetch(API + modelo + ':generateContent', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: corpo });
      const k = await r.json().catch(() => ({}));
      if (r.ok) { j = k; break; }
      ultimo = (k.error && k.error.message) || 'erro ' + r.status;
      if (r.status !== 429) so429 = false;
      if (r.status === 401 || r.status === 403 || r.status === 400) throw new Error('Gemini: ' + ultimo);
      if (r.status === 404 || r.status === 429) break; // próximo modelo
      await espera(1500 * (t + 1));
    }
    if (j) break;
  }
  if (!j) throw new Error(so429 ? 'O limite grátis do Gemini acabou por agora. Tente daqui a pouco.' : 'O Gemini está sobrecarregado agora (tentei ' + modelos.length + ' modelos). Tente de novo em alguns minutos.');
  const txt = (((j.candidates || [])[0] || {}).content || { parts: [] }).parts.map(p => p.text || '').join('');
  let out;
  try { out = JSON.parse(txt.replace(/^```json|```$/g, '').trim()); } catch { throw new Error('O Gemini respondeu num formato inesperado. Tente de novo.'); }
  return { resumo: String(out.resumo || ''), argumentos: (out.argumentos || []).map(String).slice(0, 5), veredito: String(out.veredito || ''), mensagem: String(out.mensagem || ''), fonte: 'gemini', em: Date.now() };
}
