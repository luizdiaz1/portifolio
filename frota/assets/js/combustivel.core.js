/*
 * Frota: combustível: cálculos puros (preços, consumo, economia, alertas)
 * Entrada: linhas de ctf_abastecimentos (data_evento 'AAAA-MM-DDThh:mm:ss', litros,
 * preco_unitario, valor_total, hodometro, status_codigo, cancelado, placa, cod_posto,
 * cidade, combustivel). Nada é preenchido por estimativa: dia sem abastecimento não
 * tem preço, abastecimento inválido não entra, consumo sem base confiável fica sem valor.
 */
(function (raiz, fabrica) {
  const api = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else raiz.CombustivelCore = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // status que não valem para a média, os mesmos da Eficiência
  const STATUS_DESCARTADOS = ['L', 'Z', 'K', 'F', 'C', 'A'];
  const STATUS_TOTAL = 'S'; // "TOTAL" (tanque cheio): único que fecha trecho de consumo
  const MAX_TRECHO_KM = 4000; // trechos maiores são descartados (mesma regra do KM/L)
  const PADRAO = {
    alerta_aumento_pct: 3,
    alerta_reducao_pct: 3,
    alerta_acima_media_pct: 5,
    alerta_posto_dif_pct: 8,
    consumo_desvio_pct: 25,
    kml_min: 1,
    kml_max: 25,
    janela_comparacao_dias: 7,
  };

  const n = (v) => {
    const x = Number(v);
    return Number.isFinite(x) ? x : null;
  };
  const r2 = (v) => (v === null || v === undefined ? null : Math.round(v * 100) / 100);
  const r4 = (v) => (v === null || v === undefined ? null : Math.round(v * 10000) / 10000);
  const dia = (a) => String(a.data_evento || '').slice(0, 10);
  const mes = (a) => dia(a).slice(0, 7);
  const ms = (d) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
  const diasEntre = (a, b) => Math.round((ms(b) - ms(a)) / 86400000);
  function semana(a) {
    // segunda-feira da semana, AAAA-MM-DD
    const d = dia(a),
      t = new Date(ms(d)),
      w = (t.getUTCDay() + 6) % 7;
    return new Date(ms(d) - w * 86400000).toISOString().slice(0, 10);
  }
  const porData = (a, b) =>
    String(a.data_evento).localeCompare(String(b.data_evento)) ||
    String(a.cd_abastecimento).localeCompare(String(b.cd_abastecimento));
  // a operadora manda o combustível como código de 1 letra; os códigos de ARLA vêm do cadastro (template 39) via definirNomes()
  let arlaCodigos = new Set(['U', 'V']);
  function definirNomes(nomes) {
    const c = Object.keys(nomes || {}).filter((k) => /ARLA/i.test(nomes[k]));
    if (c.length) arlaCodigos = new Set(c);
  }
  const ehArla = (a) =>
    /ARLA/i.test(String(a.combustivel || '')) || arlaCodigos.has(String(a.combustivel || '').trim());
  const chaveVeiculo = (a) => (a.veiculo_id != null ? `v${a.veiculo_id}` : a.placa ? `p${a.placa}` : null);

  // Fora dos cálculos de preço e valor: cancelados, status descartados, valores zerados e Arla.
  // motivoExclusao() devolve o motivo ('' = entra), para a lista explicar.
  function motivoExclusao(a) {
    if (!a || !a.data_evento) return 'incompleto';
    if (a.cancelado) return 'cancelado';
    if (STATUS_DESCARTADOS.includes(String(a.status_codigo || '').toUpperCase())) return 'status';
    if (!(n(a.litros) > 0 && n(a.preco_unitario) > 0 && n(a.valor_total) > 0)) return 'incompleto';
    if (ehArla(a)) return 'arla';
    return '';
  }
  const valido = (a) => motivoExclusao(a) === '';

  // busca por texto sem acento/maiúsculas: placa ignora hífen e espaços; posto procura no nome, na cidade e no código
  const normT = (s) =>
    String(s == null ? '' : s)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase()
      .trim();
  const normP = (s) => normT(s).replace(/[^A-Z0-9]/g, '');
  const contem = (a, b) => normT(a).includes(normT(b));
  function filtrar(lista, f) {
    const x = f || {};
    return (lista || []).filter((a) => {
      if (x.placaTxt && !normP(a.placa).includes(normP(x.placaTxt))) return false;
      if (
        x.postoTxt &&
        !(contem(a.posto_nome, x.postoTxt) || contem(a.cidade, x.postoTxt) || String(a.cod_posto) === x.postoTxt.trim())
      )
        return false;
      const d = dia(a);
      if (x.de && d < x.de) return false;
      if (x.ate && d > x.ate) return false;
      if (x.placa && a.placa !== x.placa) return false;
      if (x.motorista && String(a.motorista || '').toUpperCase() !== String(x.motorista).toUpperCase()) return false;
      if (x.posto && a.cod_posto !== x.posto) return false;
      if (x.combustivel && a.combustivel !== x.combustivel) return false;
      return true;
    });
  }

  /* preços */
  // preço efetivamente pago = Σ valor ÷ Σ litros (médio ponderado); "último observado" é outro conceito.
  function estatPreco(lista) {
    const v = (lista || []).filter(valido).sort(porData);
    if (!v.length) return { n: 0, litros: 0, valor: 0, medio: null, min: null, max: null, ultimo: null };
    const litros = v.reduce((s, a) => s + n(a.litros), 0),
      valor = v.reduce((s, a) => s + n(a.valor_total), 0);
    const pr = v.map((a) => n(a.preco_unitario)),
      u = v[v.length - 1];
    return {
      n: v.length,
      litros: r2(litros),
      valor: r2(valor),
      medio: r4(valor / litros),
      min: Math.min(...pr),
      max: Math.max(...pr),
      ultimo: { preco: n(u.preco_unitario), data: dia(u), posto: u.posto_nome || u.cod_posto || null },
    };
  }
  // série só com períodos que tiveram abastecimento; cada ponto traz variação sobre o ponto observado anterior
  function serie(lista, grao) {
    const f = grao === 'dia' ? dia : grao === 'semana' ? semana : mes;
    const g = new Map();
    (lista || []).filter(valido).forEach((a) => {
      const k = f(a);
      (g.get(k) || g.set(k, []).get(k)).push(a);
    });
    let ant = null;
    return [...g.keys()].sort().map((k) => {
      const e = estatPreco(g.get(k)),
        p = {
          chave: k,
          n: e.n,
          litros: e.litros,
          valor: e.valor,
          preco: e.medio,
          min: e.min,
          max: e.max,
          var_abs: null,
          var_pct: null,
        };
      if (ant && ant.preco) {
        p.var_abs = r4(p.preco - ant.preco);
        p.var_pct = r2((p.preco / ant.preco - 1) * 100);
      }
      ant = p;
      return p;
    });
  }
  function variacaoPeriodo(s) {
    if (!s || s.length < 2) return null;
    const a = s[0],
      b = s[s.length - 1];
    return {
      de: a.chave,
      ate: b.chave,
      inicial: a.preco,
      final: b.preco,
      abs: r4(b.preco - a.preco),
      pct: r2((b.preco / a.preco - 1) * 100),
    };
  }
  function agrupar(lista, chaveFn) {
    const g = new Map();
    (lista || []).filter(valido).forEach((a) => {
      const k = chaveFn(a);
      if (k == null) return;
      (g.get(k) || g.set(k, []).get(k)).push(a);
    });
    return g;
  }
  // comparativo de postos para UM combustível (misturar combustíveis não compara nada)
  function compararPostos(lista, combustivel) {
    const base = (lista || []).filter((a) => a.combustivel === combustivel);
    const geral = estatPreco(base);
    const linhas = [...agrupar(base, (a) => a.cod_posto).entries()]
      .map(([cod, l]) => {
        const e = estatPreco(l);
        return {
          cod_posto: cod,
          posto: l[0].posto_nome || cod,
          cidade: l[0].cidade || '',
          n: e.n,
          litros: e.litros,
          valor: e.valor,
          medio: e.medio,
          min: e.min,
          max: e.max,
          ultimo: e.ultimo,
          dif_pct: geral.medio ? r2((e.medio / geral.medio - 1) * 100) : null,
        };
      })
      .sort((a, b) => a.medio - b.medio);
    return { geral, linhas };
  }

  /* consumo */
  function mediana(v) {
    const s = v.slice().sort((a, b) => a - b),
      m = s.length >> 1;
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  }
  // KM/L por trecho "tanque cheio a tanque cheio": km entre dois abastecimentos TOTAL ÷ litros abastecidos depois do
  // primeiro até o segundo (inclusive parciais). Hodômetro ausente/regressivo, trecho > 4.000 km e KM/L fora da faixa
  // plausível ficam sinalizados e fora dos totais. Um trecho só não basta: "confiável" exige ≥ 2 trechos válidos.
  function consumo(lista, cfg) {
    const c = { ...PADRAO, ...(cfg || {}) };
    const grupos = new Map();
    (lista || [])
      .filter((a) => valido(a) && !ehArla(a) && chaveVeiculo(a))
      .forEach((a) => {
        const k = chaveVeiculo(a);
        (grupos.get(k) || grupos.set(k, []).get(k)).push(a);
      });
    const veiculos = [];
    grupos.forEach((fills, chave) => {
      fills.sort(porData);
      const trechos = [],
        problemas = [];
      let ancora = null,
        acc = { litros: 0, valor: 0 },
        ultimo = null,
        duplicados = 0;
      fills.forEach((a) => {
        if (
          ultimo &&
          ultimo.data_evento === a.data_evento &&
          n(ultimo.litros) === n(a.litros) &&
          n(ultimo.hodometro) === n(a.hodometro)
        ) {
          duplicados++;
          problemas.push({
            data: dia(a),
            motivo: 'Abastecimento duplicado (mesmo horário, litros e hodômetro)',
            cd: a.cd_abastecimento,
          });
          return;
        }
        ultimo = a;
        const km = n(a.hodometro);
        if (!(km > 0)) {
          problemas.push({ data: dia(a), motivo: 'Hodômetro ausente ou zero', cd: a.cd_abastecimento });
          ancora = null;
          acc = { litros: 0, valor: 0 };
          return;
        }
        if (ancora && km < ancora.km) {
          problemas.push({ data: dia(a), motivo: `Hodômetro regrediu (${km} < ${ancora.km})`, cd: a.cd_abastecimento });
          ancora = null;
          acc = { litros: 0, valor: 0 };
        }
        acc.litros += n(a.litros);
        acc.valor += n(a.valor_total);
        if (String(a.status_codigo || '').toUpperCase() !== STATUS_TOTAL) return; // parcial/outro: só acumula
        if (ancora) {
          const dkm = km - ancora.km;
          if (dkm <= 0)
            problemas.push({
              data: dia(a),
              motivo: 'Sem avanço de quilometragem entre abastecimentos totais',
              cd: a.cd_abastecimento,
            });
          else if (dkm > MAX_TRECHO_KM)
            problemas.push({
              data: dia(a),
              motivo: `Trecho de ${dkm} km (> ${MAX_TRECHO_KM}) descartado`,
              cd: a.cd_abastecimento,
            });
          else {
            const kml = dkm / acc.litros;
            const t = {
              de: ancora.data,
              ate: dia(a),
              km: dkm,
              litros: r2(acc.litros),
              valor: r2(acc.valor),
              kml: r2(kml),
              situacao: 'ok',
            };
            if (kml < c.kml_min || kml > c.kml_max) {
              t.situacao = 'validar';
              t.motivo = `KM/L ${r2(kml)} fora da faixa plausível (${c.kml_min}–${c.kml_max})`;
            }
            trechos.push(t);
          }
        }
        ancora = { km, data: dia(a) };
        acc = { litros: 0, valor: 0 };
      });
      const ok = trechos.filter((t) => t.situacao === 'ok');
      if (ok.length >= 4) {
        const med = mediana(ok.map((t) => t.kml));
        ok.forEach((t) => {
          if (t.kml < med * (1 - c.consumo_desvio_pct / 100)) {
            t.situacao = 'anormal';
            t.motivo = `KM/L ${t.kml} está ${r2((1 - t.kml / med) * 100)}% abaixo da mediana do veículo (${r2(med)})`;
          }
        });
      }
      const usados = trechos.filter((t) => t.situacao === 'ok' || t.situacao === 'anormal');
      const km = usados.reduce((s, t) => s + t.km, 0),
        litros = usados.reduce((s, t) => s + t.litros, 0),
        valor = usados.reduce((s, t) => s + t.valor, 0);
      const f0 = fills[0];
      veiculos.push({
        chave,
        placa: f0.placa || null,
        veiculo_id: f0.veiculo_id == null ? null : f0.veiculo_id,
        abastecimentos: fills.length,
        litros_total: r2(fills.reduce((s, a) => s + n(a.litros), 0)),
        valor_total: r2(fills.reduce((s, a) => s + n(a.valor_total), 0)),
        trechos,
        trechos_validos: usados.length,
        km: r2(km),
        litros: r2(litros),
        kml: litros > 0 ? r2(km / litros) : null,
        custo_km: km > 0 ? r4(valor / km) : null,
        confiavel: usados.length >= 2,
        duplicados,
        problemas,
        aviso:
          usados.length >= 2
            ? ''
            : usados.length === 1
              ? 'Apenas 1 trecho válido: indicador ainda não confiável'
              : 'Sem trecho válido (precisa de 2 abastecimentos totais com hodômetro consistente)',
      });
    });
    const conf = veiculos.filter((v) => v.confiavel);
    const km = conf.reduce((s, v) => s + v.km, 0),
      litros = conf.reduce((s, v) => s + v.litros, 0),
      valor = conf.reduce((s, v) => s + (v.custo_km || 0) * v.km, 0);
    return {
      veiculos: veiculos.sort((a, b) => (b.kml || 0) - (a.kml || 0)),
      frota: {
        veiculos_confiaveis: conf.length,
        veiculos_total: veiculos.length,
        km: r2(km),
        litros: r2(litros),
        kml: litros > 0 ? r2(km / litros) : null,
        custo_km: km > 0 ? r4(valor / km) : null,
      },
    };
  }

  /* economia */
  // POTENCIAL (hipotético): diferença entre o pago e o menor preço médio por posto observado para o mesmo combustível,
  // na mesma cidade, noutro posto. escopo 'janela' = ± janela_dias; 'periodo' = todo o período filtrado.
  function economiaPotencial(lista, opc) {
    const o = { janelaDias: PADRAO.janela_comparacao_dias, escopo: 'janela', ...(opc || {}) };
    const grupos = agrupar(
      (lista || []).filter((a) => !ehArla(a) && a.cidade),
      (a) => `${a.combustivel}|${a.cidade}`,
    );
    let total = 0,
      comparaveis = 0,
      semComparativo = 0,
      litrosComp = 0;
    const itens = [],
      porPosto = new Map();
    const diaNum = (a) => Math.floor(ms(dia(a)) / 86400000);
    grupos.forEach((g) => {
      // agregados por dia e posto (valor, litros) e totais por posto: evita refazer médias a cada abastecimento
      const porDia = new Map(),
        tot = new Map();
      g.forEach((a) => {
        const d = diaNum(a),
          k = a.cod_posto,
          v = n(a.valor_total),
          l = n(a.litros);
        const m = porDia.get(d) || porDia.set(d, new Map()).get(d);
        const x = m.get(k) || m.set(k, { v: 0, l: 0, nome: a.posto_nome || k }).get(k);
        x.v += v;
        x.l += l;
        const t = tot.get(k) || tot.set(k, { v: 0, l: 0, nome: a.posto_nome || k }).get(k);
        t.v += v;
        t.l += l;
      });
      g.forEach((a) => {
        let melhor = null;
        const consid = (k, x) => {
          if (k === a.cod_posto || !(x.l > 0)) return;
          const pr = x.v / x.l;
          if (!melhor || pr < melhor.preco) melhor = { preco: pr, posto: x.nome };
        };
        if (o.escopo === 'periodo') tot.forEach((x, k) => consid(k, x));
        else {
          const d0 = diaNum(a),
            acc = new Map();
          for (let d = d0 - o.janelaDias; d <= d0 + o.janelaDias; d++) {
            const m = porDia.get(d);
            if (!m) continue;
            m.forEach((x, k) => {
              if (k === a.cod_posto) return;
              const y = acc.get(k) || acc.set(k, { v: 0, l: 0, nome: x.nome }).get(k);
              y.v += x.v;
              y.l += x.l;
            });
          }
          acc.forEach((x, k) => consid(k, x));
        }
        if (!melhor) {
          semComparativo++;
          return;
        }
        comparaveis++;
        litrosComp += n(a.litros);
        const dif = n(a.preco_unitario) - melhor.preco;
        if (dif > 0) {
          const v = dif * n(a.litros);
          total += v;
          itens.push({
            cd: a.cd_abastecimento,
            data: dia(a),
            placa: a.placa,
            posto: a.posto_nome || a.cod_posto,
            pago: n(a.preco_unitario),
            melhor: r4(melhor.preco),
            melhor_posto: melhor.posto,
            litros: n(a.litros),
            economia: r2(v),
          });
          const p = porPosto.get(a.cod_posto) || {
            cod_posto: a.cod_posto,
            posto: a.posto_nome || a.cod_posto,
            economia: 0,
            n: 0,
          };
          p.economia += v;
          p.n++;
          porPosto.set(a.cod_posto, p);
        }
      });
    });
    return {
      tipo: 'potencial',
      total: r2(total),
      comparaveis,
      sem_comparativo: semComparativo,
      litros_comparaveis: r2(litrosComp),
      itens: itens.sort((a, b) => b.economia - a.economia).slice(0, 50),
      por_posto: [...porPosto.values()]
        .map((p) => ({ ...p, economia: r2(p.economia) }))
        .sort((a, b) => b.economia - a.economia),
    };
  }
  // REALIZADA: quanto se pagou ABAIXO do preço médio ponderado da própria frota (mesmo combustível, cidade e mês).
  // Só vale em grupos com ≥ 3 abastecimentos e ≥ 2 postos; não é economia hipotética.
  function economiaRealizada(lista) {
    let total = 0,
      abastecimentos = 0,
      gruposUsados = 0,
      gruposIgnorados = 0;
    agrupar(
      (lista || []).filter((a) => !ehArla(a) && a.cidade),
      (a) => `${a.combustivel}|${a.cidade}|${mes(a)}`,
    ).forEach((g) => {
      if (g.length < 3 || new Set(g.map((a) => a.cod_posto)).size < 2) {
        gruposIgnorados++;
        return;
      }
      gruposUsados++;
      const ref = estatPreco(g).medio;
      g.forEach((a) => {
        const d = ref - n(a.preco_unitario);
        if (d > 0) {
          total += d * n(a.litros);
          abastecimentos++;
        }
      });
    });
    return {
      tipo: 'realizada',
      base: 'preço médio ponderado da frota (mesmo combustível, cidade e mês)',
      total: r2(total),
      abastecimentos,
      grupos_usados: gruposUsados,
      grupos_ignorados: gruposIgnorados,
    };
  }
  function simularAumento(lista, combustivel, pct) {
    const v = (lista || []).filter((a) => valido(a) && (!combustivel || a.combustivel === combustivel));
    const gasto = v.reduce((s, a) => s + n(a.valor_total), 0),
      meses = new Set(v.map(mes)).size;
    const imp = (gasto * (Number(pct) || 0)) / 100;
    return {
      combustivel: combustivel || 'todos',
      pct: Number(pct) || 0,
      gasto_periodo: r2(gasto),
      impacto_periodo: r2(imp),
      meses,
      impacto_mensal_medio: meses ? r2(imp / meses) : null,
    };
  }
  // quanto a mais foi gasto no período B por o preço médio ter mudado em relação ao período A (litros de B × diferença)
  function gastoAMais(lista, combustivel, A, B) {
    const sel = (p) =>
      estatPreco(
        filtrar(
          (lista || []).filter((a) => a.combustivel === combustivel),
          p,
        ),
      );
    const a = sel(A),
      b = sel(B);
    if (!a.n || !b.n)
      return { combustivel, a, b, extra: null, motivo: 'Faltam abastecimentos válidos em um dos períodos' };
    return { combustivel, a, b, diferenca_preco: r4(b.medio - a.medio), extra: r2((b.medio - a.medio) * b.litros) };
  }

  /* alertas */
  function alertas(lista, cfg) {
    const c = { ...PADRAO, ...(cfg || {}) },
      out = [];
    const v = (lista || []).filter(valido);
    // 1) variação de preço por posto/combustível: última semana observada x anterior
    agrupar(v, (a) => `${a.cod_posto}|${a.combustivel}`).forEach((g) => {
      const s = serie(g, 'semana');
      if (s.length < 2) return;
      const u = s[s.length - 1];
      if (u.var_pct >= c.alerta_aumento_pct)
        out.push({
          tipo: 'aumento',
          severidade: u.var_pct >= c.alerta_aumento_pct * 2 ? 'alta' : 'media',
          data: u.chave,
          posto: g[0].posto_nome || g[0].cod_posto,
          combustivel: g[0].combustivel,
          valor: u.var_pct,
          titulo: `Aumento de ${u.var_pct}% — ${g[0].posto_nome || g[0].cod_posto} (${g[0].combustivel})`,
          detalhe: `Semana de ${u.chave}: R$ ${u.preco.toFixed(3)} (antes R$ ${(u.preco - u.var_abs).toFixed(3)}); limite ${c.alerta_aumento_pct}%.`,
        });
      else if (u.var_pct <= -c.alerta_reducao_pct)
        out.push({
          tipo: 'reducao',
          severidade: 'baixa',
          data: u.chave,
          posto: g[0].posto_nome || g[0].cod_posto,
          combustivel: g[0].combustivel,
          valor: u.var_pct,
          titulo: `Redução de ${Math.abs(u.var_pct)}% — ${g[0].posto_nome || g[0].cod_posto} (${g[0].combustivel})`,
          detalhe: `Semana de ${u.chave}: R$ ${u.preco.toFixed(3)} (antes R$ ${(u.preco - u.var_abs).toFixed(3)}); limite ${c.alerta_reducao_pct}%.`,
        });
    });
    // 2) abastecimento acima do preço médio do mês (mesmo combustível), grupos com ≥ 5 abastecimentos
    agrupar(v, (a) => `${a.combustivel}|${mes(a)}`).forEach((g) => {
      if (g.length < 5) return;
      const ref = estatPreco(g).medio;
      g.forEach((a) => {
        const d = (n(a.preco_unitario) / ref - 1) * 100;
        if (d >= c.alerta_acima_media_pct)
          out.push({
            tipo: 'acima_media',
            severidade: d >= c.alerta_acima_media_pct * 2 ? 'alta' : 'media',
            data: dia(a),
            placa: a.placa,
            posto: a.posto_nome || a.cod_posto,
            combustivel: a.combustivel,
            valor: r2(d),
            titulo: `Preço ${r2(d)}% acima da média do mês — ${a.placa || ''} em ${a.posto_nome || a.cod_posto}`,
            detalhe: `Pago R$ ${n(a.preco_unitario).toFixed(3)} contra média de R$ ${ref.toFixed(3)} (${a.combustivel}, ${mes(a)}); limite ${c.alerta_acima_media_pct}%.`,
          });
      });
    });
    // 3) posto fora do padrão da frota, por combustível (≥ 5 abastecimentos no posto)
    agrupar(v, (a) => a.combustivel).forEach((g, comb) => {
      const ref = estatPreco(g).medio;
      agrupar(g, (a) => a.cod_posto).forEach((l) => {
        if (l.length < 5) return;
        const d = (estatPreco(l).medio / ref - 1) * 100;
        if (Math.abs(d) >= c.alerta_posto_dif_pct)
          out.push({
            tipo: 'posto_fora',
            severidade: d > 0 ? 'media' : 'baixa',
            data: dia(l.slice().sort(porData).pop()),
            posto: l[0].posto_nome || l[0].cod_posto,
            combustivel: comb,
            valor: r2(d),
            titulo: `${l[0].posto_nome || l[0].cod_posto}: preço médio ${d > 0 ? '+' : ''}${r2(d)}% vs. frota (${comb})`,
            detalhe: `${l.length} abastecimentos; limite ±${c.alerta_posto_dif_pct}%.`,
          });
      });
    });
    // 4) consumo anormal
    consumo(lista, c).veiculos.forEach((vc) =>
      vc.trechos
        .filter((t) => t.situacao === 'anormal')
        .forEach((t) =>
          out.push({
            tipo: 'consumo',
            severidade: 'media',
            data: t.ate,
            placa: vc.placa,
            valor: t.kml,
            titulo: `Consumo anormal — ${vc.placa || vc.chave}`,
            detalhe: `${t.motivo} (trecho ${t.de} → ${t.ate}, ${t.km} km, ${t.litros} L).`,
          }),
        ),
    );
    const peso = { alta: 0, media: 1, baixa: 2 };
    return out.sort((a, b) => peso[a.severidade] - peso[b.severidade] || String(b.data).localeCompare(String(a.data)));
  }

  return {
    normT,
    normP,
    contem,
    definirNomes,
    PADRAO,
    STATUS_DESCARTADOS,
    valido,
    motivoExclusao,
    ehArla,
    filtrar,
    estatPreco,
    serie,
    variacaoPeriodo,
    compararPostos,
    consumo,
    economiaPotencial,
    economiaRealizada,
    simularAumento,
    gastoAMais,
    alertas,
    semana,
  };
});
