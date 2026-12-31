/*
 * Frota: Combustível.
 * Abastecimentos recebidos da operadora do cartão, sem digitação. Todos os números saem de
 * combustivel.core.js; aqui ficam só a tela e a sincronização.
 * Nesta demonstração a operadora é simulada por demo/seed.js.
 */
(function () {
  'use strict';
  const K = window.CombustivelCore,
    app = () => window.FrotaStable;
  if (!K) return;
  const ABAS = [
    ['geral', 'Visão geral'],
    ['lista', 'Abastecimentos'],
    ['postos', 'Postos e preços'],
    ['consumo', 'Consumo por veículo'],
  ];
  const S = {
    aba: 'geral',
    dias: 30,
    comb: '',
    busca: '',
    pag: 0,
    dados: null,
    sinc: [],
    ocupado: false,
    novos: new Set(),
  };
  const POR_PAGINA = 15;

  const $ = (s, r = document) => r.querySelector(s),
    $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (v) =>
    String(v ?? '').replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' })[c],
    );
  const nf = (v, d = 0) =>
    v == null ? '—' : Number(v).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
  const brl = (v) => (v == null ? '—' : Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }));
  const preco = (v) => (v == null ? '—' : 'R$ ' + nf(v, 3));
  const pct = (v) => (v == null ? '—' : (v > 0 ? '+' : '') + nf(v, 1) + '%');
  const dBR = (d) => (d ? String(d).slice(0, 10).split('-').reverse().join('/') : '—');
  const dHBR = (d) => (d ? dBR(d) + ' ' + String(d).slice(11, 16) : '—');
  const p2 = (n) => String(n).padStart(2, '0');
  const local = (d) =>
    `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(d.getMinutes())}:00`;
  const diaMenos = (n) => {
    const d = new Date();
    d.setDate(d.getDate() - n);
    return local(d).slice(0, 10);
  };
  const placa = (p) => `<span class="plate">${esc(p)}</span>`;
  const aviso = (t) => {
    if (typeof window.toast === 'function') return window.toast(t);
    const e = $('#toast');
    if (e) {
      e.textContent = t;
      e.classList.add('show');
      setTimeout(() => e.classList.remove('show'), 2800);
    }
  };
  const db = () => window.supabase.createClient('demo', 'demo');
  const ativa = () => app() && app().state.current === 'combustivel';

  async function carregar() {
    const c = db();
    const [a, s] = await Promise.all([
      c.from('ctf_abastecimentos').select('*').order('data_evento', { ascending: false }),
      c.from('ctf_sincronizacoes').select('*').order('iniciado_em', { ascending: false }).limit(5),
    ]);
    if (a.error) throw a.error;
    S.dados = a.data || [];
    S.sinc = s.data || [];
  }

  const periodo = (de, ate) => K.filtrar(S.dados, { de, ate, combustivel: S.comb });
  const atual = () => periodo(diaMenos(S.dias - 1), diaMenos(0));
  const anterior = () => periodo(diaMenos(S.dias * 2 - 1), diaMenos(S.dias));
  const principal = (l) => {
    const m = new Map();
    l.filter(K.valido).forEach((a) => m.set(a.combustivel, (m.get(a.combustivel) || 0) + Number(a.litros)));
    return [...m].sort((a, b) => b[1] - a[1]).map((x) => x[0])[0] || '';
  };

  async function sincronizar() {
    if (S.ocupado) return;
    S.ocupado = true;
    desenhar();
    await new Promise((r) => setTimeout(r, 900));
    try {
      const c = db(),
        novos = window.DEMO_OPERADORA ? window.DEMO_OPERADORA(S.dados) : [];
      if (novos.length) {
        const r = await c.from('ctf_abastecimentos').insert(novos);
        if (r.error) throw r.error;
      }
      const r2 = await c
        .from('ctf_sincronizacoes')
        .insert({ iniciado_em: local(new Date()), origem: 'manual', recebidos: novos.length, status: 'concluida' });
      if (r2.error) throw r2.error;
      S.novos = new Set(novos.map((n) => n.cd_abastecimento));
      await carregar();
      aviso(novos.length ? `${novos.length} abastecimentos novos recebidos` : 'Nenhum abastecimento novo');
    } catch (e) {
      console.warn(e);
      aviso('A sincronização falhou. Tente novamente.');
    }
    S.ocupado = false;
    desenhar();
  }

  /* peças */
  const kpi = (r, v, s, cls) =>
    `<article class="stat-card"><span>${esc(r)}</span><strong>${v}</strong><small class="${cls || ''}">${s}</small></article>`;
  const painel = (t, sub, corpo) =>
    `<section class="clean-panel cb-painel"><div class="clean-head"><h3>${esc(t)}</h3><small>${sub}</small></div><div class="cb-corpo">${corpo}</div></section>`;
  const tabela = (cab, linhas) =>
    linhas.length
      ? `<div class="table-wrap"><table class="data-table"><thead><tr>${cab.map((c) => `<th${c[1] ? ' class="cb-num"' : ''}>${esc(c[0])}</th>`).join('')}</tr></thead><tbody>${linhas.join('')}</tbody></table></div>`
      : '<div class="empty">Nenhum abastecimento com esse filtro.</div>';
  const difTag = (v) =>
    v == null ? '—' : `<span class="tag ${v > 2 ? 'red' : v < -1 ? 'green' : 'gray'}">${pct(v)}</span>`;
  const delta = (a, b) => (a && b ? (a / b - 1) * 100 : null);
  const versus = (a, b) => {
    const d = delta(a, b);
    return d == null ? 'sem período anterior' : `${pct(d)} ante os ${S.dias} dias anteriores`;
  };

  function linha(pts) {
    if (pts.length < 2) return '<div class="empty">São necessárias ao menos duas semanas com abastecimento.</div>';
    const W = 720,
      H = 230,
      l = 62,
      r = 20,
      t = 16,
      b = 30,
      ys = pts.map((p) => p.preco),
      lo = Math.min(...ys),
      hi = Math.max(...ys),
      m = (hi - lo || 0.1) * 0.2;
    const x = (i) => l + (i * (W - l - r)) / (pts.length - 1),
      y = (v) => t + (H - t - b) * (1 - (v - lo + m) / (hi - lo + 2 * m));
    const grade = [0, 1, 2, 3]
      .map((k) => {
        const v = lo - m + ((hi - lo + 2 * m) * k) / 3;
        return `<line x1="${l}" x2="${W - r}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" class="cb-grade"/><text x="${l - 8}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end">${nf(v, 2)}</text>`;
      })
      .join('');
    const passo = Math.ceil(pts.length / 6);
    return `<svg class="cb-linha" viewBox="0 0 ${W} ${H}" role="img" aria-label="Preço médio por litro, de ${preco(ys[0])} a ${preco(ys[ys.length - 1])}">${grade}
      <path d="${pts.map((p, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(p.preco).toFixed(1)).join('')}" class="cb-traco"/>
      ${pts.map((p, i) => `<circle cx="${x(i).toFixed(1)}" cy="${y(p.preco).toFixed(1)}" r="4"><title>Semana de ${dBR(p.chave)}: ${preco(p.preco)}, ${nf(p.litros)} L</title></circle>${i % passo === 0 ? `<text x="${x(i).toFixed(1)}" y="${H - 8}" text-anchor="middle">${dBR(p.chave).slice(0, 5)}</text>` : ''}`).join('')}</svg>`;
  }

  /* abas */
  function linhasAbast(l) {
    return l.map((a) => {
      const mot = K.motivoExclusao(a);
      const sit = S.novos.has(a.cd_abastecimento)
        ? '<span class="tag blue">Novo</span>'
        : mot === 'arla'
          ? '<span class="tag gray">Arla</span>'
          : mot
            ? '<span class="tag red">Fora do cálculo</span>'
            : a.status_codigo === 'S'
              ? '<span class="tag green">Tanque cheio</span>'
              : '<span class="tag gray">Parcial</span>';
      return `<tr><td>${dHBR(a.data_evento)}</td><td>${placa(a.placa)}</td><td>${esc(a.posto_nome)}<small class="cb-sub">${esc(a.cidade)}</small></td><td>${esc(a.combustivel)}</td><td class="cb-num">${nf(a.litros, 1)}</td><td class="cb-num">${preco(a.preco_unitario)}</td><td class="cb-num">${brl(a.valor_total)}</td><td class="cb-num">${a.hodometro ? nf(a.hodometro) : '—'}</td><td>${sit}</td></tr>`;
    });
  }
  const CAB = [
    ['Data e hora'],
    ['Placa'],
    ['Posto'],
    ['Combustível'],
    ['Litros', 1],
    ['Preço/L', 1],
    ['Total', 1],
    ['Hodômetro', 1],
    ['Situação'],
  ];

  function geral() {
    const l = atual(),
      e = K.estatPreco(l),
      ea = K.estatPreco(anterior()),
      c = K.consumo(l),
      al = K.alertas(l).slice(0, 5),
      comb = S.comb || principal(l);
    const serie = K.serie(K.filtrar(S.dados, { de: diaMenos(Math.max(S.dias, 90) - 1), combustivel: comb }), 'semana');
    const cmp = K.compararPostos(l, comb).linhas;
    return `<div class="grid stats-grid cb-kpis">
      ${kpi('Gasto com combustível', brl(e.valor), versus(e.valor, ea.valor))}
      ${kpi('Litros abastecidos', nf(e.litros), `${nf(e.n)} abastecimentos`)}
      ${kpi('Preço médio pago', preco(e.medio), versus(e.medio, ea.medio))}
      ${kpi('Consumo da frota', nf(c.frota.kml, 2) + ' km/L', `${c.frota.veiculos_confiaveis} veículos com medição confiável`)}
      ${kpi('Custo por km', brl(c.frota.custo_km), `${nf(c.frota.km)} km medidos`)}
    </div>
    <div class="cb-duas">
      ${painel(`Preço médio do ${comb.replace('DIESEL', 'diesel')}`, 'por semana, em R$/L', linha(serie))}
      ${painel(
        'Precisa de atenção',
        `${al.length} de ${K.alertas(l).length} alertas`,
        al.length
          ? `<ul class="cb-alertas">${al
              .map(
                (a) =>
                  `<li><span class="tag ${a.severidade === 'alta' ? 'red' : a.severidade === 'media' ? 'amber' : 'gray'}">${{ alta: 'Alta', media: 'Média', baixa: 'Baixa' }[a.severidade]}</span><div><b>${esc(a.titulo.replace(/(\d)\.(\d)/g, '$1,$2'))}</b><small>${esc(
                    a.detalhe
                      .replace(/(\d{4})-(\d\d)-(\d\d)/g, '$3/$2/$1')
                      .replace(/(\d{4})-(\d\d)/g, '$2/$1')
                      .replace(/(\d)\.(\d)/g, '$1,$2'),
                  )}</small></div></li>`,
              )
              .join('')}</ul>`
          : '<div class="empty">Nenhum alerta no período.</div>',
      )}
    </div>
    <div class="cb-duas">
      ${painel(
        'Últimos abastecimentos',
        'direto da operadora',
        tabela(
          [['Data e hora'], ['Placa'], ['Posto'], ['Litros', 1], ['Total', 1]],
          l
            .filter(K.valido)
            .slice(0, 7)
            .map(
              (a) =>
                `<tr><td>${dHBR(a.data_evento)}</td><td>${placa(a.placa)}</td><td>${esc(a.posto_nome)} ${S.novos.has(a.cd_abastecimento) ? '<span class="tag blue">Novo</span>' : ''}</td><td class="cb-num">${nf(a.litros, 1)}</td><td class="cb-num">${brl(a.valor_total)}</td></tr>`,
            ),
        ),
      )}
      ${painel(
        'Postos mais baratos',
        esc(comb),
        tabela(
          [['Posto'], ['Preço médio', 1], ['Ante a frota', 1]],
          cmp
            .slice(0, 6)
            .map(
              (p) =>
                `<tr><td>${esc(p.posto)}<small class="cb-sub">${esc(p.cidade)}</small></td><td class="cb-num">${preco(p.medio)}</td><td class="cb-num">${difTag(p.dif_pct)}</td></tr>`,
            ),
        ),
      )}
    </div>`;
  }
  function lista() {
    const q = S.busca,
      l = atual().filter(
        (a) =>
          !q || K.normP(a.placa).includes(K.normP(q) || '\u0000') || K.contem(a.posto_nome, q) || K.contem(a.cidade, q),
      );
    const pags = Math.max(1, Math.ceil(l.length / POR_PAGINA));
    S.pag = Math.min(S.pag, pags - 1);
    return `<div class="module-tools"><input class="search" id="cbBusca" value="${esc(q)}" autocomplete="off" aria-label="Buscar por placa, posto ou cidade" placeholder="Buscar por placa, posto ou cidade…" /></div>
      <div class="table-card">${tabela(CAB, linhasAbast(l.slice(S.pag * POR_PAGINA, (S.pag + 1) * POR_PAGINA)))}</div>
      <div class="cb-pag"><small>${nf(l.length)} abastecimentos, página ${S.pag + 1} de ${pags}</small><button class="btn" type="button" data-pag="-1" ${S.pag ? '' : 'disabled'}>Anterior</button><button class="btn" type="button" data-pag="1" ${S.pag < pags - 1 ? '' : 'disabled'}>Próxima</button></div>`;
  }
  function postos() {
    const l = atual(),
      comb = S.comb || principal(l),
      c = K.compararPostos(l, comb),
      eco = K.economiaPotencial(l);
    return `<div class="grid stats-grid cb-kpis">${kpi('Postos usados', nf(c.linhas.length), esc(comb))}${kpi('Menor preço médio', preco(c.linhas[0] && c.linhas[0].medio), esc(c.linhas[0] ? c.linhas[0].posto : ''))}${kpi('Preço médio da frota', preco(c.geral.medio), 'ponderado pelos litros')}${kpi('Economia possível', brl(eco.total), 'se cada compra fosse no posto mais barato da cidade')}</div>
      ${painel(
        'Comparativo de postos',
        esc(comb),
        tabela(
          [
            ['Posto'],
            ['Cidade'],
            ['Abastecimentos', 1],
            ['Litros', 1],
            ['Preço médio', 1],
            ['Mínimo', 1],
            ['Máximo', 1],
            ['Ante a frota', 1],
          ],
          c.linhas.map(
            (p) =>
              `<tr><td>${esc(p.posto)}</td><td>${esc(p.cidade)}</td><td class="cb-num">${p.n}</td><td class="cb-num">${nf(p.litros)}</td><td class="cb-num">${preco(p.medio)}</td><td class="cb-num">${preco(p.min)}</td><td class="cb-num">${preco(p.max)}</td><td class="cb-num">${difTag(p.dif_pct)}</td></tr>`,
          ),
        ),
      )}`;
  }
  function consumo() {
    const c = K.consumo(atual()),
      mod = new Map((app().state.data.veiculos || []).map((v) => [v.placa, v.modelo]));
    const max = Math.max(...c.veiculos.map((v) => v.kml || 0), 1);
    return painel(
      'Consumo por veículo',
      'medido de tanque cheio a tanque cheio',
      tabela(
        [['Placa'], ['Modelo'], ['Consumo'], ['Km medidos', 1], ['Litros', 1], ['Custo por km', 1], ['Medição']],
        c.veiculos.map(
          (v) =>
            `<tr><td>${placa(v.placa)}</td><td>${esc(mod.get(v.placa) || '—')}</td><td><div class="cb-barra"><i style="width:${(((v.kml || 0) / max) * 100).toFixed(0)}%"></i></div><b>${nf(v.kml, 2)} km/L</b></td><td class="cb-num">${nf(v.km)}</td><td class="cb-num">${nf(v.litros)}</td><td class="cb-num">${brl(v.custo_km)}</td><td>${v.problemas.length ? `<span class="tag amber" title="${esc(v.problemas[0].motivo)}">Conferir hodômetro</span>` : v.confiavel ? '<span class="tag green">Confiável</span>' : '<span class="tag gray">Poucos dados</span>'}</td></tr>`,
        ),
      ),
    );
  }

  function desenhar() {
    if (!ativa()) return;
    const u = S.sinc[0],
      ac = $('#topbarActions'),
      raiz = $('#pageRoot');
    ac.innerHTML = `<button class="btn primary" id="cbSinc" type="button" ${S.ocupado ? 'disabled' : ''}>${S.ocupado ? 'Sincronizando…' : 'Sincronizar agora'}</button>`;
    $('#cbSinc').onclick = sincronizar;
    if (!S.dados) {
      raiz.innerHTML = '<div class="empty">Carregando abastecimentos…</div>';
      return;
    }
    const combs = [...new Set(S.dados.map((a) => a.combustivel))].filter((c) => !/ARLA/.test(c)).sort();
    raiz.innerHTML = `<div class="cb-board">
      <div class="cb-sinc"><p><b>Integração com a operadora ativa.</b> Atualiza sozinha a cada 6 horas. Última: ${u ? `${dHBR(u.iniciado_em)}, ${u.recebidos} ${u.recebidos === 1 ? 'recebido' : 'recebidos'}` : 'nenhuma'}.</p></div>
      <div class="cb-filtros"><div class="view-tabs">${ABAS.map((a) => `<button class="view-tab ${S.aba === a[0] ? 'active' : ''}" type="button" data-aba="${a[0]}" aria-pressed="${S.aba === a[0]}">${a[1]}</button>`).join('')}</div>
        <select class="select" id="cbDias" aria-label="Período">${[30, 60, 90].map((d) => `<option value="${d}" ${d === S.dias ? 'selected' : ''}>Últimos ${d} dias</option>`).join('')}</select>
        <select class="select" id="cbComb" aria-label="Combustível"><option value="">Todos os combustíveis</option>${combs.map((c) => `<option ${c === S.comb ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></div>
      ${{ geral, lista, postos, consumo }[S.aba]()}</div>`;
    $$('[data-aba]', raiz).forEach(
      (b) =>
        (b.onclick = () => {
          S.aba = b.dataset.aba;
          S.pag = 0;
          desenhar();
        }),
    );
    $$('[data-pag]', raiz).forEach(
      (b) =>
        (b.onclick = () => {
          S.pag += Number(b.dataset.pag);
          desenhar();
        }),
    );
    $('#cbDias').onchange = (e) => {
      S.dias = Number(e.target.value);
      S.pag = 0;
      desenhar();
    };
    $('#cbComb').onchange = (e) => {
      S.comb = e.target.value;
      S.pag = 0;
      desenhar();
    };
    const bq = $('#cbBusca');
    if (bq)
      bq.oninput = () => {
        S.busca = bq.value;
        S.pag = 0;
        const p = bq.selectionStart;
        desenhar();
        const n = $('#cbBusca');
        n.focus();
        n.setSelectionRange(p, p);
      };
  }

  async function render() {
    desenhar();
    try {
      await carregar();
      desenhar();
    } catch (e) {
      console.warn(e);
      if (ativa())
        $('#pageRoot').innerHTML =
          '<div class="empty">Não foi possível carregar os abastecimentos. Abra a tela de novo para tentar outra vez.</div>';
    }
  }
  // números dos últimos 30 dias, usados pelo Painel e pelo assistente (null enquanto não carregou)
  function numeros() {
    if (!S.dados) return null;
    const l = K.filtrar(S.dados, { de: diaMenos(29), ate: diaMenos(0) }),
      e = K.estatPreco(l),
      c = K.consumo(l).frota;
    return {
      kml: nf(c.kml, 2) + ' km/L',
      custoKm: brl(c.custo_km),
      texto: `Nos últimos 30 dias foram ${nf(e.n)} abastecimentos: ${nf(e.litros)} litros, ${brl(e.valor)}, preço médio de ${preco(e.medio)} por litro. Consumo medido da frota: ${nf(c.kml, 2)} km/L, com custo de ${brl(c.custo_km)} por km.`,
    };
  }
  // dados do Painel: período pedido, período anterior de mesmo tamanho e o recorte por veículo
  function resumo(dias) {
    if (!S.dados) return null;
    const noPeriodo = K.filtrar(S.dados, { de: diaMenos(dias - 1), ate: diaMenos(0) });
    const antes = K.filtrar(S.dados, { de: diaMenos(dias * 2 - 1), ate: diaMenos(dias) });
    const consumo = K.consumo(noPeriodo);
    const ultimoPorPlaca = new Map();
    S.dados.filter(K.valido).forEach((a) => {
      const ultimo = ultimoPorPlaca.get(a.placa);
      if (!ultimo || a.data_evento > ultimo.data_evento) ultimoPorPlaca.set(a.placa, a);
    });
    const porChave = new Map(K.serie(noPeriodo, dias > 30 ? 'semana' : 'dia').map((p) => [p.chave, p]));
    const colunas =
      dias > 30
        ? [...porChave.values()]
        : Array.from({ length: dias }, (_, i) => {
            const chave = diaMenos(dias - 1 - i);
            return porChave.get(chave) || { chave, valor: 0, litros: 0 };
          });
    return {
      atual: K.estatPreco(noPeriodo),
      anterior: K.estatPreco(antes),
      consumo: consumo.frota,
      consumoAnterior: K.consumo(antes).frota,
      porPlaca: new Map(consumo.veiculos.map((v) => [v.placa, v])),
      ultimoPorPlaca,
      colunas,
    };
  }
  const ultimosDaPlaca = (placa, quantos) =>
    (S.dados || [])
      .filter((a) => a.placa === placa && K.valido(a))
      .sort((a, b) => b.data_evento.localeCompare(a.data_evento))
      .slice(0, quantos);
  const gastoPorMes = () => new Map(K.serie(S.dados || [], 'mes').map((p) => [p.chave, p.valor]));

  window.CombustivelFrota = { render, numeros, resumo, gastoPorMes, ultimosDaPlaca };
  carregar()
    .then(() => {
      if (app()?.state.current === 'dashboard' && app().state.user) app().showPage('dashboard');
    })
    .catch((e) => console.warn(e));
})();
