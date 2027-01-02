// Dados: modo nuvem (Supabase, compartilhado com o amigo) ou modo local (só este PC).
import { emit } from './util.js';

export const SQL = `-- Cole tudo isto no Supabase: SQL Editor > New query > Run
create table if not exists public.leads (
  id text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by text
);
create table if not exists public.prints (
  id text primary key,
  img text not null,
  updated_at timestamptz not null default now()
);
create table if not exists public.config (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.leads enable row level security;
alter table public.prints enable row level security;
alter table public.config enable row level security;
drop policy if exists "equipe" on public.leads;
drop policy if exists "equipe" on public.prints;
drop policy if exists "equipe" on public.config;
create policy "equipe" on public.leads for all to authenticated using (true) with check (true);
create policy "equipe" on public.prints for all to authenticated using (true) with check (true);
create policy "equipe" on public.config for all to authenticated using (true) with check (true);
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.leads, public.prints, public.config to authenticated;
do $$ begin alter publication supabase_realtime add table public.leads; exception when duplicate_object then null; end $$;
do $$ begin alter publication supabase_realtime add table public.config; exception when duplicate_object then null; end $$;`;

export const store = {
  mode: 'local',      // 'local' | 'cloud'
  leads: new Map(),
  config: {},
  settings: {},       // deste PC: chaves, nome, conexão
  user: null,         // { email, nome }
  online: [],         // nomes de quem está com o app aberto
  presentes: new Map(), // id da pessoa -> { nome, tela, em }
  conectado: false,   // tempo real funcionando
  sb: null
};

let local = { leads: {}, config: {} }, saveTimer = null, channel = null, tela = '', batida = null;
const saveLocal = () => { clearTimeout(saveTimer); saveTimer = setTimeout(() => window.radar.db.save(local), 300); };

export async function loadSettings() {
  store.settings = await window.radar.settings.get() || {};
  return store.settings;
}
export async function saveSettings(patch) {
  Object.assign(store.settings, patch);
  await window.radar.settings.set(store.settings);
}
export const me = () => (store.user && store.user.nome) || store.settings.nome || 'Você';

// ---------- Pessoas ----------
// Cada pessoa tem um registro "perfil:<id>" com nome e foto, e um "visto:<id>" com a última vez online. Conjuntos ficam em "conjunto:<id>".
export const meuId = () => (store.user && store.user.id) || 'local';
const FOTO = /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/;
const fotoBoa = f => typeof f === 'string' && f.length < 150000 && FOTO.test(f) ? f : ''; // a foto dos outros vem da nuvem: só entra se for mesmo uma foto pequena
const comPrefixo = p => Object.entries(store.config).filter(([k, v]) => k.startsWith(p) && v).map(([k, v]) => [k.slice(p.length), v]);
export const perfis = () => comPrefixo('perfil:').map(([id, v]) => ({ id, nome: String(v.nome || ''), foto: fotoBoa(v.foto) })).filter(p => p.nome || p.id === meuId());
export const minhaFoto = () => fotoBoa(getConfig('perfil:' + meuId(), {}).foto);
export const fotoDe = nome => nome === me() ? minhaFoto() : (perfis().find(p => p.nome === nome && p.foto) || {}).foto || '';
export const salvarFoto = foto => gravarConfig('perfil:' + meuId(), { nome: me(), foto });
export const conjuntosSalvos = () => comPrefixo('conjunto:').map(([id, v]) => ({ id, nome: String(v.nome || 'Sem nome'), ids: Array.isArray(v.ids) ? v.ids : [], por: v.por, em: v.em }));
export const vistoEm = id => Number(getConfig('visto:' + id, 0)) || 0;
// Diz para a equipe em que tela a pessoa está.
export function marcarTela(t) { tela = t; if (channel && store.conectado) channel.track({ nome: store.user.nome, em: Date.now(), tela }); }
function bater() { const k = 'visto:' + store.user.id; store.config[k] = Date.now(); store.sb.from('config').upsert({ key: k, value: store.config[k], updated_at: new Date().toISOString() }).then(() => {}, () => {}); }

// ---------- Inicialização ----------
export async function initStore() {
  const s = store.settings;
  if (s.sbUrl && s.sbKey && window.supabase) {
    try {
      store.sb = window.supabase.createClient(s.sbUrl, s.sbKey, { auth: { persistSession: true, storageKey: 'radar-auth' } });
      const { data } = await store.sb.auth.getSession();
      if (data.session) { await startCloud(data.session.user); return 'cloud'; }
      return 'login';
    } catch (e) { console.warn(e); }
  }
  await startLocal();
  return 'local';
}

