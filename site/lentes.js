// "Pelas minhas lentes": mosaico animado com todas as fotos + pastas por país.
const $ = s => document.querySelector(s);
const tela = $('#mural'), ctx = tela.getContext('2d');
const slug = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-');
const TW = 64, TH = 48, COL = 32, POR = 32 * 42;

const [album, mundo] = await Promise.all([fetch('album.json').then(r => r.json()), fetch('mundo.json').then(r => r.json())]);
const F = album.f, N = F.length;
const foto = k => ({ src: `a/${F[k][0]}.webp`, leg: F[k][2].startsWith(album.p[F[k][1]][0]) ? F[k][2] : `${album.p[F[k][1]][0]} — ${F[k][2]}` });
const todas = F.map((_, k) => foto(k));

// ---------- pastas por país ----------
const porPais = album.p.map(() => []);
F.forEach((f, k) => porPais[f[1]].push(k));
const capas = $('#capas'), aberta = $('#aberta');
const el = (tag, props = {}, ...filhos) => { const n = Object.assign(document.createElement(tag), props); n.append(...filhos); return n; };
album.p.map(([nome], i) => [nome, i]).filter(([, i]) => porPais[i].length).sort((a, b) => a[0].localeCompare(b[0], 'pt')).forEach(([nome, i]) => {
  const a = el('a', { href: '#' + slug(nome), className: 'capa' },
    el('img', { src: `a/${F[porPais[i][Math.floor(porPais[i].length / 3)]][0]}.webp`, alt: '', loading: 'lazy' }),
    el('span', {}, el('b', { textContent: nome }), el('small', { textContent: porPais[i].length + (porPais[i].length === 1 ? ' foto' : ' fotos') })));
  capas.append(a);
});
function abrir() {
  const alvo = location.hash.slice(1);
  const i = album.p.findIndex(([n]) => slug(n) === alvo);
  aberta.textContent = ''; capas.hidden = i >= 0;
  if (i < 0) return;
  aberta.append(el('a', { href: '#pastas', className: 'voltar', textContent: '← todos os países' }), el('h2', { textContent: album.p[i][0] }));
  const grupos = new Map();
  porPais[i].forEach(k => { if (!grupos.has(F[k][2])) grupos.set(F[k][2], []); grupos.get(F[k][2]).push(k); });
  for (const [nome, ks] of grupos) {
    const grade = el('div', { className: 'grade' });
    ks.forEach(k => {
      const b = el('button', { type: 'button' }, el('img', { src: `a/${F[k][0]}.webp`, alt: 'Foto: ' + nome, loading: 'lazy' }));
      b.onclick = () => window.abrirVisor(ks.map(foto), ks.indexOf(k));
      grade.append(b);
    });
    aberta.append(el('h3', { textContent: `${nome} · ${ks.length}` }), grade);
  }
  $('#pastas').scrollIntoView();
}
addEventListener('hashchange', abrir); abrir();

// ---------- mosaico ----------
const atlas = [];
await Promise.all(Array.from({ length: Math.ceil(N / POR) }, (_, n) => new Promise(ok => {
  const im = new Image(); im.onload = im.onerror = ok; im.src = `a/atlas${n}.webp`; atlas[n] = im;
})));
document.body.classList.add('mosaico-pronto');

let W = 0, H = 0;
const de = new Float32Array(N * 4), para = new Float32Array(N * 4), agora = new Float32Array(N * 4), atraso = new Float32Array(N);
let forma = 'mural', t0 = 0, rodando = false, quadrado = false, sobre = -1;

function mural(p) {
  let cols = Math.ceil(Math.sqrt(N * (W / H) * .75));
  const lin = Math.ceil(N / cols), w = Math.min(W / cols, H / lin / .75), h = w * .75;
  const x0 = (W - cols * w) / 2, y0 = (H - lin * h) / 2;
  for (let k = 0; k < N; k++) p.set([x0 + k % cols * w, y0 + Math.floor(k / cols) * h, w + .4, h + .4], k * 4);
}

