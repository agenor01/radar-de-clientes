// Análise crítica e mensagem personalizada com a API do Gemini (plano grátis).
import { store, saveSettings, me } from './store.js';
import { presenca, problemasDo, textoProblema, PROBLEMAS } from './avaliar.js';

const API = 'https://generativelanguage.googleapis.com/v1beta/';

async function escolherModelo(key) {
  if (store.settings.geminiModel) return store.settings.geminiModel;
  const r = await fetch(API + 'models?pageSize=200&key=' + encodeURIComponent(key));
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error('O Google recusou a chave do Gemini: ' + ((j.error && j.error.message) || r.status));
  const ok = (j.models || []).filter(m => (m.supportedGenerationMethods || []).includes('generateContent') && /flash/.test(m.name) && !/image|tts|live|audio|thinking|exp|preview/.test(m.name)).map(m => m.name);
  const pick = ok.find(n => n === 'models/gemini-flash-latest') || ok.sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))[0];
  if (!pick) throw new Error('Não achei um modelo Gemini Flash disponível para essa chave.');
  await saveSettings({ geminiModel: pick });
  return pick;
}

export const temIA = () => !!store.settings.geminiKey;

export async function analisarComIA(l) {
  const key = store.settings.geminiKey;
  if (!key) throw new Error('Coloque a chave do Gemini em Ajustes.');
  const modelo = await escolherModelo(key);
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
  const r = await fetch(API + modelo + ':generateContent', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { responseMimeType: 'application/json', temperature: 0.6 } })
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const m = (j.error && j.error.message) || 'erro ' + r.status;
    if (r.status === 404) await saveSettings({ geminiModel: '' });
    throw new Error(r.status === 429 ? 'O limite grátis do Gemini acabou por agora. Tente daqui a pouco.' : 'Gemini: ' + m);
  }
  const txt = (((j.candidates || [])[0] || {}).content || { parts: [] }).parts.map(p => p.text || '').join('');
  let out;
  try { out = JSON.parse(txt.replace(/^```json|```$/g, '').trim()); } catch { throw new Error('O Gemini respondeu num formato inesperado. Tente de novo.'); }
  return { resumo: String(out.resumo || ''), argumentos: (out.argumentos || []).map(String).slice(0, 5), veredito: String(out.veredito || ''), mensagem: String(out.mensagem || ''), fonte: 'gemini', em: Date.now() };
}