async function startLocal() {
  store.mode = 'local';
  local = await window.radar.db.load() || { leads: {}, config: {} };
  local.leads ||= {}; local.config ||= {};
  store.leads = new Map(Object.entries(local.leads));
  store.config = local.config;
  emit('data');
}

export async function login(email, senha, criar, nome) {
  const auth = store.sb.auth;
  const r = criar
    ? await auth.signUp({ email, password: senha, options: { data: { nome } } })
    : await auth.signInWithPassword({ email, password: senha });
  if (r.error) throw new Error(traduz(r.error.message));
  if (!r.data.session) throw new Error('Conta criada, mas o Supabase pediu confirmação por e-mail. Desligue "Confirm email" (veja o passo a passo em Ajustes) ou confirme pelo link do e-mail e entre de novo.');
  await startCloud(r.data.session.user);
}
function traduz(m) {
  if (/Invalid login/i.test(m)) return 'E-mail ou senha incorretos.';
  if (/already registered/i.test(m)) return 'Esse e-mail já tem conta. Use "Entrar".';
  if (/Password should be/i.test(m)) return 'A senha precisa ter pelo menos 6 caracteres.';
  if (/Signups not allowed/i.test(m)) return 'Novos cadastros estão desligados no Supabase.';
  if (/Failed to fetch|NetworkError/i.test(m)) return 'Sem conexão com o Supabase. Confira a internet e o endereço do projeto.';
  return m;
}
export async function logout() {
  if (channel) { await store.sb.removeChannel(channel); channel = null; }
  clearInterval(batida); store.conectado = false; store.online = []; store.presentes = new Map();
  if (store.sb) await store.sb.auth.signOut();
  store.user = null;
  await startLocal();
}

async function startCloud(user) {
  store.mode = 'cloud';
  store.user = { id: user.id, email: user.email, nome: (user.user_metadata && user.user_metadata.nome) || store.settings.nome || user.email.split('@')[0] };
  const sb = store.sb;
  const all = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb.from('leads').select('id,data').range(from, from + 999);
    if (error) throw new Error(/relation .* does not exist|schema cache/i.test(error.message) ? 'As tabelas ainda não existem no Supabase. Rode o SQL que está em Ajustes.' : error.message);
    all.push(...data);
    if (data.length < 1000) break;
  }
  store.leads = new Map(all.map(r => [r.id, r.data]));
  const { data: cfg } = await sb.from('config').select('key,value');
  store.config = Object.fromEntries((cfg || []).map(r => [r.key, r.value]));
  const perfil = store.config['perfil:' + user.id];
  if (cfg && (!perfil || perfil.nome !== store.user.nome)) { // primeira vez na nuvem: leva a foto que já estava neste PC
    const daqui = perfil ? null : ((await window.radar.db.load() || {}).config || {})['perfil:local'];
    gravarConfig('perfil:' + user.id, { nome: store.user.nome, foto: fotoBoa((perfil || daqui || {}).foto) }).catch(() => {});
  }
  bater(); clearInterval(batida); batida = setInterval(bater, 600000);
  emit('data');

  channel = sb.channel('radar-equipe', { config: { presence: { key: store.user.id } } })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'leads' }, p => {
      if (p.eventType === 'DELETE') store.leads.delete(p.old.id);
      else store.leads.set(p.new.id, p.new.data);
      emit('data', { remote: true, by: p.new && p.new.updated_by });
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'config' }, p => {
      const k = (p.new && p.new.key) || (p.eventType === 'DELETE' && p.old && p.old.key); if (!k) return;
      if (p.eventType === 'DELETE') delete store.config[k]; else store.config[k] = p.new.value;
      emit(k.startsWith('visto:') ? 'presence' : 'data', { remote: true });
    })
    .on('presence', { event: 'sync' }, () => {
      const st = channel.presenceState();
      const agora = new Map();
      for (const [id, v] of Object.entries(st)) { const p = [...v].sort((a, b) => (b.em || 0) - (a.em || 0))[0]; if (p && p.nome) agora.set(id, p); } // mesma conta em dois PCs: vale a tela mexida por último
      for (const id of store.presentes.keys()) if (!agora.has(id)) store.config['visto:' + id] = Date.now(); // acabou de sair
      store.presentes = agora;
      store.online = [...new Set([...agora.values()].map(p => p.nome))];
      emit('presence');
    })
    .subscribe(async status => {
      store.conectado = status === 'SUBSCRIBED';
      if (store.conectado) await channel.track({ nome: store.user.nome, em: Date.now(), tela });
      emit('sync', status); emit('presence');
    });
}

