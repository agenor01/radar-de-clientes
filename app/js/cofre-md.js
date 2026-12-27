// Mostra uma nota do Obsidian na tela. Todo texto é escapado antes: HTML escrito na nota aparece como texto, nunca roda.
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function linha(txt) {
  const pecas = [], por = h => `\u0001${pecas.push(h) - 1}\u0002`;
  let t = esc(String(txt).replace(/[\u0001\u0002]/g, ''));
  t = t.replace(/`([^`]+)`/g, (_, c) => por(`<code>${c}</code>`));
  t = t.replace(/!\[\[([^\]]+)\]\]/g, (_, n) => por(`<span class="cf-anexo">Anexo no Obsidian: ${n.split('|')[0]}</span>`));
  t = t.replace(/\[\[([^\]|\\]+)(?:\\?\|([^\]]+))?\]\]/g, (_, alvo, nome) => por(`<button type="button" class="cf-link" data-wiki="${alvo}">${nome || alvo.split('#')[0].split('/').pop()}</button>`));
  t = t.replace(/!\[([^\]]*)\]\([^)\s]+\)/g, (_, alt) => por(`<span class="cf-anexo">Imagem${alt ? ': ' + alt : ' da internet, não carregada'}</span>`));
  t = t.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (_, nome, url) => por(`<a href="${url}" data-url="${url}" title="${url}">${nome}</a>`));
  t = t.replace(/https?:\/\/(?:(?!&(?:quot|#39|lt|gt);)[^\s<\u0001])+(?<![.,;:!?)])/g, url => por(`<a href="${url}" data-url="${url}">${url}</a>`));
  t = t.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/(^|[^\w*])\*([^*\s][^*]*)\*/g, '$1<i>$2</i>').replace(/(^|\W)_([^_\s][^_]*)_(?=\W|$)/g, '$1<i>$2</i>')
    .replace(/~~([^~]+)~~/g, '<s>$1</s>').replace(/==([^=]+)==/g, '<mark>$1</mark>');
  for (let i = 0; i < 5 && t.includes('\u0001'); i++) t = t.replace(/\u0001(\d+)\u0002/g, (_, n) => pecas[n]);
  return t;
}

export function separar(texto) {
  const m = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(texto);
  return m ? { props: m[1], corpo: texto.slice(m[0].length) } : { props: '', corpo: texto.replace(/^\uFEFF/, '') };
}
function propriedades(yaml) {
  const l = [];
  for (const x of yaml.split(/\r?\n/)) {
    const m = /^([^\s:#-][^:]*):\s*(.*)$/.exec(x);
    if (m) l.push([m[1], m[2] ? [m[2]] : []]);
    else if (l.length && /^\s*-\s+/.test(x)) l[l.length - 1][1].push(x.replace(/^\s*-\s+/, ''));
  }
  const limpa = v => v.replace(/^\[(?!\[)(.*)\]$/, '$1').replace(/["']/g, '').trim();
  const cheias = l.map(([k, v]) => [k, v.map(limpa).filter(Boolean).join(', ')]).filter(([, v]) => v);
  return cheias.length ? `<dl class="cf-props">${cheias.map(([k, v]) => `<div><dt>${esc(k.replace(/_/g, ' '))}</dt><dd>${linha(v)}</dd></div>`).join('')}</dl>` : '';
}

const ITEM = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
function blocos(ls) {
  const h = [];
  for (let i = 0; i < ls.length;) {
    const l = ls[i];
    let m;
    if (!l.trim()) { i++; continue; }
    if ((m = /^\s*(```+|~~~+)\s*(\S*)/.exec(l))) {
      const fim = m[1], c = []; i++;
      while (i < ls.length && !ls[i].trim().startsWith(fim)) c.push(ls[i++]);
      i++;
      h.push(/^(base|dataview|dataviewjs)$/.test(m[2]) ? '<p class="cf-anexo">Painel do Obsidian, só aparece no Obsidian.</p>' : `<pre>${esc(c.join('\n'))}</pre>`);
    } else if ((m = /^(#{1,6})\s+(.*)$/.exec(l))) { h.push(`<h${Math.min(6, m[1].length + 2)}>${linha(m[2])}</h${Math.min(6, m[1].length + 2)}>`); i++; }
    else if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(l)) { h.push('<hr>'); i++; }
    else if (/^\s*>/.test(l)) {
      const c = []; while (i < ls.length && /^\s*>/.test(ls[i])) c.push(ls[i++].replace(/^\s*>\s?/, ''));
      const cal = /^\[!(\w+)\][+-]?\s*(.*)$/.exec(c[0]);
      if (cal) c.shift();
      h.push(`<blockquote>${cal ? `<b>${linha(cal[2] || cal[1])}</b>` : ''}${blocos(c)}</blockquote>`);
    } else if (/^\s*\|/.test(l) && /^\s*\|?[\s:|-]+\|[\s:|-]*$/.test(ls[i + 1] || '')) {
      const cel = x => x.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map(c => linha(c.trim()));
      const cab = cel(l); i += 2; const cs = [];
      while (i < ls.length && /^\s*\|/.test(ls[i])) cs.push(cel(ls[i++]));
      h.push(`<div class="cf-tab"><table class="t"><thead><tr>${cab.map(c => `<th>${c}</th>`).join('')}</tr></thead><tbody>${cs.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
    } else if (ITEM.test(l)) {
      const it = []; while (i < ls.length && (m = ITEM.exec(ls[i]))) { it.push(m); i++; }
      h.push(`<ul class="cf-lista">${it.map(([, rec, marca, t]) => {
        const tar = /^\[( |x|X)\]\s*(.*)$/.exec(t), nivel = Math.min(6, Math.floor(rec.replace(/\t/g, '    ').length / 2));
        return `<li style="margin-left:${nivel * 10}px"><span class="cf-marca">${tar ? (tar[1] === ' ' ? '☐' : '☑') : /\d/.test(marca) ? esc(marca) : '•'}</span><span>${tar ? `<span class="cf-lido">${tar[1] === ' ' ? 'A fazer: ' : 'Feito: '}</span>` : ''}${linha(tar ? tar[2] : t)}</span></li>`;
      }).join('')}</ul>`);
    } else {
      const c = [l]; i++;
      while (i < ls.length && ls[i].trim() && !/^\s*(#{1,6}\s|>|```|~~~|\|)/.test(ls[i]) && !ITEM.test(ls[i])) c.push(ls[i++]);
      h.push(`<p>${c.map(linha).join('<br>')}</p>`);
    }
  }
  return h.join('');
}

export function mostrarNota(texto) {
  const { props, corpo } = separar(String(texto || '').replace(/\r\n/g, '\n'));
  return propriedades(props) + blocos(corpo.replace(/%%[\s\S]*?%%/g, '').split('\n'));
}
