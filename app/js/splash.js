// Abertura: duas mãos em malha (wireframe) que se aproximam até os dedos se tocarem,
// sobre um fundo de estrelas. Inspirado no vídeo "Início do Aplicativo de Busca" do cofre.
import * as THREE from '../vendor/three/three.module.js';
import { $ } from './util.js';

const CORAL = 0xff7a66, BRANCO = 0xe9e4de, FUNDO = 0x0a0a0b;

// Tubo com seção elíptica ao longo de uma curva: devolve malha (para esconder as linhas de trás) e linhas (a grade).
function loft(pontos, { aneis = 16, lados = 10, raio, ponta = false, base = 1 }) {
  const curva = new THREE.CatmullRomCurve3(pontos.map(p => new THREE.Vector3(...p)), false, 'catmullrom', 0.5);
  const pos = [], idx = [], seg = [];
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i <= aneis; i++) {
    const t = i / aneis, c = curva.getPointAt(t), tg = curva.getTangentAt(t).normalize();
    let n = up.clone().sub(tg.clone().multiplyScalar(up.dot(tg))); if (n.lengthSq() < 1e-4) n.set(0, 0, 1); n.normalize();
    const b = new THREE.Vector3().crossVectors(tg, n).normalize();
    let [ra, rb] = raio(t);
    if (ponta && t > 0.78) { const k = (t - 0.78) / 0.22; const f = Math.sqrt(Math.max(0, 1 - k * k)); ra *= Math.max(f, 0.04); rb *= Math.max(f, 0.04); }
    if (t < 0.08 && base < 1) { const f = base + (1 - base) * (t / 0.08); ra *= f; rb *= f; }
    for (let j = 0; j < lados; j++) {
      const a = j / lados * Math.PI * 2;
      const v = c.clone().addScaledVector(n, Math.cos(a) * ra).addScaledVector(b, Math.sin(a) * rb);
      pos.push(v.x, v.y, v.z);
    }
  }
  for (let i = 0; i <= aneis; i++) for (let j = 0; j < lados; j++) {
    const a = i * lados + j, bj = i * lados + (j + 1) % lados;
    seg.push(a, bj);                                      // anel
    if (i < aneis) { seg.push(a, a + lados); idx.push(a, bj, a + lados, bj, bj + lados, a + lados); } // longitudinal + faces
  }
  const gm = new THREE.BufferGeometry(); gm.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); gm.setIndex(idx);
  const gl = new THREE.BufferGeometry(); gl.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); gl.setIndex(seg);
  return { gm, gl, fim: curva.getPointAt(1) };
}

function criarMao(cor, opacidade) {
  const g = new THREE.Group();
  const matM = new THREE.MeshBasicMaterial({ color: FUNDO, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  const matL = new THREE.LineBasicMaterial({ color: cor, transparent: true, opacity: opacidade });
  const add = p => { g.add(new THREE.Mesh(p.gm, matM)); g.add(new THREE.LineSegments(p.gl, matL)); return p; };
  // antebraço e palma
  add(loft([[-3.4, -0.05, 0], [-2.2, 0, 0], [-1.1, 0.02, 0], [-0.3, 0.02, 0]], { aneis: 18, lados: 18, raio: t => [0.3 - 0.06 * t, 0.36 - 0.05 * t] }));
  add(loft([[-0.32, 0.02, 0], [0.1, 0.03, 0.02], [0.5, 0.01, 0.02], [0.8, -0.02, 0.0]], { aneis: 10, lados: 18, raio: t => [0.17 - 0.03 * t, 0.33 + 0.1 * Math.sin(t * Math.PI * 0.8)] }));
  // dedos: indicador esticado, os outros relaxados e curvados (como na Criação de Adão)
  const dedo = (pts, r0, r1) => add(loft(pts, { aneis: 18, lados: 10, ponta: true, base: 0.85, raio: t => { const r = r0 + (r1 - r0) * t; return [r * 0.92, r]; } }));
  const ind = dedo([[0.72, 0.0, 0.28], [1.15, -0.01, 0.3], [1.5, -0.03, 0.31], [1.86, -0.06, 0.31]], 0.088, 0.066);
  dedo([[0.76, -0.01, 0.1], [1.2, -0.06, 0.11], [1.45, -0.26, 0.11], [1.36, -0.52, 0.1]], 0.088, 0.066);
  dedo([[0.74, -0.02, -0.08], [1.12, -0.09, -0.09], [1.32, -0.3, -0.1], [1.2, -0.52, -0.1]], 0.084, 0.064);
  dedo([[0.68, -0.03, -0.25], [0.98, -0.1, -0.28], [1.14, -0.27, -0.29], [1.04, -0.44, -0.28]], 0.074, 0.056);
  dedo([[0.0, -0.08, 0.3], [0.32, -0.18, 0.48], [0.62, -0.24, 0.55], [0.86, -0.27, 0.52]], 0.11, 0.075);
  const ponta = ind.fim.clone().add(new THREE.Vector3(0.06, 0, 0));
  g.position.copy(ponta).multiplyScalar(-1);   // a ponta do indicador fica na origem do pivô
  const pivo = new THREE.Group(); pivo.add(g);
  pivo.userData.mat = matL;
  return pivo;
}

function estrelas(n, tam, opac) {
  const p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { p[i * 3] = (Math.random() - .5) * 40; p[i * 3 + 1] = (Math.random() - .5) * 24; p[i * 3 + 2] = -Math.random() * 14 - 1; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  return new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: tam, transparent: true, opacity: opac, sizeAttenuation: true, depthWrite: false }));
}

