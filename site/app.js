// Interface: rota, atlas, cadernos, álbum e visor de fotos. Funciona mesmo sem o globo.
const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
const emitir = (nome, detail) => dispatchEvent(new CustomEvent(nome, { detail }));
const D = window.DADOS;

if (D) {
  // qual cena está na tela
  const cenas = ['inicio', 'rota', 'atlas'].map(id => document.getElementById(id));
  const paradas = $$('.parada');
  let modo = '', parada = -1;
  function rolar() {
    const meio = innerHeight * .55;
    const m = cenas.reduce((a, s) => s.getBoundingClientRect().top <= meio ? s.id : a, 'inicio');
    if (m !== modo) { modo = m; document.body.dataset.modo = m; emitir('modo', m); }
    if (m === 'rota') {
      const ref = innerHeight * (innerWidth <= 860 ? .72 : .55);
      let i = 0; paradas.forEach((p, k) => { if (p.getBoundingClientRect().top <= ref) i = k; });
      if (i !== parada) { parada = i; paradas.forEach((p, k) => p.classList.toggle('ativa', k === i)); emitir('parada', i); $('#ano-atual').textContent = D.paradas[i].ano; }
      const r = $('#rota').getBoundingClientRect();
      $('#regua i').style.transform = `scaleX(${Math.max(0, Math.min(1, -r.top / (r.height - innerHeight)))})`;
    }
    $('.topo').classList.toggle('rolado', scrollY > 30);
  }
  const regua = document.createElement('div'); regua.id = 'regua'; regua.innerHTML = '<b id="ano-atual"></b><span><i></i></span>'; document.body.append(regua);
  let pedido = false;
  addEventListener('scroll', () => { if (!pedido) { pedido = true; requestAnimationFrame(() => { pedido = false; rolar(); }); } }, { passive: true });
  addEventListener('load', () => { rolar(); setTimeout(() => emitir('modo', modo), 400); });
  rolar();

  // atlas
  const ficha = $('#ficha'), lista = $('#lista'), busca = $('#busca');
  let cont = '';
  const semAcento = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  function filtrar() {
    const q = semAcento(busca.value);
    $$('li', lista).forEach(li => li.hidden = (cont && li.dataset.cont !== cont) || (q && !semAcento(li.textContent).includes(q)));
  }
  busca.addEventListener('input', filtrar);
  $('#continentes').addEventListener('click', ev => {
    const b = ev.target.closest('button'); if (!b) return;
    cont = b.dataset.cont; $$('button', ev.currentTarget).forEach(x => x.setAttribute('aria-pressed', x === b)); filtrar();
  });
  const el = (tag, props = {}, ...filhos) => { const n = Object.assign(document.createElement(tag), props); n.append(...filhos); return n; };
  function abrirPais(nome) {
    const d = D.paises[nome]; if (!d) return;
    ficha.textContent = '';
    const fechar = el('button', { className: 'voltar', textContent: '← todos os países' });
    fechar.onclick = () => { ficha.textContent = ''; $('.painel').classList.remove('com-ficha'); };
    ficha.append(fechar, el('p', { className: 'sobretitulo', textContent: d.cont + (d.anos.length ? ' · ' + d.anos.join(', ') : ' · a minha casa') }), el('h3', { textContent: nome }));
    if (d.fotos.length) {
      const tira = el('div', { className: 'tira' });
      d.fotos.forEach(f => { const b = el('button', { className: 'mini' }, el('img', { src: f.mini, alt: f.leg, loading: 'lazy' })); b.dataset.foto = f.src; b.dataset.leg = f.leg; tira.append(b); });
      ficha.append(tira);
    }
    if (d.total) ficha.append(el('a', { className: 'botao', href: 'lentes.html#' + semAcento(nome).replace(/[^a-z0-9]+/g, '-'), textContent: d.total === 1 ? "Ver a foto" : `Ver as ${d.total} fotos` }));
    if (d.relatos.length) d.relatos.slice(0, 6).forEach(r => ficha.append(el('a', { className: 'trecho', href: r.u }, el('strong', { textContent: r.t }), el('span', { textContent: r.x }), el('em', { textContent: 'Diário de ' + r.ano + ' →' }))));
    else ficha.append(el('p', { className: 'nota', textContent: 'Ainda vou contar minha passagem por este país.' }));
    $('.painel').classList.add('com-ficha'); $('.painel').scrollTop = 0;
  }
  function escolher(nome, rolarAte) {
    abrirPais(nome);
    if (rolarAte) { document.getElementById('atlas').scrollIntoView(); requestAnimationFrame(() => { rolar(); emitir('escolher-pais', nome); }); }
    else emitir('escolher-pais', nome);
  }
  document.addEventListener('click', ev => {
    const b = ev.target.closest('[data-ir]'); if (b) escolher(b.dataset.ir, !b.closest('#atlas'));
  });
  addEventListener('pais-tocado', ev => {
    if (modo === 'atlas') escolher(ev.detail, false); else escolher(ev.detail, true);
  });

  // cadernos
  $('.abas').addEventListener('click', ev => {
    const b = ev.target.closest('button'); if (!b) return;
    const troca = () => { $$('.abas button').forEach(x => x.setAttribute('aria-selected', x === b)); $$('.frase').forEach(f => f.hidden = f.dataset.tema !== b.dataset.tema); };
    document.startViewTransition ? document.startViewTransition(troca) : troca();
  });

  // números que contam
  $$('[data-conta]').forEach(d => {
    const fim = +d.dataset.conta, t0 = performance.now();
    const passo = t => { const f = Math.min(1, (t - t0) / 1600); d.textContent = Math.round(fim * (1 - Math.pow(1 - f, 3))); if (f < 1) requestAnimationFrame(passo); };
    requestAnimationFrame(passo);
  });
}

