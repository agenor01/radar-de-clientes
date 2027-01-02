// Leitura e gravação no disco, decisões da sincronização e exibição da nota.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { planejar, temSegredo } from '../app/js/cofre-plano.js';
import { mostrarNota } from '../app/js/cofre-md.js';
const { criarDisco } = createRequire(import.meta.url)('../cofre-disco.js');

function cofreFalso() {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'cofre-')), copias = path.join(raiz, '..', path.basename(raiz) + '-copias');
  const por = (p, t) => { const a = path.join(raiz, p); fs.mkdirSync(path.dirname(a), { recursive: true }); fs.writeFileSync(a, t); };
  por('.obsidian/app.json', '{}'); por('02 Ideias/a.md', 'um'); por('02 Ideias/sub/b.md', 'dois'); por('02 Ideias/x.bat', 'del'); por('03 Referências/Grafo/g.html', '<b>');
  por('02 Ideias/bin.md', Buffer.from([0xff, 0xfe, 0, 1])); por('06 Regras/Geral.md', 'regra'); por('01 Projetos/p1/p1.md', 'x'); por('01 Projetos/p2/p2.md', 'x'); por('05 Painéis/p.md', 'x'); por('Anexos/z.md', 'x');
  return { raiz, copias, por, ler: p => fs.readFileSync(path.join(raiz, p), 'utf8'), tem: p => fs.existsSync(path.join(raiz, p)), disco: criarDisco({ raiz, copias, pastas: ['02 Ideias', '03 Referências', '06 Regras', '02 Ideias/..'] }) };
}

test('disco: só lê .md das pastas liberadas, nunca as regras', () => {
  const c = cofreFalso(), r = c.disco.ler();
  assert.deepEqual(r.notas.map(n => n.caminho).sort(), ['02 Ideias/a.md', '02 Ideias/sub/b.md']);
  assert.deepEqual(r.ignoradas.map(i => i.caminho), ['02 Ideias/bin.md']);
  assert.deepEqual(c.disco.candidatas().sort(), ['01 Projetos/p1', '01 Projetos/p2', '02 Ideias', '03 Referências']);
});

test('disco: não grava fora, nem por cima do que mudou', () => {
  const c = cofreFalso();
  for (const p of ['06 Regras/Geral.md', '02 Ideias/../06 Regras/Geral.md', '02 Ideias\\..\\06 Regras\\Geral.md', '02 Ideias/x.bat', '02 Ideias/x.bat.', '02 Ideias/a.md:oculto.md', '../fora.md', 'C:/x.md', '.obsidian/x.md', '01 Projetos/p1/p1.md', '02 Ideias/nul.md'])
    assert.throws(() => c.disco.gravar(p, 'x', null), /liberadas/, p);
  assert.equal(c.disco.gravar('02 Ideias/a.md', 'novo', 'outra coisa').ok, false);
  assert.equal(c.disco.gravar('02 Ideias/a.md', 'novo', null).ok, false);
  assert.equal(c.disco.gravar('02 Ideias/a.md', 'novo', 'um').ok, true);
  assert.equal(c.ler('02 Ideias/a.md'), 'novo');
  const dia = path.join(c.copias, fs.readdirSync(c.copias)[0], '02 Ideias');
  assert.equal(fs.readFileSync(path.join(dia, fs.readdirSync(dia)[0]), 'utf8'), 'um', 'guardou a cópia antiga');
  assert.equal(c.disco.gravar('02 Ideias/nova/n.md', 'n', null).ok, true);
  assert.equal(c.disco.lixeira('02 Ideias/a.md', 'novo').ok, true);
  assert.ok(!c.tem('02 Ideias/a.md') && c.tem('.trash/02 Ideias/a.md'));
});

test('disco: atalho de pasta não leva para fora do cofre', () => {
  const c = cofreFalso(), fora = fs.mkdtempSync(path.join(os.tmpdir(), 'fora-')); fs.writeFileSync(path.join(fora, 's.md'), 'segredo');
  fs.symlinkSync(fora, path.join(c.raiz, '02 Ideias', 'atalho'), 'junction');
  assert.ok(!c.disco.ler().notas.some(n => n.conteudo === 'segredo'));
  assert.throws(() => c.disco.gravar('02 Ideias/atalho/n.md', 'x', null), /atalho/);
});

