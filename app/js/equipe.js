// Pessoas: foto de perfil e quem está online.
import { $, esc, icon, toast, quando, emit, painelLateral } from './util.js';
import { store, me, meuId, minhaFoto, salvarFoto, perfis, vistoEm } from './store.js';
import { avatar } from './leads.js';

// ---------- quem está online ----------
const ONDE = { painel: 'No Painel', buscar: 'Buscando negócios', funil: 'No Funil', conjuntos: 'Nos Conjuntos', mapa: 'No Mapa', cofre: 'No Cofre', metas: 'Nas Metas', ajustes: 'Nos Ajustes' };

function pessoas() {
  const m = new Map(perfis().map(p => [p.id, { id: p.id, nome: p.nome, visto: vistoEm(p.id) }]));
  for (const [id, p] of store.presentes) m.set(id, { id, nome: p.nome, on: true, onde: ONDE[p.tela] || 'Com o app aberto' }); // o app antigo não diz a tela
  const eu = { ...m.get(meuId()), id: meuId(), nome: me(), eu: true }; m.delete(eu.id);
  return [eu, ...[...m.values()].sort((a, b) => !!b.on - !!a.on || (b.visto || 0) - (a.visto || 0) || a.nome.localeCompare(b.nome))];
}
const linha = p => {
  const txt = p.eu && !minhaFoto() ? 'Colocar sua foto' : p.on ? p.onde : p.eu ? (store.mode === 'cloud' ? 'Sem conexão' : 'Trocar foto') : p.visto ? 'Saiu ' + quando(p.visto) : 'Offline';
  const dentro = `<span class="pes-foto">${avatar(p.nome, 'g')}${p.on ? '<i></i>' : ''}</span><span class="pes-txt"><b>${esc(p.nome.split(' ')[0])}${p.eu ? ' (você)' : ''}</b><small>${esc(txt)}</small></span>`;
  return p.eu ? `<button class="pes on" id="eu-foto" aria-label="Você: trocar foto de perfil">${dentro}</button>` : `<div class="pes ${p.on ? 'on' : ''}">${dentro}</div>`;
};
export function desenharEquipe(el, conectar) {
  const nuvem = store.mode === 'cloud', ps = nuvem ? pessoas() : [{ nome: me(), eu: true }], n = ps.filter(p => p.on).length;
  const focado = document.activeElement && document.activeElement.id === 'eu-foto';
  el.classList.toggle('preso', nuvem); // sempre à vista, mesmo na janela pequena
  el.innerHTML = nuvem
    ? `<div class="eq-h"><b>Equipe</b><span role="status">${store.conectado ? `${n} online` : 'Reconectando…'}</span></div><div class="eq-l">${ps.map(linha).join('')}</div>`
    : `<div class="eq-l">${linha(ps[0])}</div><p>Seus dados estão só neste PC. Conecte a nuvem grátis para dividir com sua equipe e ver quem está online.</p><button class="pri" style="width:100%" id="go-cloud">Conectar nuvem</button>`;
  $('#eu-foto').onclick = trocarFoto;
  if (focado) $('#eu-foto').focus();
  if (!nuvem) $('#go-cloud').onclick = conectar;
}

// ---------- foto de perfil ----------
const LADO = 256, MAX_MB = 20, MAX_PX = 12000;
// Lê o tipo e o tamanho nos primeiros bytes, sem confiar no nome do arquivo: barra SVG, programa com nome de foto e imagem gigante antes de abrir.
export function lerCabecalho(buf) {
  const v = new DataView(buf), n = v.byteLength, s = (i, t) => i + t.length <= n && [...t].every((c, k) => v.getUint8(i + k) === c.charCodeAt(0));
  if (n < 30) return null;
  if (s(0, '\x89PNG\r\n\x1a\n')) return { w: v.getUint32(16), h: v.getUint32(20) };
  if (s(0, 'RIFF') && s(8, 'WEBP')) {
    const u24 = i => v.getUint16(i, true) | v.getUint8(i + 2) << 16;
    if (s(12, 'VP8X')) return { w: u24(24) + 1, h: u24(27) + 1 };
    if (s(12, 'VP8L')) { const b = v.getUint32(21, true); return { w: (b & 0x3fff) + 1, h: (b >>> 14 & 0x3fff) + 1 }; }
    if (s(12, 'VP8 ')) return { w: v.getUint16(26, true) & 0x3fff, h: v.getUint16(28, true) & 0x3fff };
    return null;
  }
  if (v.getUint16(0) !== 0xffd8) return null;
  for (let i = 2; i + 9 < n;) {
    if (v.getUint8(i) !== 0xff) return null;
    const m = v.getUint8(i + 1);
    if (m === 0xff) { i++; continue; }
    if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { h: v.getUint16(i + 5), w: v.getUint16(i + 7) };
    i += 2 + v.getUint16(i + 2);
  }
  return null;
}
async function abrirImagem(f) {
  if (f.size > MAX_MB * 1048576) throw new Error(`Essa foto passa de ${MAX_MB} MB. Escolha uma menor.`);
  const t = lerCabecalho(await f.arrayBuffer());
  if (!t || !t.w || !t.h) throw new Error('Esse arquivo não é uma foto JPG, PNG ou WebP.');
  if (t.w > MAX_PX || t.h > MAX_PX) throw new Error('Essa imagem é grande demais. Escolha uma menor.');
  const b = await createImageBitmap(f).catch(() => { throw new Error('Não consegui abrir essa foto. Tente outra.'); });
  const k = Math.min(1, 1200 / Math.min(b.width, b.height)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(b.width * k)); c.height = Math.max(1, Math.round(b.height * k));
  c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); b.close();
  return c;
}