// pontos preenchidos de um desenho, com passo ajustado para sobrar lugar a todas as fotos
function amostrar(desenhar, larg, alt) {
  const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true });
  let min = 60, max = 700, melhor = null;
  for (let i = 0; i < 12; i++) {
    const cols = Math.round((min + max) / 2), passo = larg / cols, lin = Math.ceil(alt / passo);
    c.width = cols; c.height = lin;
    g.setTransform(1 / passo, 0, 0, 1 / passo, 0, 0); desenhar(g);
    const d = g.getImageData(0, 0, cols, lin).data, pts = [];
    for (let y = 0; y < lin; y++) for (let x = 0; x < cols; x++) if (d[(y * cols + x) * 4 + 3] > 110) pts.push([x * passo, y * passo]);
    if (pts.length >= N) { melhor = { pts, passo }; max = cols; } else min = cols;
  }
  return melhor;
}

function frase(p) {
  const linhas = W < 700 ? ['Vá', 'viajar!'] : ['Vá viajar!'];
  const r = amostrar(g => {
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    let t = H / linhas.length * .9; g.font = `850 ${t}px Fraunces, Georgia, serif`;
    t *= Math.min(1, W * .96 / Math.max(...linhas.map(l => g.measureText(l).width)));
    g.font = `850 ${t}px Fraunces, Georgia, serif`;
    linhas.forEach((l, i) => g.fillText(l, W / 2, H / 2 + (i - (linhas.length - 1) / 2) * t));
  }, W, H);
  // espalha as N fotos por todos os pontos e ordena da esquerda para a direita
  const pts = Array.from({ length: N }, (_, k) => r.pts[Math.floor(k * r.pts.length / N)]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  pts.forEach(([x, y], k) => p.set([x, y, r.passo * 1.15, r.passo * 1.15], k * 4));
}

const LAT0 = 82, LAT1 = -56;
function mapa(p) {
  const alt = W * (LAT0 - LAT1) / 360, esc = W / 360;
  const r = amostrar(g => {
    g.fillStyle = '#fff';
    for (const pais of mundo) for (const anel of pais.a) {
      g.beginPath(); anel.forEach(([lo, la], i) => i ? g.lineTo((lo + 180) * esc, (LAT0 - la) * esc) : g.moveTo((lo + 180) * esc, (LAT0 - la) * esc)); g.fill();
    }
  }, W, alt);
  const y0 = (H - alt) / 2, livres = r.pts.slice(), lado = r.passo * 1.08;
  // cada foto procura o lugar livre mais perto do país onde foi tirada (países menores primeiro)
  porPais.map((ks, i) => [ks, i]).filter(([ks]) => ks.length).sort((a, b) => a[0].length - b[0].length).forEach(([ks, i]) => {
    const [la, lo] = album.p[i][1], cx = (lo + 180) * esc, cy = (LAT0 - la) * esc;
    const perto = [];
    livres.forEach((q, j) => { if (q) perto.push([(q[0] - cx) ** 2 + (q[1] - cy) ** 2, j]); });
    perto.sort((a, b) => a[0] - b[0]);
    ks.forEach((k, n) => { const j = perto[n][1]; p.set([livres[j][0], livres[j][1] + y0, lado, lado], k * 4); livres[j] = null; });
  });
  mapa.sobra = livres.filter(Boolean).map(([x, y]) => [x, y + y0, r.passo]);
}
const FORMAS = { mural, mapa, frase };

function ladrilho(k, x, y, w, h) {
  const im = atlas[Math.floor(k / POR)], n = k % POR, sx = n % COL * TW, sy = Math.floor(n / COL) * TH;
  if (quadrado) ctx.drawImage(im, sx + 8, sy, 48, 48, x, y, w, h); else ctx.drawImage(im, sx, sy, TW, TH, x, y, w, h);
}
function pintar() {
  ctx.clearRect(0, 0, W, H);
  if (forma === 'mapa' && mapa.sobra) { ctx.fillStyle = '#ffffff14'; for (const [x, y, s] of mapa.sobra) ctx.fillRect(x, y, s * .9, s * .9); }
  for (let k = 0; k < N; k++) ladrilho(k, agora[k * 4], agora[k * 4 + 1], agora[k * 4 + 2], agora[k * 4 + 3]);
  if (sobre >= 0 && !rodando) {
    const x = agora[sobre * 4], y = agora[sobre * 4 + 1], w = 150, h = 112;
    ctx.save(); ctx.shadowColor = '#000'; ctx.shadowBlur = 24; ctx.fillStyle = '#fff';
    const px = Math.max(3, Math.min(W - w - 3, x - w / 2)), py = y > h + 14 ? y - h - 10 : y + 14;
    ctx.fillRect(px - 3, py - 3, w + 6, h + 6); ctx.restore(); ctx.drawImage(atlas[Math.floor(sobre / POR)], (sobre % POR) % COL * TW, Math.floor((sobre % POR) / COL) * TH, TW, TH, px, py, w, h);
  }
}
function passo(t) {
  let fim = true;
  for (let k = 0; k < N; k++) {
    let f = Math.max(0, Math.min(1, (t - t0 - atraso[k]) / 1500));
    if (f < 1) fim = false;
    f = f < .5 ? 4 * f * f * f : 1 - (-2 * f + 2) ** 3 / 2;
    for (let c = 0; c < 4; c++) agora[k * 4 + c] = de[k * 4 + c] + (para[k * 4 + c] - de[k * 4 + c]) * f;
  }
  if (fim) rodando = false;
  pintar();
  if (rodando) requestAnimationFrame(passo);
}
function mudar(nome) {
  forma = nome; sobre = -1; quadrado = nome !== 'mural';
  de.set(agora); FORMAS[nome](para);
  for (let k = 0; k < N; k++) atraso[k] = para[k * 4] / W * 900 + Math.random() * 350;
  t0 = performance.now();
  if (!rodando) { rodando = true; requestAnimationFrame(passo); }
  document.querySelectorAll('[data-forma]').forEach(b => b.setAttribute('aria-pressed', b.dataset.forma === nome));
}
function medir() {
  const d = Math.min(devicePixelRatio, 2);
  W = tela.clientWidth; H = tela.clientHeight;
  tela.width = W * d; tela.height = H * d; ctx.setTransform(d, 0, 0, d, 0, 0);
}

let auto = true, vez = 0, visivel = true;
new IntersectionObserver(([e]) => visivel = e.isIntersecting).observe(tela);
medir();
for (let k = 0; k < N; k++) agora.set([Math.random() * W, Math.random() * H, 0, 0], k * 4);
await document.fonts.load('850 100px Fraunces').catch(() => {});
mudar('mural');
const ciclo = ['mapa', 'frase', 'mural'];
setTimeout(function girar() {
  if (auto && visivel && !document.hidden && !$('#luz').open) mudar(ciclo[vez++ % 3]);
  if (auto) setTimeout(girar, 7500);
}, 3800);
document.querySelectorAll('[data-forma]').forEach(b => b.onclick = () => { auto = false; mudar(b.dataset.forma); });
let larguraAntes = W;
addEventListener('resize', () => { medir(); if (W !== larguraAntes) { larguraAntes = W; mudar(forma); } else pintar(); });

function achar(ev) {
  const r = tela.getBoundingClientRect(), x = ev.clientX - r.left, y = ev.clientY - r.top;
  let melhor = -1, dist = 144;
  for (let k = 0; k < N; k++) {
    const d = (agora[k * 4] + agora[k * 4 + 2] / 2 - x) ** 2 + (agora[k * 4 + 1] + agora[k * 4 + 3] / 2 - y) ** 2;
    if (d < dist) { dist = d; melhor = k; }
  }
  return melhor;
}
tela.addEventListener('pointermove', ev => { if (ev.pointerType !== 'mouse' || rodando) return; const k = achar(ev); if (k !== sobre) { sobre = k; pintar(); } });
tela.addEventListener('pointerleave', () => { if (sobre >= 0) { sobre = -1; pintar(); } });
tela.addEventListener('click', ev => { const k = achar(ev); if (k >= 0) window.abrirVisor(todas, k); });
