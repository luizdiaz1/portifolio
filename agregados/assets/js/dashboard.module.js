import { supabase } from './supabase.js';
import { formatarMoeda } from './calculadora.module.js';

const esc = (v) =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
const dataSomente = (v) => {
  const t = String(v || '').slice(0, 10);
  const [a, m, d] = t.split('-');
  return a && m && d ? `${d}/${m}/${a}` : t || '-';
};

export async function renderizarDashboard(containerId) {
  const container = document.getElementById(containerId);
  container.innerHTML = `<div class="modulo-header"><div><h2>Acerto do mês</h2></div></div><p>Carregando dados…</p>`;

  const [{ data: srvs, error: errSrv }, { data: agregados }] = await Promise.all([
    supabase
      .from('servicos')
      .select('*, agregados(nome)')
      .neq('status', 'Cancelado')
      .order('data_servico', { ascending: false }),
    supabase.from('agregados').select('id,nome,status,telefone,observacoes').order('nome'),
  ]);
  if (errSrv) {
    container.innerHTML = `<div class="content-panel text-danger">Erro ao carregar dashboard: ${esc(errSrv.message)}</div>`;
    return;
  }

  const servicos = srvs || [];
  const meses = [...new Set(servicos.map((s) => String(s.data_servico).slice(0, 7)))].sort();
  const nomeMes = (mes) =>
    new Date(`${mes}-15T12:00:00`).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });

  const somar = (lista, campo) => lista.reduce((n, s) => n + Number(s[campo] || 0), 0);
  const semCifra = (v) => formatarMoeda(v).replace(/^R\$\s*/, '');
  const diaMes = (v) => dataSomente(v).slice(0, 5);
  const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

  // A comissão entra no acerto mesmo com o serviço em andamento; o bônus, só depois de finalizado.
  const comissaoDe = (s) => Number(s.valor_comissao ?? Number(s.valor_base || 0) * 0.025);

  let mesAberto = meses[meses.length - 1];
  let motoristaAberto = null;
  let extratoInteiro = false;
  const LINHAS_DO_EXTRATO = 6;

  function resumoDoMes(mes) {
    const doMes = servicos.filter((s) => String(s.data_servico).startsWith(mes) && s.status !== 'Cancelado');
    return (agregados || [])
      .map((motorista) => {
        const itens = doMes.filter((s) => s.agregado_id === motorista.id);
        const fechados = itens.filter((s) => s.status === 'Finalizado');
        const comissao = itens.reduce((n, s) => n + comissaoDe(s), 0);
        const bonus = somar(fechados, 'valor_bonus');
        return {
          motorista,
          itens,
          abertos: itens.length - fechados.length,
          base: somar(itens, 'valor_base'),
          comissao,
          bonus,
          total: comissao + bonus,
        };
      })
      .filter((r) => r.itens.length)
      .sort((a, b) => b.total - a.total);
  }

  function conferenciaDoMes() {
    const doMes = servicos.filter((s) => String(s.data_servico).startsWith(mesAberto));
    const finalizados = doMes.filter((s) => s.status === 'Finalizado');
    return {
      andamento: doMes.filter((s) => s.status === 'Em andamento'),
      pendentes: finalizados.filter((s) => s.entregas_realizadas !== true),
      reclamacoes: finalizados.filter((s) => s.houve_reclamacao === true),
      concluidas: finalizados.filter((s) => s.entregas_realizadas === true),
    };
  }

  const valorDe = (s) => Number(s.status === 'Finalizado' ? s.valor_final : comissaoDe(s));

  // Semanas de domingo a sábado, dentro do mês
  function semanaDe(dia) {
    const [ano, numero] = mesAberto.split('-').map(Number);
    return Math.floor((dia - 1 + new Date(ano, numero - 1, 1).getDay()) / 7);
  }
  const diaDe = (s) => Number(String(s.data_servico).slice(8, 10));

  function semanasHtml(itens) {
    const [ano, numero] = mesAberto.split('-').map(Number);
    const total = new Date(ano, numero, 0).getDate();
    const semanas = [];
    for (let dia = 1; dia <= total; dia += 1) {
      const n = semanaDe(dia);
      semanas[n] = semanas[n] || { de: dia, itens: [] };
      semanas[n].ate = dia;
    }
    itens.forEach((s) => semanas[semanaDe(diaDe(s))].itens.push(s));
    const somaDe = (lista) => lista.reduce((n, s) => n + valorDe(s), 0);
    const maior = Math.max(...semanas.map((s) => somaDe(s.itens)), 1);
    return semanas
      .map((semana, i) => {
        const partes = [
          ['aberto', semana.itens.filter((s) => s.status === 'Em andamento')],
          ['pendente', semana.itens.filter((s) => s.status === 'Finalizado' && s.entregas_realizadas !== true)],
          ['feito', semana.itens.filter((s) => s.status === 'Finalizado' && s.entregas_realizadas === true)],
        ].filter(([, lista]) => lista.length);
        const valor = somaDe(semana.itens);
        const periodo = semana.de === semana.ate ? `${semana.de}` : `${semana.de} a ${semana.ate}`;
        return `<li><button type="button" data-semana="${i}" aria-pressed="false" aria-label="Dias ${periodo}: ${formatarMoeda(valor)}, ${plural(semana.itens.length, 'serviço', 'serviços')}"${semana.itens.length ? '' : ' disabled'}>
          <strong>${Math.round(valor).toLocaleString('pt-BR')}</strong>
          ${partes.map(([tipo, lista]) => `<i class="${tipo}" style="height:${Math.max(4, Math.round((somaDe(lista) / maior) * 150))}px"></i>`).join('')}
          <span>${periodo}</span>
        </button></li>`;
      })
      .join('');
  }

  function linhaServico(s, i) {
    const fechado = s.status === 'Finalizado';
    const nota = !fechado
      ? 'Em andamento, bônus a apurar'
      : s.entregas_realizadas !== true
        ? 'Entrega pendente'
        : s.houve_reclamacao
          ? 'Com reclamação'
          : '';
    return `<tr data-semana="${semanaDe(diaDe(s))}"${!extratoInteiro && i >= LINHAS_DO_EXTRATO ? ' hidden' : ''}>
      <td>${diaMes(s.data_servico)}</td>
      <td><button type="button" class="ac-texto" onclick="window.navegarPara('detalhe_servico','${s.id}')">${esc(s.descricao || s.codigo_servico || 'Serviço')}</button>${nota ? `<small>${nota}</small>` : ''}</td>
      <td>${semCifra(s.valor_base)}</td>
      <td>${semCifra(comissaoDe(s))}</td>
      <td>${fechado ? `${semCifra(s.valor_bonus)}<small>${String(s.bonus_percentual ?? 0).replace('.', ',')}%</small>` : ''}</td>
      <td>${semCifra(fechado ? s.valor_final : comissaoDe(s))}</td>
    </tr>`;
  }

  function extratoHtml(r) {
    const cadastro = String(r.motorista.observacoes || '');
    const placa = cadastro.match(/Placa:\s*([^|\n]+)/)?.[1]?.trim();
    const modelo = cadastro.match(/Modelo:\s*([^|\n]+)/)?.[1]?.trim();
    const itens = [...r.itens].sort((a, b) => String(a.data_servico).localeCompare(String(b.data_servico)));
    return `
      <div class="ac-resumo">
        <div class="ac-valores">
          <h3>${esc(r.motorista.nome)}</h3>
          <p>${[modelo, placa && `placa ${placa}`, r.motorista.telefone].filter(Boolean).map(esc).join(', ')}</p>
          <strong class="ac-total">${formatarMoeda(r.total)}</strong>
          <dl>
            <div><dt>Comissão</dt><dd>${formatarMoeda(r.comissao)}</dd></div>
            <div><dt>Bônus</dt><dd>${formatarMoeda(r.bonus)}</dd></div>
          </dl>
          <div class="ac-acoes">
            <button type="button" class="btn-primary" onclick="window.navegarPara('calculadora_salario')">Separar por quinzena</button>
            <button type="button" class="btn-outline" onclick="window.navegarPara('perfil_agregado','${r.motorista.id}')">Abrir ficha</button>
          </div>
        </div>
        <div>
          <h4>Por semana, em reais</h4>
          <ol class="ac-semanas">${semanasHtml(r.itens)}</ol>
          <p class="ac-legenda"><span><i class="feito"></i>Feito</span><span><i class="pendente"></i>Entrega pendente</span><span><i class="aberto"></i>Em andamento</span></p>
        </div>
      </div>
      <div class="ac-rolagem"><table class="ac-extrato">
        <thead><tr><th>Dia</th><th>Serviço</th><th>Valor base</th><th>Comissão 2,5%</th><th>Bônus</th><th>A receber</th></tr></thead>
        <tbody>${itens.map(linhaServico).join('')}</tbody>
        <tfoot><tr><th scope="row" colspan="2">${plural(r.itens.length, 'serviço no mês', 'serviços no mês')}</th><td>${semCifra(r.base)}</td><td>${semCifra(r.comissao)}</td><td>${semCifra(r.bonus)}</td><td>${semCifra(r.total)}</td></tr></tfoot>
      </table></div>
      ${itens.length > LINHAS_DO_EXTRATO && !extratoInteiro ? `<button type="button" class="ac-texto" data-extrato-inteiro>Mostrar os ${itens.length} serviços</button>` : ''}
`;
  }

  function desenharAcerto() {
    const resumo = resumoDoMes(mesAberto);
    if (!resumo.some((r) => r.motorista.id === motoristaAberto)) motoristaAberto = resumo[0]?.motorista.id;
    const conferir = conferenciaDoMes();
    const conferencias = [
      ['andamento', 'Em andamento', 'sem bônus apurado'],
      ['pendentes', 'Entregas pendentes', 'conferir antes de pagar'],
      ['reclamacoes', 'Reclamações', 'reduzem o bônus'],
    ];
    document.getElementById('acerto').innerHTML = `
      <div class="ac-numeros">
        <div><span>Total a pagar</span><strong>${formatarMoeda(resumo.reduce((n, r) => n + r.total, 0))}</strong><small>${plural(resumo.length, 'motorista', 'motoristas')}</small></div>
        ${conferencias
          .map(
            ([tipo, nome, nota]) =>
              `<button type="button" onclick="window.abrirTimelineDashboard('${tipo}')"><span>${nome}</span><strong>${conferir[tipo].length}</strong><small>${nota}</small></button>`,
          )
          .join('')}
      </div>
      <div class="ac">
        <nav class="ac-lista" aria-label="Motoristas do mês">
          <h3>A pagar</h3>
          ${resumo
            .map(
              (r) => `<button type="button" data-motorista="${r.motorista.id}" aria-current="${r.motorista.id === motoristaAberto}">
              <b>${esc(r.motorista.nome)}</b><strong>${semCifra(r.total)}</strong>
              <span>${plural(r.itens.length, 'serviço', 'serviços')}${r.abertos ? `, ${r.abertos} em andamento` : ''}</span>
            </button>`,
            )
            .join('')}
        </nav>
        <article class="ac-folha">${extratoHtml(resumo.find((r) => r.motorista.id === motoristaAberto))}</article>
      </div>`;
  }

  window.trocarMesDaFolha = function (mes) {
    mesAberto = mes;
    desenharAcerto();
  };

  window.abrirTimelineDashboard = function (tipo) {
    const { andamento, pendentes, reclamacoes, concluidas } = conferenciaDoMes();
    const mapas = {
      concluidas: {
        titulo: 'Entregas concluídas',
        subtitulo: 'Serviços finalizados com todas as entregas concluídas.',
        itens: concluidas,
        classe: 'is-success',
      },
      pendentes: {
        titulo: 'Entregas pendentes',
        subtitulo: 'Serviços finalizados que possuem entrega pendente ou falha.',
        itens: pendentes,
        classe: 'is-warning',
      },
      andamento: {
        titulo: 'Serviços em andamento',
        subtitulo: 'Serviços ainda abertos para finalização.',
        itens: andamento,
        classe: 'is-info',
      },
      reclamacoes: {
        titulo: 'Reclamações',
        subtitulo: 'Serviços finalizados com reclamação registrada.',
        itens: reclamacoes,
        classe: 'is-danger',
      },
    };
    const cfg = mapas[tipo];
    if (!cfg) return;
    const modal = document.createElement('div');
    modal.className = 'modal-overlay';
    modal.innerHTML = `<div class="modal-card dashboard-timeline-modal">
            <div class="modal-header"><div><h3>${cfg.titulo}</h3><p class="header-description">${cfg.subtitulo}</p></div><button class="modal-close" aria-label="Fechar">${window.icone('x')}</button></div>
            <div class="dashboard-timeline">${
              cfg.itens.length
                ? cfg.itens
                    .map(
                      (s) => `
                <button class="timeline-item ${cfg.classe}" onclick="window.navegarPara('detalhe_servico','${s.id}'); this.closest('.modal-overlay').remove()">
                    <span class="timeline-dot"></span><span class="timeline-content"><strong>${esc(s.codigo_servico || 'Serviço')}</strong><small>${dataSomente(s.data_servico)} · ${esc(s.agregados?.nome || 'Motorista não identificado')}</small><em>${esc(s.descricao || 'Sem descrição')}</em></span><span class="timeline-value">${s.status === 'Finalizado' ? formatarMoeda(s.valor_final) : 'Em andamento'} ›</span>
                </button>`,
                    )
                    .join('')
                : `<div class="report-empty-state"><strong>Nenhum registro.</strong><span>Não há serviços para este indicador.</span></div>`
            }</div>
        </div>`;
    document.body.appendChild(modal);
    const origem = document.activeElement;
    const fechar = () => {
      modal.remove();
      origem?.focus();
    };
    modal.querySelector('.modal-close').onclick = fechar;
    modal.querySelector('.modal-close').focus();
    modal.onkeydown = (e) => {
      if (e.key === 'Escape') fechar();
    };
    modal.onclick = (e) => {
      if (e.target === modal) fechar();
    };
  };

  container.innerHTML = `
    <div class="modulo-header ac-topo">
      <h2>Acerto do mês</h2>
      ${
        meses.length
          ? `<label>Mês <select onchange="window.trocarMesDaFolha(this.value)">${[...meses]
              .reverse()
              .map((m) => `<option value="${m}">${nomeMes(m)}</option>`)
              .join('')}</select></label>`
          : ''
      }
    </div>
    <div id="acerto">${meses.length ? '' : '<p>O acerto aparece depois do primeiro serviço cadastrado.</p>'}</div>`;
  if (!meses.length) return;

  desenharAcerto();
  document.getElementById('acerto').addEventListener('click', (e) => {
    if (e.target.closest('[data-extrato-inteiro]')) {
      extratoInteiro = true;
      desenharAcerto();
      return;
    }
    const semana = e.target.closest('button[data-semana]');
    if (semana) {
      const marcar = semana.getAttribute('aria-pressed') !== 'true';
      document.querySelectorAll('.ac-semanas button').forEach((b) => b.setAttribute('aria-pressed', String(marcar && b === semana)));
      document.querySelectorAll('.ac-extrato tr[data-semana]').forEach((linha, i) => {
        linha.hidden = marcar ? linha.dataset.semana !== semana.dataset.semana : !extratoInteiro && i >= LINHAS_DO_EXTRATO;
      });
      return;
    }
    const botao = e.target.closest('[data-motorista]');
    if (!botao) return;
    motoristaAberto = botao.dataset.motorista;
    extratoInteiro = false;
    desenharAcerto();
    if (window.innerWidth < 900) document.querySelector('.ac-folha').scrollIntoView({ block: 'start' });
  });
}
