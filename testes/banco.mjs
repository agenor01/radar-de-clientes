// Banco de teste: Postgres de verdade (PGlite) com o mínimo do Supabase (auth, papéis e publicação).
// Uso: definir PGLITE com a pasta do pacote @electric-sql/pglite.
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { sqlCofre } from '../app/js/cofre-sql.js';

export const DONO = '11111111-1111-4111-8111-111111111111';
export const AMIGA = '22222222-2222-4222-8222-222222222222';
export const LEITOR = '33333333-3333-4333-8333-333333333333';
export const FORA = '44444444-4444-4444-8444-444444444444';

export async function criarBanco({ instalar = true } = {}) {
  const { PGlite } = await import(pathToFileURL(path.join(process.env.PGLITE, 'dist', 'index.js')));
  const db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth; grant usage on schema auth to anon, authenticated;
    create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}');
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    alter default privileges in schema public grant all on tables to anon, authenticated;
    alter default privileges in schema public grant execute on functions to anon, authenticated;
    grant usage on schema public to anon, authenticated;
    create publication supabase_realtime;
    insert into auth.users values
      ('${DONO}', 'dono@teste.test', '{"nome":"Rui Dono"}'), ('${AMIGA}', 'amiga@teste.test', '{"nome":"Bia/..Silva"}'),
      ('${LEITOR}', 'leitor@teste.test', '{}'), ('${FORA}', 'fora@teste.test', '{"nome":"Estranho"}');`);
  if (instalar) { await db.exec(sqlCofre(DONO)); await db.exec(sqlCofre(DONO)); } // duas vezes: precisa aguentar rodar de novo
  // Roda uma consulta como se fosse aquela pessoa pela API do Supabase.
  let fila = Promise.resolve();
  const como = (id, sql, params = []) => {
    const r = fila.then(() => db.transaction(async tx => {
      await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [id || '']);
      await tx.exec(`set local role ${id ? 'authenticated' : 'anon'}`);
      return (await tx.query(sql, params)).rows;
    }));
    fila = r.catch(() => {});
    return r;
  };
  return { db, como };
}
