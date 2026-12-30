// Globo 3D: Terra com dia/noite em tempo real, países visitados acesos, rotas animadas.
import * as THREE from './vendor/three.module.min.js';

const D = window.DADOS, cv = document.getElementById('globo'), rotulos = document.getElementById('rotulos');
const RAD = Math.PI / 180, celular = matchMedia('(max-width:860px)');
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, powerPreference: 'high-performance' }); }
catch (e) { document.body.classList.add('sem3d'); }
if (renderer) iniciar();

function vec(lat, lon, r = 1) {
  const phi = (lon + 180) * RAD, th = (90 - lat) * RAD;
  return new THREE.Vector3(-Math.cos(phi) * Math.sin(th) * r, Math.cos(th) * r, Math.sin(phi) * Math.sin(th) * r);
}
function latlon(v) {
  const n = v.clone().normalize();
  let lon = Math.atan2(n.z, -n.x) / RAD - 180;
  if (lon < -180) lon += 360;
  return [90 - Math.acos(n.y) / RAD, lon];
}

async function iniciar() {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const cena = new THREE.Scene(), cam = new THREE.PerspectiveCamera(35, 1, .05, 60);
  const loader = new THREE.TextureLoader();
  const sufixo = (celular.matches || renderer.capabilities.maxTextureSize < 4096) ? '-2k' : '';
  const tex = u => { const t = loader.load(u, () => document.body.classList.add('globo-pronto')); t.anisotropy = 8; return t; };

  // camada pintada com os países
  const tela = document.createElement('canvas');
  tela.width = sufixo ? 2048 : 4096; tela.height = tela.width / 2;
  const ctx = tela.getContext('2d');
  const camada = new THREE.CanvasTexture(tela); camada.anisotropy = 8;
  const mundo = await (await fetch('mundo.json')).json();
  const px = (lon, lat) => [(lon + 180) / 360 * tela.width, (90 - lat) / 180 * tela.height];
  let acesos = new Set();
  function pintar() {
    ctx.clearRect(0, 0, tela.width, tela.height);
    const k = tela.width / 4096;
    for (const p of mundo) {
      const visitado = p.n.length, aceso = p.n.some(n => acesos.has(n));
      ctx.beginPath();
      for (const anel of p.a) { anel.forEach(([lo, la], i) => { const [x, y] = px(lo, la); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.closePath(); }
      if (visitado) { ctx.fillStyle = aceso ? 'rgba(255,176,56,.82)' : 'rgba(255,176,56,.34)'; ctx.fill(); }
      ctx.lineWidth = (aceso ? 2.6 : visitado ? 1.8 : 1.1) * k;
      ctx.strokeStyle = aceso ? '#fff3d6' : visitado ? 'rgba(255,205,120,.95)' : 'rgba(190,215,255,.20)';
      ctx.stroke();
    }
    // países muito pequenos ganham um ponto
    for (const [n, d] of Object.entries(D.paises)) {
      if (!['Cingapura', 'Vaticano', 'Mônaco', 'Andorra', 'Ilhas Cayman', 'Luxemburgo', 'Montenegro', 'Bahrein', 'Catar', 'Bahamas', 'Porto Rico'].includes(n)) continue;
      const [x, y] = px(d.c[1], d.c[0]);
      ctx.beginPath(); ctx.arc(x, y, (acesos.has(n) ? 8 : 4) * k, 0, 7); ctx.fillStyle = acesos.has(n) ? '#fff3d6' : '#ffc46b'; ctx.fill();
    }
    camada.needsUpdate = true;
  }
  pintar();

  const sol = new THREE.Vector3();
  function acertarSol() {
    const a = new Date(), h = a.getUTCHours() + a.getUTCMinutes() / 60;
    const dia = (Date.UTC(a.getUTCFullYear(), a.getUTCMonth(), a.getUTCDate()) - Date.UTC(a.getUTCFullYear(), 0, 0)) / 864e5;
    sol.copy(vec(23.44 * Math.sin(2 * Math.PI * (dia - 81) / 365), -15 * (h - 12)));
  }
  acertarSol(); setInterval(acertarSol, 60000);

  const V = `varying vec2 vUv; varying vec3 vN; varying vec3 vP;
    void main(){ vUv=uv; vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;
  const terra = new THREE.Mesh(new THREE.SphereGeometry(1, 128, 96), new THREE.ShaderMaterial({
    uniforms: { dia: { value: tex(`tex/dia${sufixo}.jpg`) }, noite: { value: tex(`tex/noite${sufixo}.jpg`) }, camada: { value: camada }, sol: { value: sol } },
    vertexShader: V,
    fragmentShader: `uniform sampler2D dia,noite,camada; uniform vec3 sol; varying vec2 vUv; varying vec3 vN; varying vec3 vP;
      void main(){
        vec3 n=normalize(vN), v=normalize(cameraPosition-vP);
        float l=dot(n,sol), m=smoothstep(-.18,.28,l);
        vec3 d=texture2D(dia,vUv).rgb, q=texture2D(noite,vUv).rgb;
        vec3 cor=mix(q*1.35+d*.20, d*(.55+.65*max(l,0.)), m);
        vec4 c=texture2D(camada,vUv); cor=mix(cor,c.rgb,c.a);
        float borda=pow(1.-max(dot(n,v),0.),2.6);
        cor+=vec3(.25,.55,1.)*borda*(.35+.65*m);
        gl_FragColor=vec4(cor,1.); }`
  }));
  cena.add(terra);
  cena.add(new THREE.Mesh(new THREE.SphereGeometry(1.16, 96, 64), new THREE.ShaderMaterial({
    vertexShader: V, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    fragmentShader: `varying vec3 vN; varying vec3 vP; void main(){
      float f=pow(clamp(-dot(normalize(vN),normalize(cameraPosition-vP))/.52,0.,1.),2.4);
      gl_FragColor=vec4(.28,.56,1.,1.)*f*.85; }`
  })));
  // estrelas
  const est = new Float32Array(2400 * 3);
  for (let i = 0; i < 2400; i++) { const v = new THREE.Vector3().randomDirection().multiplyScalar(18 + Math.random() * 14); est.set([v.x, v.y, v.z], i * 3); }
  const gEst = new THREE.BufferGeometry(); gEst.setAttribute('position', new THREE.BufferAttribute(est, 3));
  const estrelas = new THREE.Points(gEst, new THREE.PointsMaterial({ color: 0xcfe0ff, size: .07, transparent: true, opacity: .8 }));
  cena.add(estrelas);

  // rotas
  const rotas = new THREE.Group(); cena.add(rotas);
  const brilho = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, '#fff'); r.addColorStop(.25, '#ffd58a'); r.addColorStop(1, 'rgba(255,170,40,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  const sprite = () => new THREE.Sprite(new THREE.SpriteMaterial({ map: brilho, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  const aviao = sprite(), casa = sprite(); casa.position.copy(vec(...D.casa, 1.006)); cena.add(casa, aviao);
  let trechos = [], t0 = 0;
  function arco(a, b) {
    const va = vec(...a), vb = vec(...b), ang = va.angleTo(vb), eixo = va.clone().cross(vb).normalize();
    const pts = [];
    for (let i = 0; i <= 60; i++) { const t = i / 60; pts.push(va.clone().applyAxisAngle(eixo, ang * t).multiplyScalar(1.004 + Math.sin(Math.PI * t) * Math.min(.28, ang * .2))); }
    return new THREE.CatmullRomCurve3(pts);
  }
  function tracar(pontos, raio) {
    rotas.children.forEach(m => { m.geometry.dispose(); m.material.dispose(); }); rotas.clear(); trechos = [];
    for (let i = 1; i < pontos.length; i++) {
      const curva = arco(pontos[i - 1], pontos[i]);
      const geo = new THREE.TubeGeometry(curva, 90, raio, 6, false); geo.setDrawRange(0, 0);
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffd08a, transparent: true, opacity: .9 }));
      rotas.add(m); trechos.push({ curva, geo });
    }
    t0 = performance.now();
  }

  // câmera
  const atual = { lat: 5, lon: -40, d: 4, ox: 0, oy: 0 }, alvo = { ...atual };
  let modo = 'inicio', parada = -1, escolhido = null, W = 1, H = 1, vel = 0, mexeu = 0;
  const distPara = raioPx => 1 / Math.sin(Math.atan(raioPx / (H / 2) * Math.tan(cam.fov * RAD / 2)));
  let zoom = 1;
  function enquadrar() {
    const m = celular.matches;
    if (modo === 'inicio') { alvo.ox = m ? 0 : -W * .22; alvo.oy = m ? H * .235 : 0; alvo.d = distPara(m ? Math.min(W * .40, H * .19) : Math.min(H * .39, W * .27)); }
    else if (modo === 'rota') { alvo.ox = m ? 0 : -W * .2; alvo.oy = m ? H * .24 : 0; zoom = zoom || 1; alvo.d = distPara(m ? Math.min(W * .46, H * .24) : Math.min(H * .41, W * .28)) * zoom; }
    else { alvo.ox = m ? 0 : -W * .18; alvo.oy = m ? H * .22 : 0; alvo.d = distPara(m ? Math.min(W * .46, H * .26) : Math.min(H * .42, W * .27)) * zoom; }
  }
  function medir() {
    W = innerWidth; H = cv.clientHeight || innerHeight;
    renderer.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix(); enquadrar();
  }
  addEventListener('resize', medir); medir(); atual.d = alvo.d * 1.9; atual.ox = alvo.ox; atual.oy = alvo.oy;

  // rótulos HTML sobre o globo
  let marcas = [];
  function rotular(lista) {
    rotulos.textContent = '';
    marcas = lista.map(([nome, c]) => { const s = document.createElement('span'); s.textContent = nome; rotulos.append(s); return { s, p: vec(c[0], c[1], 1.01) }; });
  }

  function focar(pontos, fator = 1) {
    const soma = new THREE.Vector3(); pontos.forEach(c => soma.add(vec(...c)));
    const [lat, lon] = latlon(soma); const meio = soma.normalize();
    const abertura = Math.max(...pontos.map(c => meio.angleTo(vec(...c))));
    alvo.lat = Math.max(-55, Math.min(62, lat)); alvo.lon = lon;
    zoom = Math.min(1.08, Math.max(.66, .56 + abertura * .9)) * fator;
  }
  function irParada(i) {
    parada = i; const p = D.paradas[i];
    const cs = p.paises.map(n => D.paises[n].c);
    acesos = new Set(p.paises); pintar();
    const soBrasil = p.paises.join() === 'Brasil';
    const pts = [D.casa, ...p.paises.filter(n => n !== 'Brasil').map(n => D.paises[n].c)];
    focar(soBrasil ? [D.casa] : cs, 1); enquadrar();
    tracar(soBrasil ? [D.casa, [-3.1, -60]] : pts, .0028 * zoom + .0008);
    rotular(p.paises.map(n => [n, D.paises[n].c]));
  }
  function irPais(nome) {
    escolhido = nome; const d = D.paises[nome];
    acesos = new Set([nome]); pintar(); alvo.lat = d.c[0]; alvo.lon = d.c[1]; zoom = .88; vel = 0; mexeu = performance.now() + 60000;
    tracar([D.casa, d.c], .0026); rotular([[nome, d.c]]); enquadrar();
  }
  addEventListener('escolher-pais', ev => { if (modo !== 'atlas') { modo = 'atlas'; } irPais(ev.detail); });
  addEventListener('parada', ev => { if (modo === 'rota') irParada(ev.detail); else parada = ev.detail; });
  addEventListener('modo', ev => {
    if (ev.detail === modo) return;
    modo = ev.detail; zoom = 1; mexeu = 0;
    if (modo === 'inicio') { acesos = new Set(); pintar(); tracar([], 0); rotular([]); alvo.lat = 5; }
    if (modo === 'rota') irParada(Math.max(0, parada));
    if (modo === 'atlas') { acesos = new Set(); pintar(); tracar([], 0); rotular([]); if (escolhido) irPais(escolhido); else { alvo.lat = 15; } }
    enquadrar();
  });

  // arrastar e tocar
  let arr = null;
  const area = document.getElementById('mundo');
  area.addEventListener('pointerdown', ev => {
    if (ev.target.closest('a,button,input,.cartao,.painel,.hero-txt')) return;
    arr = { x: ev.clientX, y: ev.clientY, x0: ev.clientX, y0: ev.clientY }; vel = 0;
  });
  addEventListener('pointermove', ev => {
    if (!arr) return;
    const k = .22 * (alvo.d - 1) / 2.2 + .06, dx = ev.clientX - arr.x, dy = ev.clientY - arr.y;
    alvo.lon -= dx * k; atual.lon -= dx * k;
    if (ev.pointerType === 'mouse' || modo === 'atlas') alvo.lat = Math.max(-70, Math.min(75, alvo.lat + dy * k));
    vel = -dx * k; arr.x = ev.clientX; arr.y = ev.clientY; mexeu = performance.now() + 6000;
  });
  const raio = new THREE.Raycaster();
  function paisEm(x, y) {
    const r = cv.getBoundingClientRect();
    raio.setFromCamera(new THREE.Vector2((x - r.left) / r.width * 2 - 1, -(y - r.top) / r.height * 2 + 1), cam);
    const hit = raio.intersectObject(terra)[0]; if (!hit) return null;
    const [lat, lon] = latlon(hit.point);
    for (const p of mundo) {
      if (!p.n.length) continue;
      for (const a of p.a) {
        let dentro = false;
        for (let i = 0, j = a.length - 1; i < a.length; j = i++) {
          const [xi, yi] = a[i], [xj, yj] = a[j];
          if ((yi > lat) !== (yj > lat) && lon < (xj - xi) * (lat - yi) / (yj - yi) + xi) dentro = !dentro;
        }
        if (dentro) return p.n[0];
      }
    }
    let melhor = null, dist = 2.2;
    for (const [n, d] of Object.entries(D.paises)) { const q = Math.hypot(d.c[0] - lat, d.c[1] - lon); if (q < dist) { dist = q; melhor = n; } }
    return melhor;
  }
  addEventListener('pointerup', ev => {
    if (arr && Math.hypot(ev.clientX - arr.x0, ev.clientY - arr.y0) < 8) {
      const n = paisEm(ev.clientX, ev.clientY);
      if (n) { dispatchEvent(new CustomEvent('pais-tocado', { detail: n })); }
    }
    arr = null;
  });
  addEventListener('pointercancel', () => arr = null);

  // laço
  let visivel = true, antes = performance.now();
  new IntersectionObserver(([en]) => visivel = en.isIntersecting).observe(area);
  const tmp = new THREE.Vector3();
  renderer.setAnimationLoop(agora => {
    const dt = Math.min(.05, (agora - antes) / 1000); antes = agora;
    if (!visivel) return;
    if (!arr) {
      if (modo === 'inicio') { alvo.lon += dt * 4; atual.lon += dt * 4 * .0; }
      alvo.lon += vel * .9; vel *= Math.pow(.04, dt);
      if (modo === 'atlas' && !escolhido && agora > mexeu) alvo.lon += dt * 3;
    }
    const k = 1 - Math.exp(-dt * 2.8);
    atual.lon += ((((alvo.lon - atual.lon) % 360) + 540) % 360 - 180) * k;
    for (const c of ['lat', 'd', 'ox', 'oy']) atual[c] += (alvo[c] - atual[c]) * k;
    cam.position.copy(vec(atual.lat, atual.lon, atual.d)); cam.lookAt(0, 0, 0);
    cam.setViewOffset(W, H, atual.ox, atual.oy, W, H);
    estrelas.rotation.y += dt * .004;
    const esc = (atual.d - 1) * .028;
    casa.scale.setScalar(esc * (1 + .35 * Math.sin(agora / 350)));
    casa.visible = modo !== 'inicio' || true;
    // animação das rotas
    let t = (agora - t0) / 900, voando = false;
    trechos.forEach((tr, i) => {
      const f = Math.max(0, Math.min(1, t * 1.0 - i * (trechos.length > 6 ? .45 : .75)));
      const n = tr.geo.index.count; tr.geo.setDrawRange(0, Math.floor(n * f / 36) * 36);
      if (f > 0 && f < 1) { tr.curva.getPointAt(f, aviao.position); voando = true; }
    });
    aviao.visible = voando; aviao.scale.setScalar(esc * 1.8);
    renderer.render(cena, cam);
    const postos = [];
    for (const m of marcas) {
      let frente = m.p.dot(tmp.copy(cam.position).sub(m.p)) > 0;
      tmp.copy(m.p).project(cam);
      m.s.style.transform = `translate(${(tmp.x + 1) / 2 * W}px,${(1 - tmp.y) / 2 * H}px)`;
      const x = (tmp.x + 1) / 2 * W, y = (1 - tmp.y) / 2 * H;  // esconde rótulos que se sobrepõem
      if (frente && postos.some(([a, b]) => Math.abs(a - x) < 92 && Math.abs(b - y) < 24)) frente = false;
      else if (frente) postos.push([x, y]);
      m.s.style.opacity = frente && modo !== 'inicio' ? 1 : 0;
    }
  });
}