export function trocarFoto() {
  const tem = minhaFoto();
  const d = painelLateral(`<h3>Foto de perfil</h3><p class="muted" style="margin:0 0 20px">${store.mode === 'cloud' ? 'Aparece para quem usa a mesma nuvem que você.' : 'Fica só neste PC até você conectar a nuvem.'}</p>
    <div class="foto-area">${avatar(me(), 'foto-atual')}<canvas width="${LADO}" height="${LADO}" tabindex="0" role="img" aria-label="Prévia da foto. Arraste ou use as setas para ajustar." hidden></canvas></div>
    <div id="ft-ajuste" hidden><p class="dim small" style="text-align:center;margin:0 0 14px">Arraste a foto para ajustar.</p><div class="field"><label for="ft-zoom">Aproximar</label><input id="ft-zoom" type="range" min="1" max="4" step="0.01" value="1"></div></div>
    <p id="ft-erro" class="status-line err" role="alert"></p>
    <input type="file" id="ft-arq" accept="image/jpeg,image/png,image/webp" hidden>
    <div class="row wrap"><button type="button" class="${tem ? 'btn' : 'pri'}" id="ft-escolher">${icon('image')} Escolher foto</button>${tem ? '<button type="button" class="ghost" id="ft-tirar">Remover foto</button>' : ''}<span class="spacer"></span><button type="button" class="ghost" data-fechar>Cancelar</button><button type="button" class="pri" id="ft-salvar" hidden>${icon('check')} Salvar</button></div>`);
  const q = s => d.querySelector(s), cv = q('canvas'), g = cv.getContext('2d'), erro = t => { q('#ft-erro').textContent = t || ''; };
  let img = null, x = 0, y = 0, z = 1;
  const desenhar = () => {
    const e = LADO / Math.min(img.width, img.height) * z, w = img.width * e, h = img.height * e;
    x = Math.min(0, Math.max(LADO - w, x)); y = Math.min(0, Math.max(LADO - h, y));
    g.fillStyle = '#333c55'; g.fillRect(0, 0, LADO, LADO); g.drawImage(img, x, y, w, h);
  };
  const mover = (dx, dy) => { x += dx; y += dy; desenhar(); };
  q('#ft-escolher').onclick = () => q('#ft-arq').click();
  q('#ft-arq').onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    erro();
    try { img = await abrirImagem(f); } catch (err) { erro(err.message); return; }
    z = 1; q('#ft-zoom').value = 1;
    const k = LADO / Math.min(img.width, img.height); x = (LADO - img.width * k) / 2; y = (LADO - img.height * k) / 2;
    desenhar(); q('.foto-atual').hidden = true; cv.hidden = q('#ft-ajuste').hidden = q('#ft-salvar').hidden = false;
    q('#ft-escolher').className = 'btn'; q('#ft-escolher').textContent = 'Outra foto'; if (tem) q('#ft-tirar').hidden = true;
  };
  q('#ft-zoom').oninput = e => { const n = Number(e.target.value), c = LADO / 2; x = c - (c - x) * n / z; y = c - (c - y) * n / z; z = n; desenhar(); };
  let px = 0, py = 0;
  cv.onpointerdown = e => { cv.setPointerCapture(e.pointerId); px = e.clientX; py = e.clientY; };
  cv.onpointermove = e => { if (!cv.hasPointerCapture(e.pointerId)) return; const k = LADO / cv.clientWidth; mover((e.clientX - px) * k, (e.clientY - py) * k); px = e.clientX; py = e.clientY; };
  cv.onkeydown = e => { const m = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, -8], ArrowDown: [0, 8] }[e.key]; if (m) { e.preventDefault(); mover(...m); } };
  const gravar = async (foto, ok, b) => {
    b.disabled = true; erro();
    try { await salvarFoto(foto); d.close(); toast(ok); emit('foto'); } catch (err) { erro(err.message); b.disabled = false; }
  };
  // Redesenhar num arquivo novo também tira o que vinha escondido na foto, como o lugar onde foi feita.
  q('#ft-salvar').onclick = e => gravar(cv.toDataURL('image/jpeg', .86), 'Foto de perfil salva.', e.currentTarget);
  if (tem) q('#ft-tirar').onclick = e => gravar('', 'Foto de perfil removida.', e.currentTarget);
}
