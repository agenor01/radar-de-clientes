// Cofre: conversa com a nuvem (Supabase) e ponte com a pasta do Obsidian no PC do dono.
import { emit, on } from './util.js';
import { store, saveSettings, me } from './store.js';
import { planejar, chave, temSegredo, LIMITE_APAGAR } from './cofre-plano.js';

export const cofre = {
  estado: 'carregando',  // carregando | local | sem-tabelas | sem-acesso | pendente | pronto | erro
  erro: '',
  papel: null,           // ler | editar | dono
  notas: new Map(),      // id → linha da nuvem
  pastas: [],
  pessoas: [],
  presentes: [],         // [{ nome, nota, editando }] de quem está na aba
  ponte: { ligada: false, situacao: '', erro: '', ignoradas: [], seguradas: [], confirmar: 0, em: 0 }
};
export const vivas = () => [...cofre.notas.values()].filter(n => !n.apagada);
export const porCaminho = p => vivas().find(n => chave(n.caminho) === chave(p));
export const podeEditar = () => cofre.papel === 'editar' || cofre.papel === 'dono';
const avisar = d => emit('cofre', d);

const FRASES = {
  COFRE_SEM_PERMISSAO: 'Você não tem permissão para fazer isso no cofre.',
  COFRE_PASTA: 'Essa pasta não está liberada no cofre.',
  COFRE_NOME: 'Esse nome não pode ser usado. Evite \\ : * ? " < > | e ponto no começo ou no fim.',
  COFRE_GRANDE: 'A nota passou de 500 KB. Divida em duas.'
};
function traduz(e) {
  const m = String(e && e.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
  const k = Object.keys(FRASES).find(x => m.includes(x));
  if (k) return FRASES[k];
  if (/Failed to fetch|NetworkError|network/i.test(m)) return 'Sem conexão com a nuvem. Confira a internet e tente de novo.';
  return m;
}
async function rpc(nome, args) {
  const { data, error } = await store.sb.rpc(nome, args);
  if (error) throw Object.assign(new Error(traduz(error)), { code: error.code });
  return data;
}
const guardar = n => { const a = cofre.notas.get(n.id); if (!a || n.versao >= a.versao) cofre.notas.set(n.id, n); };

// ---------- carregar ----------
let canal = null, presenca = { nota: null, editando: false };
export async function carregarCofre() {
  if (store.mode !== 'cloud') { cofre.estado = 'local'; avisar(); return; }
  try {
    const papel = await rpc('cofre_papel');
    cofre.papel = ['ler', 'editar', 'dono'].includes(papel) ? papel : null;
    if (!cofre.papel) {
      cofre.notas.clear(); cofre.pastas = []; cofre.pessoas = [];
      cofre.estado = papel === 'pendente' ? 'pendente' : 'sem-acesso';
    } else {
      const sb = store.sb, notas = new Map(), antes = new Map(cofre.notas);
      for (let de = 0; ; de += 200) {
        const { data, error } = await sb.from('cofre_notas').select('*').order('id').range(de, de + 199);
        if (error) throw error;
        for (const n of data) notas.set(n.id, n);
        if (data.length < 200) break;
      }
      const { data: pastas, error: e2 } = await sb.from('cofre_pastas').select('pasta').order('pasta');
      if (e2) throw e2;
      // O que mudou enquanto a lista vinha é mais novo que ela: não pode voltar atrás.
      for (const [id, n] of cofre.notas) if (antes.get(id) !== n && !(notas.get(id)?.versao > n.versao)) notas.set(id, n);
      for (const id of antes.keys()) if (!cofre.notas.has(id)) notas.delete(id);
      cofre.notas = notas;
      cofre.pastas = pastas.map(p => p.pasta);
      if (cofre.papel === 'dono') await carregarPessoas();
      cofre.estado = 'pronto';
    }
    cofre.erro = '';
  } catch (e) {
    if (e.code === 'PGRST202' || e.code === '42883' || /could not find the function/i.test(e.message)) cofre.estado = 'sem-tabelas';
    else { cofre.erro = traduz(e); if (cofre.estado !== 'pronto') cofre.estado = 'erro'; }
  }
  if (cofre.estado !== 'sem-tabelas' && cofre.estado !== 'erro') ouvir();
  avisar();
  await ligarPonte();
}
async function carregarPessoas() {
  const { data, error } = await store.sb.from('cofre_pessoas').select('*').order('criado_em');
  if (error) throw error;
  cofre.pessoas = data;
}

function ouvir() {
  if (canal) return;
  const tab = t => ({ event: '*', schema: 'public', table: t });
  canal = store.sb.channel('radar-cofre', { config: { presence: { key: store.user.id } } })
    .on('postgres_changes', tab('cofre_notas'), async p => {
      if (!cofre.papel) return;
      if (p.eventType === 'DELETE') cofre.notas.delete(p.old.id);
      else {
        let n = p.new;
        // Nota grande pode chegar sem o texto: busca de novo.
        if (typeof n.conteudo !== 'string') { const { data } = await store.sb.from('cofre_notas').select('*').eq('id', n.id).maybeSingle(); if (!data) return; n = data; }
        guardar(n);
      }
      avisar({ remoto: true });
      sincronizar();
    })
    .on('postgres_changes', tab('cofre_pastas'), recarregar)
    .on('postgres_changes', tab('cofre_pessoas'), recarregar)
    .on('presence', { event: 'sync' }, () => {
      cofre.presentes = Object.entries(canal.presenceState()).filter(([id]) => id !== store.user.id).flatMap(([, v]) => v.map(x => ({ nome: String(x.nome || ''), nota: x.nota, editando: !!x.editando })));
      avisar({ presenca: true });
    })
    .subscribe(async s => {
      if (s !== 'SUBSCRIBED') return;
      await canal.track({ nome: me(), ...presenca });
      carregarCofre(); // pega o que mudou antes de conectar ou durante uma queda
    });
}
let tRecarregar = null;
function recarregar() { clearTimeout(tRecarregar); tRecarregar = setTimeout(carregarCofre, 300); }
export function estouEm(nota, editando) {
  if (presenca.nota === nota && presenca.editando === editando) return;
  presenca = { nota, editando };
  if (canal) canal.track({ nome: me(), ...presenca });
}

// ---------- ações da tela ----------
export async function salvarNota(caminho, conteudo, base) {
  const r = await rpc('cofre_salvar', { p_caminho: caminho, p_conteudo: conteudo, p_base: base });
  guardar(r.nota); avisar(); sincronizar();
  return r;
}
export async function apagarNota(n) {
  const r = await rpc('cofre_apagar', { p_caminho: n.caminho, p_base: n.versao });
  if (r.nota) guardar(r.nota);
  avisar(); sincronizar();
  return r;
}
export async function pedirAcesso() { await rpc('cofre_pedir_acesso'); await carregarCofre(); }
export async function definirPapel(id, papel) { await rpc('cofre_definir_papel', { p_pessoa: id, p_papel: papel }); await carregarPessoas(); avisar(); }

// ---------- ponte com o Obsidian (só no PC do dono) ----------
const pastasDestePC = () => (store.settings.cofrePastas || []).filter(p => cofre.pastas.includes(p));
export async function escolherCofre() {
  const r = await window.radar.cofre.escolher();
  if (!r || r.erro) return r;
  await desligarPonte();
  await saveSettings({ cofrePasta: r.raiz, cofrePastas: [...cofre.pastas] });
  await ligarPonte();
  return r;
}
export async function liberarPasta(pasta, sim) {
  const novas = sim ? [...new Set([...cofre.pastas, pasta])] : cofre.pastas.filter(p => p !== pasta);
  const minhas = (store.settings.cofrePastas || []).filter(p => p !== pasta);
  // Ao tirar: primeiro para de enviar aqui, depois tira da nuvem.
  await parar();
  try {
    if (!sim) await saveSettings({ cofrePastas: minhas });
    await rpc('cofre_definir_pastas', { p_pastas: novas });
    if (sim) await saveSettings({ cofrePastas: [...minhas, pasta] });
  } finally { await desligarPonte(); await carregarCofre(); }
}

let base = null, rodando = null, deNovo = false, parado = false, relogio = null;
const sumiu = new Map(); // chave → quando o arquivo sumiu do PC
async function parar() { parado = true; if (rodando) await rodando; }
async function desligarPonte() { await parar(); clearInterval(relogio); relogio = null; base = null; sumiu.clear(); cofre.ponte.ligada = false; if (window.radar.cofre) await window.radar.cofre.vigiar(false); }
async function ligarPonte() {
  const deve = cofre.estado === 'pronto' && cofre.papel === 'dono' && !!store.settings.cofrePasta && !!window.radar.cofre;
  if (!deve) { if (cofre.ponte.ligada) { await desligarPonte(); avisar(); } return; }
  if (!cofre.ponte.ligada) {
    const e = await window.radar.cofre.estado.ler();
    const id = store.settings.sbUrl + '|' + store.settings.cofrePasta;
    base = { id, notas: new Map(e && e.id === id ? Object.entries(e.notas) : []) };
    cofre.ponte.ligada = true; parado = false;
    await window.radar.cofre.vigiar(true).catch(() => {}); // se a pasta sumiu, a passada abaixo mostra o erro
    relogio = setInterval(sincronizar, 60000);
  }
  sincronizar();
}
export function sincronizar(opcoes = {}) {
  if (!cofre.ponte.ligada || parado || cofre.estado !== 'pronto') return Promise.resolve();
  if (rodando) { deNovo = true; return rodando; }
  rodando = passar(opcoes).catch(e => { cofre.ponte.erro = traduz(e); }).finally(() => {
    rodando = null; avisar({ ponte: true });
    if (deNovo) { deNovo = false; sincronizar(); }
  });
  return rodando;
}

async function passar({ confirmado = false } = {}) {
  const P = cofre.ponte, disco = window.radar.cofre, pastas = pastasDestePC();
  const lido = await disco.ler();
  const ativas = pastas.filter(p => !lido.faltando.includes(p));
  const dentro = p => ativas.some(a => p.startsWith(a + '/'));
  const mapa = l => new Map(l.filter(n => dentro(n.caminho)).map(n => [chave(n.caminho), n]));
  const locais = mapa(lido.notas), nuvem = mapa([...cofre.notas.values()]);
  // Arquivo que o PC não consegue ler existe, então não pode ser tratado como apagado.
  for (const i of lido.ignoradas) { nuvem.delete(chave(i.caminho)); }
  const foraDaLista = new Set(lido.ignoradas.map(i => chave(i.caminho)));
  const bases = new Map([...base.notas].filter(([k, b]) => dentro(b.caminho) && !foraDaLista.has(k)));

  let acoes = planejar(locais, nuvem, bases);
  const some = new Set(acoes.filter(a => a.tipo === 'apagarNuvem').map(a => a.k)), agora = Date.now();
  for (const k of sumiu.keys()) if (!some.has(k)) sumiu.delete(k);
  for (const k of some) if (!sumiu.has(k)) sumiu.set(k, agora);
  P.confirmar = some.size > LIMITE_APAGAR && !confirmado ? some.size : 0;
  // Pasta movida some aos poucos: espera parar de sumir antes de contar e apagar.
  const sumindo = !confirmado && [...sumiu.values()].some(t => agora - t < 1500);
  if (P.confirmar || sumindo) acoes = acoes.filter(a => a.tipo !== 'apagarNuvem');
  if (sumindo) setTimeout(sincronizar, 1600);  P.ignoradas = lido.ignoradas;
  P.faltando = lido.faltando;
  const seguradas = [];
  const anotar = n => base.notas.set(chave(n.caminho), { caminho: n.caminho, conteudo: n.conteudo, versao: n.versao });
  let mudou = false, erro = '';

  for (const a of acoes) {
    if (parado) break;
    try {
      if (a.tipo === 'esquecer') base.notas.delete(a.k);
      else if (a.tipo === 'anotar') anotar(a.nota);
      else if (a.tipo === 'baixar') {
        const r = await disco.gravar(a.local || a.nota.caminho, a.nota.conteudo, a.esperado);
        if (r.ok) anotar(a.nota); else deNovo = true;
      } else if (a.tipo === 'lixeira') {
        const r = await disco.lixeira(a.caminho, a.esperado);
        if (r.ok) base.notas.delete(a.k); else deNovo = true;
      } else if (a.tipo === 'enviar') {
        if (temSegredo(a.conteudo)) { seguradas.push(a.caminho); continue; }
        const r = await rpc('cofre_salvar', { p_caminho: a.caminho, p_conteudo: a.conteudo, p_base: a.base });
        guardar(r.nota);
        if (r.status === 'copia') { if ((await disco.gravar(a.caminho, r.nota.conteudo, a.conteudo)).ok) anotar(r.nota); await buscarNota(r.copia); deNovo = true; }
        else anotar({ ...r.nota, conteudo: a.conteudo });
      } else if (a.tipo === 'apagarNuvem') {
        const r = await rpc('cofre_apagar', { p_caminho: a.caminho, p_base: a.base });
        if (r.nota) guardar(r.nota);
        if (r.status === 'mudou') deNovo = true; else base.notas.delete(a.k);
      }
      mudou = true;
    } catch (e) { erro = traduz(e); if (/conexão/.test(erro)) break; }
  }
  P.seguradas = seguradas;
  P.erro = erro;
  if (!erro) P.em = Date.now();
  if (mudou) await disco.estado.gravar({ id: base.id, notas: Object.fromEntries(base.notas) });
}
async function buscarNota(caminho) {
  const { data } = await store.sb.from('cofre_notas').select('*').eq('caminho', caminho).maybeSingle();
  if (data) guardar(data);
}

export function iniciarCofre() {
  if (window.radar.cofre) window.radar.cofre.aoMudar(() => sincronizar()); // programa antigo não tem a ponte, mas usa o resto da aba
  addEventListener('online', () => carregarCofre());
  return carregarCofre();
}
