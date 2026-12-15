// Botão "Procurar atualizações": confere a versão no GitHub e baixa a interface nova.
import { VERSAO } from './versao.js';
import { toast } from './util.js';

const FONTE = 'https://raw.githubusercontent.com/agenor01/radar-de-clientes/main/app/versao.json';
export { VERSAO };

export async function procurarAtualizacao() {
  let remoto;
  try {
    const r = await fetch(FONTE + '?t=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    remoto = await r.json();
  } catch { toast('Não consegui procurar atualizações. Confira a internet.', { err: true }); return 'erro'; }
  if (!remoto.versao || remoto.versao <= VERSAO) { toast(`Você já está na versão mais nova (${VERSAO}).`, { icon: 'check' }); return 'em-dia'; }
  const notas = remoto.notas ? ': ' + remoto.notas : '';
  if (window.radar.verificarAtualizacao) {
    const st = await window.radar.verificarAtualizacao();
    if (st === 'baixada' || st === 'casca') return st; // o aviso com "Reiniciar agora" já aparece sozinho
    if (st === 'em-dia' || st === 'pronta') { toast(`Atualização ${remoto.versao} já baixada${notas}.`, { icon: 'download', ms: 600000, acao: ['Reiniciar agora', () => window.radar.reiniciar()] }); return 'pronta'; }
    if (st === 'ocupado') { toast('A atualização já está sendo baixada. O aviso aparece em instantes.', { icon: 'download' }); return st; }
    toast('Não consegui baixar a atualização agora. Tente de novo.', { err: true }); return 'erro';
  }
  // Versões antigas do programa só baixam ao abrir: reinicia e ele baixa sozinho.
  toast(`Versão ${remoto.versao} disponível${notas}. Reinicie: o app baixa sozinho ao abrir e avisa quando estiver pronta.`, { icon: 'download', ms: 600000, acao: ['Reiniciar agora', () => window.radar.reiniciar()] });
  return 'disponivel';
}