function brilho() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), gr = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,240,230,1)'); gr.addColorStop(.25, 'rgba(255,150,130,.55)'); gr.addColorStop(1, 'rgba(255,122,102,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  s.scale.set(.1, .1, 1);
  return s;
}

export function iniciarAbertura() {
  const el = $('#splash'), canvas = $('#splash-canvas'), play = $('#splash-play'), txt = $('#splash-text'), logEl = $('#splash-log');
  const calmo = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let entrar; const entrou = new Promise(r => entrar = r);
  let pronto = false, tocando = 0, fim = false;
  const t0 = performance.now();

  let renderer, cena, cam, esq, dir, st1, st2, flash;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setClearColor(FUNDO);
    cena = new THREE.Scene();
    cam = new THREE.PerspectiveCamera(35, 1, 0.1, 100); cam.position.set(0, 0, 10);
    esq = criarMao(CORAL, 0.85); esq.scale.setScalar(0.88); cena.add(esq);
    dir = criarMao(BRANCO, 0.55); dir.scale.set(-0.88, 0.88, 0.88); cena.add(dir);
    st1 = estrelas(700, 0.035, 0.55); st2 = estrelas(300, 0.06, 0.8); cena.add(st1, st2);
    flash = brilho(); cena.add(flash);
  } catch (e) { console.warn('WebGL indisponível', e); renderer = null; }

  const tamanho = () => { if (!renderer) return; const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); };
  tamanho(); addEventListener('resize', tamanho);
  let mx = 0, my = 0; addEventListener('pointermove', e => { mx = e.clientX / innerWidth - .5; my = e.clientY / innerHeight - .5; });

  const ease = t => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
  function quadro(now) {
    if (fim) return;
    const t = calmo ? 10 : (now - t0) / 1000;
    if (renderer) {
      const chegada = ease(t / 3.2);
      const sway = calmo ? 0 : Math.sin(t * 0.9) * 0.04;
      let gap = 0.5;
      if (tocando) { const k = ease((now - tocando) / 650); gap = 0.5 - 0.47 * k; flash.material.opacity = Math.max(0, k * 1.2 - (now - tocando) / 1600); const s = 0.1 + k * 3.2; flash.scale.set(s, s, 1); }
      esq.position.set(-gap - (1 - chegada) * 6 + sway, (1 - chegada) * 2.2 + sway * .6, 0);
      dir.position.set(gap + (1 - chegada) * 6 - sway, -(1 - chegada) * 2.2 - sway * .6, 0);
      esq.rotation.set(-0.55 + Math.sin(t * .7) * .03, 0.08, -0.22);
      dir.rotation.set(0.5 - Math.sin(t * .6) * .03, -0.08, -0.22);
      st1.rotation.z = t * 0.004; st2.rotation.z = -t * 0.003;
      st2.material.opacity = 0.55 + Math.sin(t * 2.1) * 0.25;
      cam.position.x += (mx * 0.6 - cam.position.x) * 0.04; cam.position.y += (-my * 0.4 - cam.position.y) * 0.04; cam.lookAt(0, 0, 0);
      renderer.render(cena, cam);
    }
    if (!pronto && t > 2.6) mostrar();
    requestAnimationFrame(quadro);
  }
  requestAnimationFrame(quadro);

  let carregado = false;
  function mostrar() { pronto = true; if (carregado) liberar(); }
  function liberar() { play.classList.add('on'); txt.classList.add('on'); play.focus({ preventScroll: true }); }
  function ir() {
    if (!play.classList.contains('on') || tocando) return;
    tocando = performance.now(); play.style.opacity = 0; txt.style.opacity = 0;
    setTimeout(() => { el.classList.add('out'); entrar(); }, calmo ? 0 : 800);
    setTimeout(() => { fim = true; el.remove(); if (renderer) renderer.dispose(); }, calmo ? 900 : 1800);
  }
  play.onclick = ir;
  const tecla = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ir(); } };
  addEventListener('keydown', tecla);
  entrou.then(() => removeEventListener('keydown', tecla));
  if (location.hash.includes('pular')) setTimeout(() => { carregado = true; liberar(); ir(); }, 50);

  return {
    log: html => { const d = document.createElement('div'); d.innerHTML = '› ' + html; logEl.append(d); },
    pronto: () => { carregado = true; if (pronto) liberar(); },
    entrou
  };
}
