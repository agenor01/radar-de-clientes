// Permissões do Cofre num Postgres de verdade. Rodar: node --test testes
import test from 'node:test';
import assert from 'node:assert/strict';
import { criarBanco, DONO, AMIGA, LEITOR, FORA } from './banco.mjs';

const { como } = await criarBanco();
const salvar = async (quem, caminho, texto, base = null) => (await como(quem, 'select public.cofre_salvar($1,$2,$3) r', [caminho, texto, base]))[0].r;
const apagar = async (quem, caminho, base) => (await como(quem, 'select public.cofre_apagar($1,$2) r', [caminho, base]))[0].r;
const papel = (quem, alvo, p) => como(quem, 'select public.cofre_definir_papel($1,$2)', [alvo, p]);
const notas = quem => como(quem, 'select * from public.cofre_notas order by caminho');

test('quem não foi liberado não vê nem escreve nada', async () => {
  await salvar(DONO, '02 Ideias/a.md', 'um');
  assert.equal((await notas(FORA)).length, 0);
  assert.equal((await como(FORA, 'select * from public.cofre_pessoas')).length, 0);
  await assert.rejects(salvar(FORA, '02 Ideias/x.md', 'x'), /COFRE_SEM_PERMISSAO/);
  await assert.rejects(apagar(FORA, '02 Ideias/a.md', 1), /COFRE_SEM_PERMISSAO/);
  await assert.rejects(notas(null), /permission denied/);
  await assert.rejects(como(null, 'select public.cofre_pedir_acesso()'), /permission denied/);
});

test('pedido entra pendente e só o dono libera', async () => {
  for (const p of [AMIGA, LEITOR, FORA]) assert.equal((await como(p, 'select public.cofre_pedir_acesso() r'))[0].r, 'pendente');
  assert.equal((await notas(AMIGA)).length, 0);
  await assert.rejects(papel(AMIGA, AMIGA, 'editar'), /COFRE_SEM_PERMISSAO/);
  await papel(DONO, AMIGA, 'editar'); await papel(DONO, LEITOR, 'ler');
  await assert.rejects(papel(DONO, AMIGA, 'dono'), /COFRE_PAPEL/);
  assert.equal((await notas(AMIGA)).length, 1);
  assert.equal((await como(AMIGA, 'select * from public.cofre_pessoas')).length, 1, 'só vê a própria linha');
  assert.equal((await como(DONO, 'select * from public.cofre_pessoas')).length, 4);
});

test('leitor só lê e ninguém escreve direto na tabela', async () => {
  assert.equal((await notas(LEITOR)).length, 1);
  await assert.rejects(salvar(LEITOR, '02 Ideias/a.md', 'hack', 1), /COFRE_SEM_PERMISSAO/);
  for (const q of ["update public.cofre_notas set conteudo='x'", 'delete from public.cofre_notas', "insert into public.cofre_notas(caminho) values ('02 Ideias/z.md')",
    "update public.cofre_pessoas set papel='dono'", "insert into public.cofre_pastas values ('06 Regras')", 'truncate public.cofre_notas'])
    for (const p of [AMIGA, LEITOR, DONO]) await assert.rejects(como(p, q), /permission denied/, q);
});

test('caminho perigoso ou pasta não liberada é recusado', async () => {
  for (const c of ['06 Regras/Geral.md', '01 Projetos/conta/conta.md', '02 Ideias.md', '02 ideias/a.md']) await assert.rejects(salvar(AMIGA, c, 'x'), /COFRE_PASTA/, c);
  for (const c of ['02 Ideias/../06 Regras/Geral.md', '02 Ideias/.oculto.md', '02 Ideias/a\\..\\b.md', '02 Ideias/a.bat', '02 Ideias/con.md', '02 Ideias/a:b.md', '02 Ideias//a.md', '/02 Ideias/a.md', '02 Ideias/a\n.md', '02 Ideias/x /a.md', ''])
    await assert.rejects(salvar(AMIGA, c, 'x'), /COFRE_NOME/, JSON.stringify(c));
  await assert.rejects(salvar(AMIGA, '02 Ideias/g.md', 'x'.repeat(500001)), /COFRE_GRANDE/);
  for (const p of ['06 Regras', '05 Painéis', '.obsidian', '02 Ideias/..', 'Anexos', '']) await assert.rejects(como(DONO, 'select public.cofre_definir_pastas($1)', [[p]]), /COFRE_PASTA/, p);
  await assert.rejects(como(AMIGA, 'select public.cofre_definir_pastas($1)', [['01 Projetos/conta']]), /COFRE_SEM_PERMISSAO/);
});

test('duas pessoas salvando juntas: as duas versões ficam', async () => {
  const a = await salvar(AMIGA, '02 Ideias/a.md', 'da Bia', 1);
  assert.equal(a.status, 'salva'); assert.equal(a.nota.versao, 2);
  const b = await salvar(DONO, '02 Ideias/a.md', 'do Rui', 1);
  assert.equal(b.status, 'copia'); assert.equal(b.nota.conteudo, 'da Bia');
  assert.match(b.copia, /^02 Ideias\/a \(versão de Rui Dono, \d{4}-\d\d-\d\d \d\dh\d\d\)\.md$/);
  const c = await salvar(DONO, '02 Ideias/a.md', 'do Rui 2', 1);
  assert.notEqual(c.copia, b.copia);
  const d = await salvar(AMIGA, '02 Ideias/a.md', 'velha', 1);
  assert.match(d.copia, /versão de Bia\.\.Silva,/);
  assert.equal((await salvar(DONO, '02 Ideias/A.md', 'da Bia')).status, 'igual', 'maiúscula é o mesmo arquivo no Windows');
});

test('apagar só na versão vista, e dá para desfazer', async () => {
  assert.equal((await apagar(AMIGA, '02 Ideias/a.md', 1)).status, 'mudou');
  const r = await apagar(AMIGA, '02 Ideias/a.md', 2);
  assert.equal(r.status, 'apagada'); assert.equal(r.nota.conteudo, '');
  const v = await salvar(AMIGA, '02 Ideias/a.md', 'da Bia', r.nota.versao);
  assert.equal(v.status, 'salva'); assert.equal(v.nota.apagada, false);
});

test('tirar pasta e tirar pessoa corta o acesso', async () => {
  await salvar(DONO, '03 Referências/r.md', 'ref');
  await como(DONO, 'select public.cofre_definir_pastas($1)', [['02 Ideias', '01 Projetos/ytbaixar']]);
  assert.ok((await notas(DONO)).every(n => n.caminho.startsWith('02 Ideias/')));
  assert.equal((await salvar(AMIGA, '01 Projetos/ytbaixar/n.md', 'ok')).status, 'salva');
  await assert.rejects(salvar(AMIGA, '01 Projetos/ytbaixar2/n.md', 'x'), /COFRE_PASTA/);
  await papel(DONO, AMIGA, 'remover'); await papel(DONO, DONO, 'remover');
  assert.equal((await notas(AMIGA)).length, 0);
  assert.ok((await notas(DONO)).length > 0, 'o dono não consegue se tirar sem querer');
});
