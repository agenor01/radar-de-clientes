// SQL do Cofre. O dono cola uma vez no Supabase (SQL Editor). Pode rodar de novo sem perder nada.
// Regra de ouro: ninguém escreve direto nas tabelas. Toda escrita passa por uma função que confere a permissão.
export const PASTAS_INICIAIS = ['02 Ideias', '03 Referências'];

export function sqlCofre(donoId) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(donoId || '')) throw new Error('Entre na sua conta antes de copiar o SQL.');
  return String.raw`-- Cofre da Orluva. Cole tudo no Supabase: SQL Editor > New query > Run
-- A conta que copiou este código vira a dona do cofre.

create table if not exists public.cofre_pessoas (
  user_id uuid primary key references auth.users(id) on delete cascade,
  nome text not null,
  email text not null,
  papel text not null default 'pendente' check (papel in ('pendente', 'ler', 'editar', 'dono')),
  criado_em timestamptz not null default now()
);
create table if not exists public.cofre_pastas (
  pasta text primary key
);
create table if not exists public.cofre_notas (
  id uuid primary key default gen_random_uuid(),
  caminho text not null,
  conteudo text not null default '',
  versao bigint not null default 1,
  apagada boolean not null default false,
  autor_nome text not null default '',
  atualizado_em timestamptz not null default now()
);
create unique index if not exists cofre_notas_caminho on public.cofre_notas (lower(caminho));

-- Caminho seguro: sem "..", sem pasta escondida e sem nome proibido no Windows.
create or replace function public.cofre_caminho_ok(p text) returns boolean
language sql immutable set search_path = '' as $$
  select char_length(p) between 1 and 200
    and p = translate(p, '\:*?"<>|', '')
    and p !~ '[[:cntrl:]]'
    and p !~ '//' and p !~ '^/' and p !~ '/$'
    and p !~ '(^|/)[. ]' and p !~ '[. ](/|$)'
    and p !~* '(^|/)(con|prn|aux|nul|com[0-9]|lpt[0-9])([.]|/|$)'
$$;

create or replace function public.cofre_papel() returns text
language sql stable security definer set search_path = '' as $$
  select papel from public.cofre_pessoas where user_id = auth.uid()
$$;

alter table public.cofre_pessoas enable row level security;
alter table public.cofre_pastas enable row level security;
alter table public.cofre_notas enable row level security;
revoke all on public.cofre_pessoas, public.cofre_pastas, public.cofre_notas from anon, authenticated;
grant select on public.cofre_pessoas, public.cofre_pastas, public.cofre_notas to authenticated;

drop policy if exists "cofre ver pessoas" on public.cofre_pessoas;
create policy "cofre ver pessoas" on public.cofre_pessoas for select to authenticated
  using (user_id = auth.uid() or public.cofre_papel() = 'dono');
drop policy if exists "cofre ver pastas" on public.cofre_pastas;
create policy "cofre ver pastas" on public.cofre_pastas for select to authenticated
  using (public.cofre_papel() in ('ler', 'editar', 'dono'));
drop policy if exists "cofre ver notas" on public.cofre_notas;
create policy "cofre ver notas" on public.cofre_notas for select to authenticated
  using (public.cofre_papel() in ('ler', 'editar', 'dono'));

-- Pedir acesso: entra sempre como pendente. Só o dono libera.
create or replace function public.cofre_pedir_acesso() returns text
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'COFRE_SEM_PERMISSAO'; end if;
  insert into public.cofre_pessoas (user_id, nome, email)
    select u.id, left(coalesce(nullif(btrim(u.raw_user_meta_data->>'nome'), ''), split_part(u.email, '@', 1)), 60), u.email
    from auth.users u where u.id = auth.uid()
    on conflict (user_id) do nothing;
  return public.cofre_papel();
end $$;

create or replace function public.cofre_definir_papel(p_pessoa uuid, p_papel text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.cofre_papel() is distinct from 'dono' then raise exception 'COFRE_SEM_PERMISSAO'; end if;
  if p_papel is null or p_papel not in ('ler', 'editar', 'remover') then raise exception 'COFRE_PAPEL'; end if;
  if p_papel = 'remover' then
    delete from public.cofre_pessoas where user_id = p_pessoa and papel <> 'dono';
  else
    update public.cofre_pessoas set papel = p_papel where user_id = p_pessoa and papel <> 'dono';
  end if;
end $$;

-- Pasta retirada da lista sai da nuvem. Os arquivos no PC do dono não são tocados.
create or replace function public.cofre_definir_pastas(p_pastas text[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.cofre_papel() is distinct from 'dono' then raise exception 'COFRE_SEM_PERMISSAO'; end if;
  if exists (select 1 from unnest(p_pastas) x where x is null or not public.cofre_caminho_ok(x) or x ~ '^0[56] ' or lower(x) = 'anexos') then
    raise exception 'COFRE_PASTA';
  end if;
  delete from public.cofre_pastas a where not (a.pasta = any (p_pastas));
  insert into public.cofre_pastas (pasta) select distinct x from unnest(p_pastas) x on conflict do nothing;
  delete from public.cofre_notas n where not exists (select 1 from public.cofre_pastas a where starts_with(n.caminho, a.pasta || '/'));
end $$;

-- Salvar com número de versão. Se alguém salvou antes, guarda as duas versões.
create or replace function public.cofre_salvar(p_caminho text, p_conteudo text, p_base bigint default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  n public.cofre_notas;
  v_nome text;
  v_raiz text;
  v_copia text;
  i int := 1;
begin
  if coalesce(public.cofre_papel(), '') not in ('editar', 'dono') then raise exception 'COFRE_SEM_PERMISSAO'; end if;
  if p_caminho is null or p_conteudo is null or not public.cofre_caminho_ok(p_caminho) or lower(right(p_caminho, 3)) <> '.md' then raise exception 'COFRE_NOME'; end if;
  if octet_length(p_conteudo) > 500000 then raise exception 'COFRE_GRANDE'; end if;
  if not exists (select 1 from public.cofre_pastas a where starts_with(p_caminho, a.pasta || '/')) then raise exception 'COFRE_PASTA'; end if;
  select nome into v_nome from public.cofre_pessoas where user_id = auth.uid();
  perform pg_advisory_xact_lock(hashtextextended(lower(p_caminho), 0));
  select * into n from public.cofre_notas where lower(caminho) = lower(p_caminho) for update;

  if not found then
    insert into public.cofre_notas (caminho, conteudo, autor_nome) values (p_caminho, p_conteudo, v_nome) returning * into n;
    return jsonb_build_object('status', 'salva', 'nota', to_jsonb(n));
  end if;
  if not n.apagada and n.conteudo = p_conteudo then
    return jsonb_build_object('status', 'igual', 'nota', to_jsonb(n));
  end if;
  if n.apagada or n.versao = p_base then
    update public.cofre_notas set caminho = p_caminho, conteudo = p_conteudo, versao = n.versao + 1, apagada = false, autor_nome = v_nome, atualizado_em = now()
      where id = n.id returning * into n;
    return jsonb_build_object('status', 'salva', 'nota', to_jsonb(n));
  end if;

  v_raiz := left(p_caminho, length(p_caminho) - 3);
  v_raiz := left(v_raiz, 130) || ' (versão de ' || btrim(left(regexp_replace(translate(v_nome, '\/:*?"<>|#^[]', ''), '[[:cntrl:]]', '', 'g'), 24), ' .')
    || ', ' || to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM-DD HH24"h"MI');
  v_copia := v_raiz || ').md';
  while exists (select 1 from public.cofre_notas where lower(caminho) = lower(v_copia)) loop
    i := i + 1;
    v_copia := v_raiz || ' ' || i || ').md';
  end loop;
  insert into public.cofre_notas (caminho, conteudo, autor_nome) values (v_copia, p_conteudo, v_nome);
  return jsonb_build_object('status', 'copia', 'copia', v_copia, 'nota', to_jsonb(n));
end $$;

-- Apagar só funciona na versão que a pessoa estava vendo.
create or replace function public.cofre_apagar(p_caminho text, p_base bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare n public.cofre_notas;
begin
  if coalesce(public.cofre_papel(), '') not in ('editar', 'dono') then raise exception 'COFRE_SEM_PERMISSAO'; end if;
  select * into n from public.cofre_notas where lower(caminho) = lower(p_caminho) for update;
  if not found then return jsonb_build_object('status', 'sumiu'); end if;
  if n.apagada then return jsonb_build_object('status', 'igual', 'nota', to_jsonb(n)); end if;
  if n.versao is distinct from p_base then return jsonb_build_object('status', 'mudou', 'nota', to_jsonb(n)); end if;
  update public.cofre_notas set conteudo = '', apagada = true, versao = n.versao + 1,
    autor_nome = (select nome from public.cofre_pessoas where user_id = auth.uid()), atualizado_em = now()
    where id = n.id returning * into n;
  return jsonb_build_object('status', 'apagada', 'nota', to_jsonb(n));
end $$;

revoke execute on function public.cofre_caminho_ok(text), public.cofre_papel(), public.cofre_pedir_acesso(), public.cofre_definir_papel(uuid, text),
  public.cofre_definir_pastas(text[]), public.cofre_salvar(text, text, bigint), public.cofre_apagar(text, bigint) from public, anon;
grant execute on function public.cofre_papel(), public.cofre_pedir_acesso(), public.cofre_definir_papel(uuid, text),
  public.cofre_definir_pastas(text[]), public.cofre_salvar(text, text, bigint), public.cofre_apagar(text, bigint) to authenticated;

do $$ begin alter publication supabase_realtime add table public.cofre_notas; exception when duplicate_object then null; end $$;
do $$ begin alter publication supabase_realtime add table public.cofre_pastas; exception when duplicate_object then null; end $$;
do $$ begin alter publication supabase_realtime add table public.cofre_pessoas; exception when duplicate_object then null; end $$;

insert into public.cofre_pessoas (user_id, nome, email, papel)
  select id, left(coalesce(nullif(btrim(raw_user_meta_data->>'nome'), ''), split_part(email, '@', 1)), 60), email, 'dono'
  from auth.users where id = '${donoId}'
  on conflict (user_id) do update set papel = 'dono';
insert into public.cofre_pastas (pasta) values ${PASTAS_INICIAIS.map(p => `('${p}')`).join(', ')} on conflict do nothing;

notify pgrst, 'reload schema';
`;
}