// ---------- Operações ----------
export async function saveLead(lead) {
  lead.atualizadoEm = Date.now();
  lead.atualizadoPor = me();
  store.leads.set(lead.id, lead);
  emit('data');
  if (store.mode === 'cloud') {
    const { error } = await store.sb.from('leads').upsert({ id: lead.id, data: lead, updated_at: new Date().toISOString(), updated_by: me() });
    if (error) throw new Error('Não salvou na nuvem: ' + error.message);
  } else { local.leads[lead.id] = lead; saveLocal(); }
  return lead;
}
export async function deleteLead(id) {
  store.leads.delete(id);
  emit('data');
  if (store.mode === 'cloud') {
    await store.sb.from('leads').delete().eq('id', id);
    await store.sb.from('prints').delete().in('id', [id + ':antes', id + ':depois']);
  } else { delete local.leads[id]; saveLocal(); await window.radar.print.set(id + ':antes', ''); await window.radar.print.set(id + ':depois', ''); }
}
export async function setConfig(key, value) {
  store.config[key] = value;
  emit('data');
  if (store.mode === 'cloud') await store.sb.from('config').upsert({ key, value, updated_at: new Date().toISOString() });
  else { local.config[key] = value; saveLocal(); }
}
// Igual ao setConfig, mas avisa quando a nuvem não aceitou e volta ao que era. valor undefined apaga.
export async function gravarConfig(key, value) {
  const antes = store.config[key], por = v => { if (v === undefined) delete store.config[key]; else store.config[key] = v; };
  por(value); emit('data');
  if (store.mode !== 'cloud') { if (value === undefined) delete local.config[key]; else local.config[key] = value; saveLocal(); return; }
  const t = store.sb.from('config');
  const { error } = await (value === undefined ? t.delete().eq('key', key) : t.upsert({ key, value, updated_at: new Date().toISOString() }));
  if (error) { por(antes); emit('data'); throw new Error('Não salvou na nuvem: ' + error.message); }
}
export const getConfig = (key, def) => store.config[key] ?? def;

const printCache = new Map();
export async function getPrint(id) {
  if (printCache.has(id)) return printCache.get(id);
  let img = '';
  if (store.mode === 'cloud') { const { data } = await store.sb.from('prints').select('img').eq('id', id).maybeSingle(); img = data ? data.img : ''; }
  else img = await window.radar.print.get(id);
  printCache.set(id, img);
  return img;
}
export async function setPrint(id, img) {
  printCache.set(id, img);
  if (store.mode === 'cloud') { const { error } = await store.sb.from('prints').upsert({ id, img, updated_at: new Date().toISOString() }); if (error) throw new Error(error.message); }
  else await window.radar.print.set(id, img);
}

// Envia o que está salvo só neste PC para a nuvem (ao conectar pela 1ª vez).
export async function localParaNuvem() {
  const l = await window.radar.db.load() || { leads: {}, config: {} };
  const rows = Object.values(l.leads || {}).map(d => ({ id: d.id, data: d, updated_by: me() }));
  for (let i = 0; i < rows.length; i += 200) { const { error } = await store.sb.from('leads').upsert(rows.slice(i, i + 200)); if (error) throw new Error(error.message); }
  for (const [key, value] of Object.entries(l.config || {})) if (key !== 'perfil:local') await store.sb.from('config').upsert({ key, value });
  for (const r of rows) for (const t of ['antes', 'depois']) { const img = await window.radar.print.get(r.id + ':' + t); if (img) await store.sb.from('prints').upsert({ id: r.id + ':' + t, img }); }
  return rows.length;
}

// Testa a conexão antes de salvar.
export async function testarConexao(url, key) {
  const sb = window.supabase.createClient(url, key, { auth: { persistSession: false } });
  const { error } = await sb.from('leads').select('id').limit(1);
  if (error && /does not exist|schema cache/i.test(error.message)) return 'sem-tabelas';
  if (error && !/permission|JWT|row-level/i.test(error.message)) throw new Error(error.message);
  return 'ok';
}
