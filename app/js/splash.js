// Abertura: o símbolo da Orluva com a água passando por dentro, movida pelo mouse. Com o PIN certo,
// o símbolo e o nome formam a logo, a logo se desfaz em partículas e o app aparece.
import { $, sleep } from './util.js';

// Contorno do nome, tirado da logo oficial (unidades da fonte, linha de base em y = 0).
const NOME = 'M288.0 12.0Q214.0 12.0 155.0 -20.5Q96.0 -53.0 61.5 -112.0Q27.0 -171.0 27.0 -248.0Q27.0 -326.0 61.5 -384.5Q96.0 -443.0 155.5 -475.5Q215.0 -508.0 288.0 -508.0Q363.0 -508.0 421.5 -475.5Q480.0 -443.0 514.5 -384.5Q549.0 -326.0 549.0 -248.0Q549.0 -171.0 514.5 -112.0Q480.0 -53.0 421.0 -20.5Q362.0 12.0 288.0 12.0ZM287.0 -83.0Q328.0 -83.0 361.5 -101.5Q395.0 -120.0 415.0 -156.5Q435.0 -193.0 435.0 -248.0Q435.0 -303.0 415.0 -339.5Q395.0 -376.0 361.5 -394.5Q328.0 -413.0 289.0 -413.0Q249.0 -413.0 215.0 -394.5Q181.0 -376.0 161.0 -339.5Q141.0 -303.0 141.0 -248.0Q141.0 -193.0 161.0 -156.5Q181.0 -120.0 214.5 -101.5Q248.0 -83.0 287.0 -83.0ZM581.0 0.0V-496.0H691.0V-419.0Q709.0 -457.0 739.0 -478.5Q769.0 -500.0 809.0 -500.0H878.0V-401.0H798.0Q764.0 -401.0 740.0 -382.5Q716.0 -364.0 703.5 -325.0Q691.0 -286.0 691.0 -226.0V0.0ZM918.0 0.0V-720.0H1028.0V0.0ZM1259.0 12.0Q1176.0 12.0 1126.0 -44.5Q1076.0 -101.0 1076.0 -212.0V-496.0H1186.0V-223.0Q1186.0 -153.0 1213.5 -117.5Q1241.0 -82.0 1291.0 -82.0Q1349.0 -82.0 1382.0 -123.0Q1415.0 -164.0 1415.0 -240.0V-496.0H1525.0V0.0H1415.0V-77.0Q1393.0 -35.0 1353.5 -11.5Q1314.0 12.0 1259.0 12.0ZM1738.0 0.0 1553.0 -496.0H1668.0L1804.0 -105.0L1939.0 -496.0H2054.0L1869.0 0.0ZM2240.0 12.0Q2182.0 12.0 2141.5 -8.5Q2101.0 -29.0 2080.5 -63.0Q2060.0 -97.0 2060.0 -137.0Q2060.0 -216.0 2117.0 -259.0Q2174.0 -302.0 2267.0 -302.0Q2309.0 -302.0 2342.0 -295.5Q2375.0 -289.0 2396.0 -282.0V-305.0Q2396.0 -363.0 2364.5 -391.0Q2333.0 -419.0 2281.0 -419.0Q2242.0 -419.0 2212.0 -403.0Q2182.0 -387.0 2174.0 -347.0H2068.0Q2074.0 -401.0 2104.5 -436.5Q2135.0 -472.0 2181.0 -490.0Q2227.0 -508.0 2281.0 -508.0Q2389.0 -508.0 2447.5 -454.0Q2506.0 -400.0 2506.0 -305.0V-175.0Q2506.0 -137.0 2510.5 -120.0Q2515.0 -103.0 2525.5 -98.5Q2536.0 -94.0 2554.0 -94.0H2559.0V0.0H2535.0Q2485.0 0.0 2451.5 -15.0Q2418.0 -30.0 2405.0 -75.0Q2381.0 -38.0 2340.0 -13.0Q2299.0 12.0 2240.0 12.0ZM2262.0 -74.0Q2300.0 -74.0 2327.0 -92.5Q2354.0 -111.0 2370.5 -141.5Q2387.0 -172.0 2391.0 -207.0Q2369.0 -213.0 2339.0 -219.0Q2309.0 -225.0 2278.0 -225.0Q2225.0 -225.0 2198.0 -203.0Q2171.0 -181.0 2171.0 -145.0Q2171.0 -114.0 2195.0 -94.0Q2219.0 -74.0 2262.0 -74.0Z';
// Círculos do símbolo num quadrado de 100: [x, y, raio]. Cheio e vazio se alternam de fora para dentro.
const ANEIS = [[50, 50, 50], [50, 61, 37.5], [50, 70, 27.5], [50, 78, 18]];
const SIMBOLO = ANEIS.map(([x, y, r]) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`).join('');
// Na logo: símbolo de 760, nome começa em 988 e tudo mede 3569 de largura.
const LOGO = { w: 3569, h: 760, nome: 988 };
const NOITE = [10 / 255, 13 / 255, 24 / 255], LUA = [244 / 255, 245 / 255, 248 / 255];

// ---------- PIN ----------
// É um só para todo mundo. O código do app é público: isto segura um curioso, e quem protege os dados é o login da nuvem.
const PIN = 'aa786da19c60a685dfde6d1e1f4edcddb69bdf47ae2a4004a00ae3da7eddb59d';
export async function pinConfere(pin) {
  const chave = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  const b = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode('orluva-entrada'), iterations: 300000 }, chave, 256);
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('') === PIN;
}

// ---------- WebGL ----------
const V_TELA = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
const F_AGUA = `precision highp float;
uniform vec2 tela;uniform vec3 simb;uniform vec2 mouse;uniform float fase,forca,onda,alfa;uniform vec3 noite,lua;
float h1(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
float H(vec2 p){
  vec2 q=p*1.5+vec2(3.,1.);q+=.9*vec2(n(q*1.1+1.+fase*.35),n(q*1.1+7.-fase*.28))-.45;
  float w=n(q*1.5+vec2(.9*n(q*2.+4.+fase*.2),0.))*11.+fase*1.6;
  vec2 m=p-mouse;float d=length(m);w+=forca*2.6*exp(-d*d*2.2)*sin(d*7.-fase*5.);
  return pow(.5+.5*sin(w),.9)*1.5;}
float anel(vec2 p,vec2 c,float r,float px){return smoothstep(-px,px,r-length(p-c));}
void main(){
  vec2 p=(vec2(gl_FragCoord.x,tela.y-gl_FragCoord.y)-simb.xy)/simb.z;   // símbolo = círculo de raio 1, y para baixo
  float px=.75/simb.z,claro=smoothstep(-px,px,onda/simb.z-length(p));vec3 fundo=mix(noite,lua,claro);
  if(length(p)>1.05||simb.z<2.){gl_FragColor=vec4(fundo,1.)*alfa;return;}
  float a=anel(p,vec2(0.),1.,px),b=anel(p,vec2(0.,.22),.75,px),c=anel(p,vec2(0.,.4),.55,px),d=anel(p,vec2(0.,.56),.36,px);
  float dentro=a-b+c-d;
  vec2 q=vec2(p.x,-p.y)*.8;float e=.002,h=H(q);vec2 g=vec2(h-H(q+vec2(e,0.)),h-H(q+vec2(0.,e)))/e*.055;vec3 N=normalize(vec3(g,1.));
  vec3 L=normalize(vec3(-.5,.75,.55));float l=max(dot(N,L),0.);float br=pow(max(reflect(-L,N).z,0.),28.);
  vec3 agua=mix(vec3(.001,.0015,.002),vec3(.016,.025,.06),pow(l,1.5)*1.15);
  agua=mix(agua,vec3(.79,.86,.99),pow(l,9.)*.75)+vec3(.79,.86,.99)*br*.6;
  agua+=vec3(.028,.091,.82)*pow(max(dot(N,normalize(vec3(.75,-.65,.3))),0.),2.3)*.75;
  agua=pow(clamp(agua,0.,1.),vec3(1./2.2));
  agua=max(agua,vec3(.10,.125,.2));                                       // nunca some no fundo
  gl_FragColor=vec4(mix(fundo,mix(agua,noite,claro),dentro),1.)*alfa;}`;
const V_PO = `attribute vec2 casa;attribute vec2 sorte;uniform vec2 tela;uniform float t,tam,larg,esq;varying float some;
void main(){
  float ini=(casa.x-esq)/larg*.42+sorte.x*.16,k=clamp((t-ini)/(1.-ini),0.,1.),e=k*k*(3.-2.*k);
  vec2 f=vec2(sin(casa.y*.011+sorte.y*5.+t*3.),cos(casa.x*.008+sorte.x*5.-t*2.4));
  vec2 p=casa+e*(f*larg*.13+vec2(larg*(.10+.34*sorte.y),-larg*(.04+.24*sorte.x))*e);
  some=1.-smoothstep(.35,1.,k);
  gl_Position=vec4(p.x/tela.x*2.-1.,1.-p.y/tela.y*2.,0.,1.);gl_PointSize=tam*(1.+e*.5*sorte.x);}`;
const F_PO = `precision mediump float;varying float some;uniform vec3 cor;
void main(){float d=length(gl_PointCoord-.5);float a=mix(1.,smoothstep(.5,.3,d),step(some,.999))*some;gl_FragColor=vec4(cor*a,a);}`;

function criarGL(canvas) {
  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false });
  if (!gl) return null;
  const programa = (v, f) => {
    const p = gl.createProgram();
    for (const [tipo, txt] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const s = gl.createShader(tipo); gl.shaderSource(s, txt); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); gl.attachShader(p, s); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; return { p, u: n => u[n] ??= gl.getUniformLocation(p, n) };
  };
  const agua = programa(V_TELA, F_AGUA), po = programa(V_PO, F_PO);
  const tri = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, tri); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const graos = gl.createBuffer(); let n = 0;
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const ligar = (prog, nome, buf, tam, passo, ini) => { const l = gl.getAttribLocation(prog.p, nome); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, tam, gl.FLOAT, false, passo, ini); };
  return {
    limpar() { gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); },
    agua(o) {
      gl.useProgram(agua.p); ligar(agua, 'a', tri, 2, 0, 0);
      gl.uniform2f(agua.u('tela'), canvas.width, canvas.height); gl.uniform3f(agua.u('simb'), ...o.simb); gl.uniform2f(agua.u('mouse'), ...o.mouse);
      for (const k of ['fase', 'forca', 'onda', 'alfa']) gl.uniform1f(agua.u(k), o[k]);
      gl.uniform3f(agua.u('noite'), ...NOITE); gl.uniform3f(agua.u('lua'), ...LUA);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    graos(v) { n = v.length / 4; gl.bindBuffer(gl.ARRAY_BUFFER, graos); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW); },
    po(o) {
      gl.useProgram(po.p); ligar(po, 'casa', graos, 2, 16, 0); ligar(po, 'sorte', graos, 2, 16, 8);
      gl.uniform2f(po.u('tela'), canvas.width, canvas.height); for (const k of ['t', 'tam', 'larg', 'esq']) gl.uniform1f(po.u(k), o[k]);
      gl.uniform3f(po.u('cor'), ...o.cor); gl.drawArrays(gl.POINTS, 0, n);
    },
    fim() { gl.getExtension('WEBGL_lose_context')?.loseContext(); }
  };
}

const mix = (a, b, k) => a + (b - a) * k, prender = x => Math.min(1, Math.max(0, x));
const suave = x => { x = prender(x); return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };

export function iniciarAbertura() {
  const el = $('#splash'), canvas = $('#splash-canvas'), nome = $('#splash-nome'), nome2 = $('#splash-nome2'), form = $('#splash-pin'), campo = $('#pin'), erro = $('#pin-erro');
  const calmo = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let entrar, liberar; const entrou = new Promise(r => entrar = r), carregado = new Promise(r => liberar = r);
  const sair = () => { el.remove(); sessionStorage.setItem('entrou', '1'); entrar(); };
  // Recarregar a tela (entrar na conta, conectar a nuvem) não pede o PIN de novo; fechar o app, sim.
  if (sessionStorage.getItem('entrou') || location.hash.includes('pular')) { el.hidden = true; carregado.then(sair); return { pronto: liberar, entrou }; }

  nome.innerHTML = nome2.innerHTML = `<path d="${NOME}"/>`;
  let gl = null; try { gl = criarGL(canvas); } catch (e) { console.warn('Abertura sem WebGL:', e.message); }
  if (!gl) el.classList.add('sem-gl');

  // ---------- medidas: k = 0 é a entrada (símbolo em cima do nome), k = 1 é a logo deitada ----------
  let w, h, dpr;
  function medir() { w = innerWidth; h = innerHeight; dpr = Math.min(devicePixelRatio, 2); canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
  // kx anda de lado e ky sobe o nome: primeiro ele sai de baixo do símbolo, depois sobe, sem passar por cima.
  function posicao(k, kx = k, ky = k) {
    const r0 = Math.min(h * .2, w * .17), n0 = r0 * 1.9, s1 = Math.min(620, w * .52) / LOGO.w, n1 = (LOGO.w - LOGO.nome) * s1;
    const x1 = (w - LOGO.w * s1) / 2, r1 = LOGO.h / 2 * s1, alt = LOGO.h / (LOGO.w - LOGO.nome);
    return { r: mix(r0, r1, k), x: mix(w / 2, x1 + r1, k), y: mix(h * .34, h / 2, k), nl: mix(n0, n1, k), nx: mix(w / 2 - n0 / 2, x1 + LOGO.nome * s1, kx), ny: mix(h * .34 + r0 + h * .045, h / 2 - r1, ky), alt };
  }
  medir(); addEventListener('resize', medir);

  // ---------- mouse ----------
  const alvo = { x: 0, y: 0 }, m = { x: 0, y: 0 }; let empurrao = 0, forca = 0, fase = 0, ux = null, uy = null;
  const mover = e => { if (ux != null) empurrao = Math.min(2.2, empurrao + Math.hypot(e.clientX - ux, e.clientY - uy) / 260); ux = e.clientX; uy = e.clientY; const p = posicao(0); alvo.x = (ux - p.x) / p.r * .8; alvo.y = -(uy - p.y) / p.r * .8; };
  addEventListener('pointermove', mover);

  // ---------- partículas: cada uma nasce num pedaço da logo ----------
  function semear() {
    const p = posicao(1), c = document.createElement('canvas'); c.width = canvas.width; c.height = canvas.height;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.setTransform(p.r / 50 * dpr, 0, 0, p.r / 50 * dpr, (p.x - p.r) * dpr, (p.y - p.r) * dpr); g.fill(new Path2D(SIMBOLO), 'evenodd');
    const s = p.nl / (LOGO.w - LOGO.nome) * dpr; g.setTransform(s, 0, 0, s, p.nx * dpr, p.ny * dpr + 745 * s); g.fill(new Path2D(NOME));
    const x0 = Math.floor((p.x - p.r) * dpr), y0 = Math.floor((p.y - p.r) * dpr), lw = Math.ceil((p.nx + p.nl) * dpr) - x0 + 2, lh = Math.ceil(p.r * 2 * dpr) + 4, d = g.getImageData(x0, y0, lw, lh).data;
    const passo = Math.max(2, Math.round(2 * dpr)), v = [];
    for (let y = 0; y < lh; y += passo) for (let x = 0; x < lw; x += passo) if (d[(y * lw + x) * 4 + 3] > 110) v.push(x0 + x + passo / 2, y0 + y + passo / 2, Math.random(), Math.random());
    gl.graos(new Float32Array(v)); return { tam: passo, larg: lw, esq: x0 };
  }

  // ---------- quadros ----------
  const LOGO_MS = calmo ? 1 : 1250, PO_MS = 1500;
  let logoEm = 0, poEm = 0, po = null, fim = false, antes = performance.now();
  function quadro(agora) {
    if (fim) return;
    const dt = Math.min(.05, (agora - antes) / 1000); antes = agora;
    const q = logoEm ? (agora - logoEm) / LOGO_MS : 0, p = posicao(suave(q / .7), suave(q / .6), suave((q - .2) / .6));
    const onda = q > .45 ? suave((q - .45) / .55) * Math.hypot(w, h) * 1.02 : 0;    // a luz abre a partir do símbolo
    empurrao *= Math.pow(.12, dt); forca += (Math.min(1, empurrao) - forca) * Math.min(1, dt * 5);
    m.x += (alvo.x - m.x) * Math.min(1, dt * 7); m.y += (alvo.y - m.y) * Math.min(1, dt * 7);
    if (!calmo) fase += dt * (.1 + empurrao * .75);
    for (const n of [nome, nome2]) { n.style.transform = `translate(${p.nx}px,${p.ny}px)`; n.style.width = p.nl + 'px'; n.style.height = p.nl * p.alt + 'px'; }
    nome2.style.clipPath = `circle(${onda}px at ${p.x - p.nx}px ${p.y - p.ny}px)`;
    form.style.top = posicao(0).ny + posicao(0).nl * p.alt + h * .065 + 'px';
    if (gl) {
      gl.limpar();
      if (!poEm) gl.agua({ simb: [p.x * dpr, p.y * dpr, p.r * dpr], mouse: [m.x, m.y], fase, forca: calmo ? 0 : forca, onda: onda * dpr, alfa: 1 });
      else {
        const t = (agora - poEm) / PO_MS, some = suave(t / .55);
        gl.agua({ simb: [0, 0, 1], mouse: [0, 0], fase: 0, forca: 0, onda: 1e5, alfa: 1 - some });
        gl.po({ ...po, t: Math.min(1, t), cor: NOITE.map((c, i) => mix(c, LUA[i], suave(t / .5))) });
      }
    } else { el.style.background = `radial-gradient(circle ${onda + 1}px at ${p.x}px ${p.y}px,#f4f5f8 99%,#0a0d18)`; el.style.setProperty('--sx', p.x - p.r + 'px'); el.style.setProperty('--sy', p.y - p.r + 'px'); el.style.setProperty('--sr', p.r * 2 + 'px'); el.style.setProperty('--neg', q > .6 ? 1 : 0); }
    requestAnimationFrame(quadro);
  }
  requestAnimationFrame(quadro);

  // ---------- entrada ----------
  let erros = 0, travado = false;
  const avisar = t => { erro.textContent = t; campo.setAttribute('aria-invalid', !!t); };
  async function conferir() {
    if (travado) return;
    if (campo.value.length < 4) { avisar('Digite os 4 números do PIN.'); return; }
    travado = true;
    if (await pinConfere(campo.value)) return abrir();
    erros++; campo.value = ''; form.classList.remove('nao'); void form.offsetWidth; form.classList.add('nao');
    if (erros % 5 === 0) {
      campo.disabled = true;
      for (let s = 30; s > 0; s--) { avisar(`PIN errado 5 vezes. Tente de novo em ${s} s.`); await sleep(1000); }
      campo.disabled = false; avisar('');
    } else avisar('PIN incorreto.');
    travado = false; campo.focus();
  }
  async function abrir() {
    avisar(''); campo.blur(); form.inert = true; el.classList.add('abrindo'); logoEm = performance.now();
    await Promise.all([sleep(LOGO_MS + (calmo ? 500 : 650)), carregado]);
    sessionStorage.setItem('entrou', '1'); entrar(); await sleep(60);   // o app já fica montado atrás
    if (gl && !calmo) { po = semear(); nome.remove(); nome2.remove(); poEm = performance.now(); el.classList.add('po'); await sleep(PO_MS); }
    else { el.classList.add('some'); await sleep(calmo ? 200 : 500); }
    fim = true; removeEventListener('resize', medir); removeEventListener('pointermove', mover); gl?.fim(); el.remove();
  }
  campo.oninput = () => { campo.value = campo.value.replace(/\D/g, '').slice(0, 4); if (campo.value) avisar(''); if (campo.value.length === 4) conferir(); };
  form.onsubmit = e => { e.preventDefault(); conferir(); };
  campo.focus({ preventScroll: true });
  return { pronto: liberar, entrou };
}
