(function () {
  var en = document.documentElement.lang === 'en';
  var calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* Planilha que vira sistema. Datas relativas a hoje para a situação ser sempre calculada de verdade. */
  var demo = document.getElementById('demo');
  if (demo) {
    var S = en ? {
      raw: 'fleet_control_final_v3.xlsx', sys: 'Fleet documents', go: 'Organize the spreadsheet', back: 'Back to the spreadsheet',
      h0: ['PLATE', 'driver', 'due', 'notes'], h1: ['Plate', 'Driver', 'Due date', 'Status'],
      n0: 'Six rows, plates typed every which way and one vehicle listed twice. Made-up data.',
      n1: 'Six rows became five vehicles, sorted by urgency. The status comes from today’s date.',
      obs: ['renew!!', '?', 'done already?', '', 'same as above?', 'ok'], mail: 'check e-mail',
      late: function (d) { return d + ' days late'; }, soon: function (d) { return 'Due in ' + d + ' days'; }, ok: 'Up to date'
    } : {
      raw: 'controle_frota_FINAL_v3.xlsx', sys: 'Documentos da frota', go: 'Organizar a planilha', back: 'Voltar à planilha',
      h0: ['PLACA', 'motorista', 'venc.', 'obs'], h1: ['Placa', 'Motorista', 'Vence em', 'Situação'],
      n0: 'Seis linhas, cada placa escrita de um jeito e um veículo repetido. Dados fictícios.',
      n1: 'Seis linhas viraram cinco veículos, em ordem de urgência. A situação sai da data de hoje.',
      obs: ['renovar!!', '?', 'já foi?', '', 'igual ao de cima?', 'ok'], mail: 'ver e-mail',
      late: function (d) { return 'Vencido há ' + d + ' dias'; }, soon: function (d) { return 'Vence em ' + d + ' dias'; }, ok: 'Em dia'
    };
    var day = function (n) { var d = new Date(); d.setDate(d.getDate() + n); return d; };
    var two = function (n) { return ('0' + n).slice(-2); };
    var full = function (d) { var a = two(d.getDate()), b = two(d.getMonth() + 1); return (en ? b + '/' + a : a + '/' + b) + '/' + two(d.getFullYear() % 100); };
    var odd = function (d, sep) { var a = [d.getDate(), d.getMonth() + 1]; if (en) a.reverse(); return a.join(sep); };
    var rows = [
      { p: ['tst4z74', 'TST4Z74'], m: ['Carlos A.', 'Carlos Alberto'], due: 6, raw: odd(day(6), '/') },
      { p: ['EXP-8C41', 'EXP8C41'], m: ['MARCOS', 'Marcos Lima'], due: 47, raw: S.mail, hot: 1 },
      { p: ['FIC6C46', 'FIC6C46'], m: ['Ana Paula', 'Ana Paula Reis'], due: -3, raw: odd(day(-3), '.') },
      { p: ['TST 2V68', 'TST2V68'], m: ['joão p', 'João Pedro'], due: 18, raw: odd(day(18), '-') },
      { p: ['tst-4z74', ''], m: ['Carlos Alberto', ''], due: 6, raw: full(day(6)), dup: 1 },
      { p: ['DEM1A23', 'DEM1A23'], m: ['rita', 'Rita Souza'], due: 90, raw: odd(day(90), '/') }
    ];
    var title = demo.querySelector('strong'), btn = demo.querySelector('button'), note = demo.querySelector('.demo-note');
    var heads = demo.querySelectorAll('th'), body = demo.querySelector('tbody'), done = false, touched = false;
    var cell = function (tr, text, cls, wrap) {
      var td = document.createElement('td');
      if (wrap) { var s = document.createElement('span'); s.className = wrap; s.textContent = text; td.appendChild(s); } else td.textContent = text;
      if (cls) td.className = cls;
      tr.appendChild(td);
    };
    rows.forEach(function (r) { r.el = document.createElement('tr'); });
    var paint = function () {
      demo.classList.toggle('done', done);
      title.textContent = done ? S.sys : S.raw;
      btn.textContent = done ? S.back : S.go;
      note.textContent = done ? S.n1 : S.n0;
      heads.forEach(function (h, i) { h.textContent = (done ? S.h1 : S.h0)[i]; });
      var list = done ? rows.filter(function (r) { return !r.dup; }).sort(function (a, b) { return a.due - b.due; }) : rows;
      body.replaceChildren.apply(body, list.map(function (r) {
        var tr = r.el, i = rows.indexOf(r); tr.replaceChildren();
        tr.className = !done && r.dup ? 'dup' : '';
        cell(tr, r.p[+done], '', done ? 'plate' : '');
        cell(tr, r.m[+done]);
        if (done) {
          cell(tr, full(day(r.due)));
          if (r.due < 0) cell(tr, S.late(-r.due), '', 'tag late');
          else if (r.due <= 30) cell(tr, S.soon(r.due), '', 'tag warn');
          else cell(tr, S.ok, '', 'tag ok');
        } else {
          cell(tr, r.raw, r.hot ? 'hot' : i % 2 ? 'odd' : '');
          cell(tr, S.obs[i]);
        }
        return tr;
      }));
    };
    var flip = function () {
      var from = new Map(); rows.forEach(function (r) { if (r.el.isConnected) from.set(r.el, r.el.getBoundingClientRect().top); });
      done = !done; paint();
      if (calm) return;
      Array.prototype.forEach.call(body.children, function (tr, i) {
        var dy = from.has(tr) ? from.get(tr) - tr.getBoundingClientRect().top : 0;
        tr.animate([{ transform: 'translateY(' + dy + 'px)' }, { transform: 'none' }], { duration: 650, delay: i * 45, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' });
      });
    };
    paint();
    demo.hidden = false;
    var lock = function () { body.parentNode.parentNode.style.minHeight = ''; if (!done) body.parentNode.parentNode.style.minHeight = body.parentNode.offsetHeight + 'px'; };
    lock();
    if (document.fonts) document.fonts.ready.then(lock);
    addEventListener('resize', lock);
    btn.addEventListener('click', function () { touched = true; flip(); });
    if (!calm) new IntersectionObserver(function (es, ob) {
      if (!es[0].isIntersecting) return;
      ob.disconnect(); setTimeout(function () { if (!touched && !done) flip(); }, 1100);
    }, { threshold: .75 }).observe(demo);
  }

  /* Rodovia de luzes: pontos soltos que se alinham em faixas */
  function road(cv) {
    var g = cv.getContext('2d'), w, h, ps = [], on = false, id = 0, last = 0, t0 = 0, mx = 0, vx = 0, boost = 0, ys = scrollY;
    var R = function (a, b) { return a + Math.random() * (b - a); };
    var cols = ['255,182,72', '255,226,180', '190,214,255'];
    for (var i = 0; i < (innerWidth < 700 ? 420 : 900); i++) {
      var up = Math.random() < .3, away = Math.random() < .45, lane = Math.ceil(R(0, 5)) * .62;
      ps.push({ x: (away ? -lane : lane) + R(-.07, .07), y: up ? -1.75 : 1.05, z: R(.5, 26), len: R(.8, 4.5), v: R(3, 7) * (away ? 1 : -1),
        c: away ? (Math.random() < .8 ? '255,83,100' : '255,140,120') : cols[Math.random() * 3 | 0],
        cx: R(-11, 11), cy: R(-6, 6), cz: R(1.5, 18), a: R(0, 6.28), b: R(-1, 1), wait: R(0, .45) });
    }
    var size = function () {
      var d = Math.min(devicePixelRatio || 1, 1.5); w = cv.clientWidth; h = cv.clientHeight;
      cv.width = w * d; cv.height = h * d; g.setTransform(d, 0, 0, d, 0, 0); if (!on) draw(1, 0);
    };
    var draw = function (order, time) {
      g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, w, h); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
      var narrow = w < 960, ox = w * (narrow ? .55 : .7) - vx * w * .05, oy = h * (narrow ? .34 : .47), f = Math.max(w, 700) * .42;
      ps.forEach(function (p) {
        var o = Math.min(1, Math.max(0, (order - p.wait) / .55)); o = o * o * (3 - 2 * o);
        var a = p.a + time * p.b, z1 = p.z, z2 = p.z + p.len * (1 + boost);
        var bend = function (z) { return z * z * .011 + vx * z * .03; };
        var hx = p.cx + Math.sin(a) * .8, hy = p.cy + Math.cos(a) * .8;
        var X1 = hx + (p.x + bend(z1) - hx) * o, Y1 = hy + (p.y - hy) * o, Z1 = p.cz + (z1 - p.cz) * o;
        var tx = hx + Math.cos(a * 2) * .45, ty = hy + Math.sin(a * 2) * .45;
        var X2 = tx + (p.x + bend(z2) - tx) * o, Y2 = ty + (p.y - ty) * o, Z2 = p.cz + (z2 - p.cz) * o;
        var al = Math.min(1, (27 - z1) / 9) * Math.min(1, (z1 - .3) * 2) * o + .55 * (1 - o); if (al <= 0) return;
        var wd = Math.min(5, Math.max(.7, 5 / Z1));
        g.beginPath(); g.moveTo(ox + X1 / Z1 * f, oy + Y1 / Z1 * f); g.lineTo(ox + X2 / Z2 * f, oy + Y2 / Z2 * f);
        g.strokeStyle = 'rgba(' + p.c + ',' + al * .16 + ')'; g.lineWidth = wd * 4.5; g.stroke();
        g.strokeStyle = 'rgba(' + p.c + ',' + al * .85 + ')'; g.lineWidth = wd; g.stroke();
      });
    };
    var tick = function (now) {
      id = on ? requestAnimationFrame(tick) : 0;
      var dt = Math.min(.05, (now - last) / 1000 || 0); t0 += Math.min(1, (now - last) / 1000 || 0); last = now;
      vx += (mx - vx) * .05; boost += (Math.min(2.5, Math.abs(scrollY - ys) / 22) - boost) * .12; ys = scrollY;
      ps.forEach(function (p) { p.z += p.v * dt * (1 + boost * 2); if (p.z < .35) p.z += 25.6; if (p.z > 26) p.z -= 25.6; });
      draw(Math.min(1, Math.max(0, (t0 - .5) / 2.6)), t0);
    };
    addEventListener('resize', size); size();
    if (calm) return;
    addEventListener('pointermove', function (e) { mx = e.clientX / innerWidth * 2 - 1; }, { passive: true });
    new IntersectionObserver(function (es) {
      on = es[es.length - 1].isIntersecting; if (on && !id) { last = performance.now(); id = requestAnimationFrame(tick); }
    }).observe(cv);
  }
  document.querySelectorAll('.road').forEach(road);

  /* Movimento ligado à rolagem */
  var top = document.querySelector('.top'), clamp = function (n) { return Math.min(1, Math.max(0, n)); };
  var facts = document.querySelector('.facts'), words = [], line = document.querySelector('.time');
  if (!calm) {
    document.documentElement.classList.add('js');
    words = facts.textContent.split(' ').map(function (t) { var s = document.createElement('span'); s.textContent = t; return s; });
    facts.replaceChildren(); words.forEach(function (s) { facts.append(s, ' '); });
    var log = document.querySelector('.log');
    log.querySelectorAll('li').forEach(function (l, i) { l.style.setProperty('--i', i); });
    new IntersectionObserver(function (es, ob) { if (es[0].isIntersecting) { log.classList.add('on'); ob.disconnect(); } }, { threshold: .3 }).observe(log);
  }
  var gals = document.querySelectorAll('[data-gallery]'), steps = document.querySelectorAll('.steps'), queued = false;
  var move = function () {
    queued = false; var H = innerHeight; top.classList.toggle('solid', scrollY > 40);
    if (calm) return;
    var r = facts.getBoundingClientRect(), k = clamp((H * .85 - r.top) / (H * .35 + r.height)) * words.length;
    words.forEach(function (s, i) { s.classList.toggle('on', i < k); });
    gals.forEach(function (el) { el.style.setProperty('--t', (1 - clamp((H - el.getBoundingClientRect().top) / (H * .6))).toFixed(3)); });
    steps.forEach(function (ol) { var q = clamp((H * .88 - ol.getBoundingClientRect().top) / (H * .4)); Array.prototype.forEach.call(ol.children, function (li, i) { li.classList.toggle('on', q * ol.children.length > i + .2); }); });
    r = line.getBoundingClientRect(); line.style.setProperty('--p', clamp((H * .7 - r.top) / r.height).toFixed(3));
  };
  var ask = function () { if (!queued) { queued = true; requestAnimationFrame(move); } };
  addEventListener('scroll', ask, { passive: true }); addEventListener('resize', ask); move();

  /* Capturas: trocar e ampliar */
  var box = document.getElementById('zoom');
  document.querySelectorAll('[data-gallery]').forEach(function (g) {
    var big = g.querySelector('.zoom'), img = big.querySelector('img'), all = g.querySelectorAll('.views button');
    all.forEach(function (b) {
      b.addEventListener('click', function () {
        img.src = b.dataset.src; img.alt = b.textContent; img.className = b.dataset.phone ? 'phone' : '';
        all.forEach(function (x) { x.setAttribute('aria-pressed', x === b); });
      });
    });
    big.addEventListener('click', function () {
      box.querySelector('img').src = img.src; box.querySelector('img').alt = img.alt;
      box.querySelector('span').textContent = img.alt; box.showModal();
    });
  });
  box.addEventListener('click', function (e) { if (e.target === box) box.close(); });

  var copy = document.getElementById('copy'), label = copy.textContent;
  copy.addEventListener('click', function () {
    navigator.clipboard.writeText(document.getElementById('email').textContent).then(function () {
      copy.textContent = copy.dataset.done; setTimeout(function () { copy.textContent = label; }, 1800);
    }, function () { getSelection().selectAllChildren(document.getElementById('email')); });
  });
})();
