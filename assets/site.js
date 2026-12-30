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
    if (!calm) setTimeout(function () { if (!touched && !done && scrollY < 300) flip(); }, 2600);
  }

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
