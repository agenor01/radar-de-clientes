// Decide o que fazer com cada nota comparando três lados:
// o arquivo no PC, a nota na nuvem e como as duas estavam na última sincronização (base).
export const chave = p => p.toLowerCase();

// locais: Map(chave → {caminho, conteudo}) · nuvem: Map(chave → {caminho, conteudo, versao, apagada}) · base: idem {caminho, conteudo, versao}
export function planejar(locais, nuvem, base) {
  const acoes = [];
  for (const k of new Set([...locais.keys(), ...nuvem.keys(), ...base.keys()])) {
    const l = locais.get(k), r = nuvem.get(k), b = base.get(k);
    const viva = r && !r.apagada;
    if (!l && !viva) { if (b) acoes.push({ tipo: 'esquecer', k }); continue; }
    if (l && viva && l.conteudo === r.conteudo) { if (!b || b.versao !== r.versao || b.conteudo !== r.conteudo) acoes.push({ tipo: 'anotar', k, nota: r }); continue; }
    if (!l) {
      // Sumiu do PC: só apaga na nuvem se ninguém mexeu nela depois.
      if (b && b.versao === r.versao) acoes.push({ tipo: 'apagarNuvem', k, caminho: r.caminho, base: b.versao });
      else acoes.push({ tipo: 'baixar', k, nota: r, esperado: null });
      continue;
    }
    const mudouAqui = !b || b.conteudo !== l.conteudo;
    if (!viva) {
      if (r && b && !mudouAqui) acoes.push({ tipo: 'lixeira', k, caminho: l.caminho, esperado: l.conteudo });
      else acoes.push({ tipo: 'enviar', k, caminho: l.caminho, conteudo: l.conteudo, base: null });
      continue;
    }
    if (b && !mudouAqui) acoes.push({ tipo: 'baixar', k, nota: r, esperado: l.conteudo, local: l.caminho });
    else acoes.push({ tipo: 'enviar', k, caminho: l.caminho, conteudo: l.conteudo, base: b ? b.versao : 0 }); // versão velha: a nuvem guarda as duas
  }
  return acoes;
}

// Apagar muita coisa de uma vez costuma ser pasta movida ou renomeada: melhor perguntar.
export const LIMITE_APAGAR = 5;

// Nota com cara de senha ou chave não sobe.
const SEGREDOS = [
  /AIza[\w-]{30,}/, /\bgh[pousr]_\w{30,}/, /\bgithub_pat_\w{30,}/, /\bsk-[\w-]{20,}/, /\bsb_secret_[\w-]{10,}/, /\bAKIA[0-9A-Z]{16}\b/,
  /\bxox[abprs]-[\w-]{10,}/, /\b\d{8,10}:[\w-]{35}\b/, /\beyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]{10,}/, /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\b(senha|password|passwd|token|api[ _-]?key|secret|client[ _-]?secret)\b["'`*]*\s*[:=]\s*["'`]?(?=\S*\d)(?=\S*[a-z])[^\s"'`]{12,}/i
];
export const temSegredo = t => SEGREDOS.some(r => r.test(t));