// visor de fotos
const luz = $('#luz');
if (luz) {
  let grupo = [], i = 0;
  const mostrar = () => { const b = grupo[i]; $('img', luz).src = b.dataset.foto; $('img', luz).alt = b.dataset.leg; $('p', luz).textContent = b.dataset.leg.replace(/ — $/, ''); };
  const andar = n => { i = (i + n + grupo.length) % grupo.length; mostrar(); };
  document.addEventListener('click', ev => {
    const b = ev.target.closest('[data-foto]'); if (!b) return;
    grupo = $$('[data-foto]', b.closest('.tira,.mosaico,.texto') || document).filter(x => !x.hidden);
    i = grupo.indexOf(b); mostrar(); luz.showModal();
  });
  window.abrirVisor = (lista, k) => { grupo = lista.map(f => ({ dataset: { foto: f.src, leg: f.leg } })); i = k; mostrar(); luz.showModal(); };
  $('.fecha', luz).onclick = () => luz.close(); $('.ant', luz).onclick = () => andar(-1); $('.prox', luz).onclick = () => andar(1);
  luz.addEventListener('click', ev => { if (ev.target === luz) luz.close(); });
  luz.addEventListener('keydown', ev => { if (ev.key === 'ArrowLeft') andar(-1); if (ev.key === 'ArrowRight') andar(1); });
  let x0 = null;
  luz.addEventListener('touchstart', ev => x0 = ev.touches[0].clientX, { passive: true });
  luz.addEventListener('touchend', ev => { const dx = ev.changedTouches[0].clientX - x0; if (Math.abs(dx) > 50) andar(dx < 0 ? 1 : -1); });
}

// progresso de leitura onde o navegador não tem animação por rolagem
const prog = $('.progresso');
if (prog && !CSS.supports('animation-timeline: scroll()')) addEventListener('scroll', () => prog.style.transform = `scaleX(${scrollY / (document.body.scrollHeight - innerHeight)})`, { passive: true });