test('plano: cada combinação faz a coisa certa', () => {
  const m = o => new Map(o ? [['k', { caminho: 'K', ...o }]] : []);
  const t = (l, r, b) => planejar(m(l), m(r), m(b)).map(a => a.tipo).join();
  const L = c => ({ conteudo: c }), R = (c, versao = 1, apagada = false) => ({ conteudo: c, versao, apagada });
  assert.equal(t(L('a'), R('a'), R('a')), '');
  assert.equal(t(L('a'), null, null), 'enviar');
  assert.equal(t(null, R('a'), null), 'baixar');
  assert.equal(t(L('b'), R('a'), R('a')), 'enviar');
  assert.equal(t(L('a'), R('b', 2), R('a')), 'baixar');
  assert.equal(t(null, R('a'), R('a')), 'apagarNuvem');
  assert.equal(t(null, R('b', 2), R('a')), 'baixar', 'apagou aqui mas alguém editou: volta');
  assert.equal(t(L('a'), R('', 2, true), R('a')), 'lixeira');
  assert.equal(t(L('c'), R('', 2, true), R('a')), 'enviar', 'apagaram lá mas mudou aqui: fica');
  assert.equal(t(L('a'), R('', 2, true), null), 'enviar');
  assert.equal(t(L('a'), R('a', 3), null), 'anotar');
  assert.equal(t(null, R('', 2, true), R('a')), 'esquecer');
  assert.equal(t(null, null, R('a')), 'esquecer');
  assert.equal(planejar(m(L('c')), m(R('b', 2)), m(R('a')))[0].base, 1, 'conflito vai com a versão velha');
  assert.equal(planejar(m(L('c')), m(R('b', 2)), m(null))[0].base, 0);
});

test('segredo é segurado, texto comum passa', () => {
  for (const s of ['AIza' + 'B'.repeat(35), 'token: ab12cd34ef56gh78', 'sb_secret_abcdefghijkl', '**senha**: Abcd1234efgh', '1234567890:' + 'a'.repeat(35), '-----BEGIN RSA PRIVATE KEY-----']) assert.ok(temSegredo(s), s);
  for (const s of ['o token fica em chave\\github.txt', 'senha: a de sempre', 'link: https://developers.google.com/drive', 'api key: veja o painel']) assert.ok(!temSegredo(s), s);
});

test('nota maliciosa aparece como texto', () => {
  const h = mostrarNota(['---', 'link: https://a.test/?q="><script>1</script>', '"><img src=x>: v', '---', '<img src=x onerror=alert(1)>', '[x](javascript:alert(1))', '[y](https://b.test/"onmouseover="alert(1))', '[[a" onclick="alert(1)|b]]',
    '`<script>`', '![p](https://rastreio.test/p.png)', '```html', '</pre><script>alert(1)</script>', '```', '| a | b |', '|---|---|', '| <i>x</i> | [[n\\|m]] |', '> [!tip] <svg/onload=1>', '\u00010\u0002 https://c.test/?a=1&b=2.'].join('\n'));
  assert.ok(!/<(script|img|svg|i>x)/i.test(h), h);
  // Fora de texto, os únicos atributos são os que o próprio app escreve.
  const nomes = [...h.matchAll(/<\w+((?:\s+[\w-]+="[^"]*")*)\s*>/g)].flatMap(m => [...m[1].matchAll(/([\w-]+)="[^"]*"/g)].map(x => x[1]));
  assert.ok(nomes.every(n => ['class', 'type', 'data-wiki', 'data-url', 'href', 'title', 'style'].includes(n)), nomes.join());
  assert.ok(!/href="(?!https?:)/.test(h)); assert.match(h, /href="https:\/\/c\.test\/\?a=1&amp;b=2"/);
  assert.equal((h.match(/</g) || []).length, (h.match(/<\/?[a-z][a-z0-9]*(\s+[\w-]+="[^"]*")*\s*>/g) || []).length, 'todo < é de uma tag do app');
});
test('markdown comum', () => {
  const h = mostrarNota('---\ntipo: ideia\ntags: [a, b]\nvazio:\nlista:\n  - "[[x]]"\n---\n## Título\n\n- [ ] fazer\n- [x] feito\n1. um **forte** e *leve* snake_case_aqui\n\n%% oculto %%\ntexto');
  for (const x of ['<dd>ideia</dd>', '<dd>a, b</dd>', 'data-wiki="x"', '<h4>Título</h4>', '☐', '☑', '<b>forte</b>', '<i>leve</i>', 'snake_case_aqui']) assert.ok(h.includes(x), x + '\n' + h);
  assert.ok(!h.includes('oculto') && !h.includes('vazio'));
});

test('orluva: o nome mudou, mas os dados e o instalador continuam achando o Radar antigo', () => {
  const ler = p => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8'), main = ler('main.js');
  assert.ok(main.indexOf("app.setPath('userData', path.join(app.getPath('appData'), 'Radar de Clientes'))") > 0);
  assert.ok(main.indexOf("app.setPath('userData'") < main.indexOf('app.whenReady'));
  assert.match(ler('build/instalador.nsi'), /InstallDirRegKey HKCU "Software\\RadarDeClientes" "Pasta"/);
  assert.match(ler('.github/workflows/release.yml'), /gh release create .* Orluva-Instalador\.exe Radar-de-Clientes-Instalador\.exe/);
});

test('telas: nada de onclick no HTML, que a política de segurança do app bloqueia', () => {
  const js = new URL('../app/js/', import.meta.url);
  for (const f of fs.readdirSync(js)) assert.doesNotMatch(fs.readFileSync(new URL(f, js), 'utf8'), /\son[a-z]+="/, f);
});
