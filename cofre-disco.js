// Acesso ao cofre do Obsidian neste PC. Só mexe em .md dentro das pastas liberadas.
// Estas travas valem mesmo se a nuvem mandar um caminho errado.
const fs = require('fs');
const path = require('path');

const LIMITE = 500000;
const NUNCA = /^(0[56] |anexos(\/|$)|\.)/i; // painéis, regras do Claude, anexos e pastas escondidas

function caminhoOk(p) {
  return typeof p === 'string' && p.length > 0 && p.length <= 200
    && !/[\\:*?"<>|\u0000-\u001f\u007f]/.test(p) && !NUNCA.test(p)
    && p.split('/').every(s => s && !/^[. ]|[. ]$/.test(s) && !/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(s));
}
const notaOk = (p, pastas) => caminhoOk(p) && /\.md$/i.test(p) && pastas.some(a => caminhoOk(a) && p.startsWith(a + '/'));

function criarDisco({ raiz, pastas, copias }) {
  pastas = (pastas || []).filter(caminhoOk);
  const abs = p => path.join(raiz, ...p.split('/'));

  // Atalho de pasta (link simbólico) poderia levar a gravação para fora do cofre.
  function semAtalho(p) {
    let atual = raiz;
    for (const s of p.split('/')) {
      atual = path.join(atual, s);
      let st; try { st = fs.lstatSync(atual); } catch { return true; }
      if (st.isSymbolicLink()) return false;
    }
    return true;
  }
  function conferir(p) {
    if (!notaOk(p, pastas)) throw new Error('Caminho fora das pastas liberadas.');
    if (!semAtalho(p)) throw new Error('Essa pasta é um atalho e não pode ser usada.');
    return abs(p);
  }
  const lerTexto = arq => { try { return fs.readFileSync(arq, 'utf8'); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } };

  return {
    // Pastas que o dono pode liberar. Em "01 Projetos" cada projeto é liberado separado.
    candidatas() {
      const dirs = d => fs.readdirSync(abs(d || '.'), { withFileTypes: true }).filter(x => x.isDirectory()).map(x => (d ? d + '/' : '') + x.name).filter(caminhoOk);
      return fs.readdirSync(raiz, { withFileTypes: true }).filter(x => x.isDirectory()).map(x => x.name).filter(caminhoOk)
        .flatMap(d => d === '01 Projetos' ? dirs(d) : [d]);
    },
    ler() {
      const notas = [], ignoradas = [], faltando = [];
      const andar = rel => {
        for (const x of fs.readdirSync(abs(rel), { withFileTypes: true })) {
          const p = rel + '/' + x.name;
          if (x.isDirectory()) { if (caminhoOk(p)) andar(p); continue; }
          if (!x.isFile() || !/\.md$/i.test(x.name)) continue;
          if (!caminhoOk(p)) { ignoradas.push({ caminho: p, motivo: 'nome que não funciona em todo Windows' }); continue; }
          const buf = fs.readFileSync(abs(p));
          if (buf.length > LIMITE) { ignoradas.push({ caminho: p, motivo: 'maior que 500 KB' }); continue; }
          const conteudo = buf.toString('utf8');
          if (conteudo.includes('\u0000') || !Buffer.from(conteudo, 'utf8').equals(buf)) { ignoradas.push({ caminho: p, motivo: 'não é um texto válido' }); continue; }
          notas.push({ caminho: p, conteudo });
        }
      };
      for (const a of pastas) {
        if (!semAtalho(a) || !fs.existsSync(abs(a))) { faltando.push(a); continue; }
        andar(a);
      }
      return { notas, ignoradas, faltando };
    },
    // "esperado" é o que o arquivo tinha na última leitura (null = não existia). Se mudou, não grava por cima.
    gravar(p, conteudo, esperado) {
      const arq = conferir(p);
      if (typeof conteudo !== 'string' || Buffer.byteLength(conteudo) > LIMITE) throw new Error('Nota grande demais.');
      const antes = lerTexto(arq);
      if (antes !== (esperado ?? null)) return { ok: false };
      if (antes) {
        const agora = new Date(), z = n => String(n).padStart(2, '0');
        const dia = `${agora.getFullYear()}-${z(agora.getMonth() + 1)}-${z(agora.getDate())}`;
        const copia = path.join(copias, dia, ...p.split('/')).replace(/\.md$/i, ` ${z(agora.getHours())}h${z(agora.getMinutes())}m${z(agora.getSeconds())}.md`);
        fs.mkdirSync(path.dirname(copia), { recursive: true });
        fs.writeFileSync(copia, antes);
      }
      fs.mkdirSync(path.dirname(arq), { recursive: true });
      fs.writeFileSync(arq, conteudo);
      return { ok: true };
    },
    // Vai para a lixeira do Obsidian (.trash), nunca some de vez.
    lixeira(p, esperado) {
      const arq = conferir(p);
      if (lerTexto(arq) !== esperado) return { ok: false };
      const destino = path.join(raiz, '.trash', ...p.split('/'));
      fs.mkdirSync(path.dirname(destino), { recursive: true });
      let d = destino; for (let i = 2; fs.existsSync(d); i++) d = destino.replace(/\.md$/i, ` ${i}.md`);
      fs.renameSync(arq, d);
      return { ok: true };
    },
    vigiar(aviso) {
      let t = null;
      const w = fs.watch(raiz, { recursive: true }, (_, nome) => {
        const p = String(nome || '').replace(/\\/g, '/');
        if (p && !pastas.some(a => p === a || p.startsWith(a + '/'))) return;
        clearTimeout(t); t = setTimeout(aviso, 800);
      });
      w.on('error', () => {});
      return () => { clearTimeout(t); w.close(); };
    }
  };
}

// Cópias de segurança com mais de 30 dias saem.
function limparCopias(copias) {
  let dias; try { dias = fs.readdirSync(copias); } catch { return; }
  for (const d of dias) if (/^\d{4}-\d\d-\d\d$/.test(d) && Date.now() - new Date(d).getTime() > 30 * 86400000) fs.rmSync(path.join(copias, d), { recursive: true, force: true });
}

module.exports = { criarDisco, limparCopias, caminhoOk, notaOk };
