// Diagnóstico de 1 página (A4) para mandar ao dono do negócio.
import { esc, nota } from './util.js';
import { store, me, getPrint } from './store.js';
import { presenca, problemasDo, textoProblema, PROBLEMAS, analiseRegras } from './avaliar.js';

const css = `@page{size:A4;margin:0}*{box-sizing:border-box;margin:0}body{font:13px/1.5 "Host Grotesk","Segoe UI",Arial,sans-serif;color:#0a0d18;background:#fff;-webkit-print-color-adjust:exact}
.pg{width:210mm;height:297mm;overflow:hidden;padding:14mm 15mm 10mm;display:flex;flex-direction:column;gap:6mm}
.top{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:1px solid #d9dde6;padding-bottom:6mm}
.k{font-size:12px;color:#565f75}
h1{font-size:30px;font-weight:300;line-height:1.15;margin:3px 0 4px;letter-spacing:-.025em}.sub{color:#454d61}
.score{text-align:right;min-width:34mm}.score b{display:block;font-size:46px;font-weight:300;letter-spacing:-.04em;line-height:1}.score b small{font-size:13px;letter-spacing:0;color:#565f75;font-weight:400;margin-left:4px}.score .k{margin-top:2mm}
h2{font-size:16px;font-weight:500;margin-bottom:3mm}.res{font-size:14px;color:#1b2033}
.probs{display:grid;gap:2mm}.p{display:grid;grid-template-columns:7mm 1fr;gap:2mm;align-items:start;padding:2.2mm 4mm;font-size:12px;border:1px solid #d9dde6;border-radius:8px}
.p i{width:6mm;height:6mm;border-radius:50%;background:#0a0d18;color:#fff;font-style:normal;font-weight:500;display:grid;place-items:center;font-size:11px}.p b{display:block}.p span{color:#454d61}
.shots{display:grid;grid-template-columns:1fr 1fr;gap:6mm}.shot{border:1px solid #d9dde6;border-radius:10px;padding:3mm;text-align:center}.shot img{height:62mm;width:auto;max-width:100%;object-fit:cover;object-position:top;border-radius:6px;border:1px solid #eceef3}
.shot .k{margin-bottom:2mm}.one{grid-template-columns:1fr}
.fix{display:grid;grid-template-columns:1fr 1fr;gap:2mm 6mm}.fix div{padding-left:5mm;position:relative}.fix div:before{content:"";position:absolute;left:0;top:6px;width:7px;height:7px;border-radius:50%;background:#0a0d18}
.foot{margin-top:auto;display:flex;justify-content:space-between;align-items:center;border-top:1px solid #d9dde6;padding-top:5mm;color:#454d61;font-size:12px}.foot b{color:#0a0d18}`;

const SOLUCAO = ['Site rápido e com cadeado de segurança', 'Feito primeiro para o celular', 'Botão de WhatsApp sempre à mão', 'Endereço, mapa e horário em um só lugar', 'Serviços e preços organizados', 'Título e descrição prontos para o Google'];

export async function gerarDiagnostico(l) {
  const pr = presenca(l), probs = problemasDo(l);
  const an = l.analise || analiseRegras(l);
  const n = pr === 'site' && l.avaliacao ? l.avaliacao.nota : pr === 'social' ? 3 : 0;
  const antes = await getPrint(l.id + ':antes'), depois = await getPrint(l.id + ':depois');
  const situ = pr === 'none' ? 'Sem site próprio' : pr === 'social' ? 'Só rede social' : l.avaliacao && l.avaliacao.down ? 'Site fora do ar' : 'Nota do site no celular';
  const shots = [antes && `<div class="shot"><div class="k">Hoje, no celular</div><img src="${antes}" alt="Print do site atual no celular"></div>`, depois && `<div class="shot"><div class="k">Como pode ficar</div><img src="${depois}" alt="Print da prévia no celular"></div>`].filter(Boolean);
  const contato = [store.settings.whats && 'WhatsApp ' + esc(store.settings.whats), store.settings.insta && esc(store.settings.insta)].filter(Boolean).join(' · ');
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Diagnóstico ${esc(l.nome)}</title><style>@font-face{font-family:"Host Grotesk";src:url("${new URL('vendor/fonts/host-grotesk-latin-wght-normal.woff2', document.baseURI)}");font-weight:300 800}${css}</style></head><body><div class="pg">
  <div class="top"><div><div class="k">Diagnóstico gratuito de presença online</div><h1>${esc(l.nome)}</h1><div class="sub">${esc([l.categoria, l.endereco].filter(Boolean).join(' · '))}</div><div class="sub">${new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' })}</div></div>
  <div class="score">${pr === 'site' && l.avaliacao && !l.avaliacao.down ? `<b>${nota(n)}<small>de 10</small></b>` : ''}<div class="k">${situ}</div></div></div>
  <div><h2>Resumo</h2><p class="res">${esc(an.resumo)}</p></div>
  ${probs.length ? `<div><h2>O que encontramos</h2><div class="probs">${probs.slice(0, 4).map((c, i) => `<div class="p"><i>${i + 1}</i><div><b>${esc(textoProblema(c, l))}</b><span>${esc(PROBLEMAS[c] ? PROBLEMAS[c].p : '')}</span></div></div>`).join('')}</div></div>` : ''}
  ${shots.length ? `<div class="shots ${shots.length === 1 ? 'one' : ''}">${shots.join('')}</div>` : ''}
  <div><h2>O que um site novo resolve</h2><div class="fix">${SOLUCAO.map(s => `<div>${s}</div>`).join('')}</div></div>
  <div class="foot"><div>Avaliação feita com o teste de celular do Google (PageSpeed Insights).</div><div style="text-align:right"><b>${esc(me())}</b><br>${contato}</div></div>
  </div></body></html>`;
  return window.radar.pdf(html, 'Diagnóstico ' + l.nome);
}
