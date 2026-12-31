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

  // Semanas de domingo a sábado, dentro do mês
  function semanaDe(dia) {
    const [ano, numero] = mesAberto.split('-').map(Number);
    return Math.floor((dia - 1 + new Date(ano, numero - 1, 1).getDay()) / 7);
  }
  const diaDe = (s) => Number(String(s.data_servico).slice(8, 10));

  function lancamento(s, saldo) {
    const fechado = s.status === 'Finalizado';
    const nota = !fechado
      ? 'Em andamento, bônus a apurar'
      : s.entregas_realizadas !== true
        ? 'Entrega pendente'
        : s.houve_reclamacao
          ? 'Com reclamação'
          : '';
    return `<tr>
      <td>${diaMes(s.data_servico)}</td>
      <td><button type="button" class="ex-servico" onclick="window.navegarPara('detalhe_servico','${s.id}')">${esc(s.descricao || s.codigo_servico || 'Serviço')}</button>${nota ? `<small>${nota}</small>` : ''}</td>
      <td>${semCifra(s.valor_base)}</td>
      <td>${semCifra(comissaoDe(s))}</td>
      <td>${fechado ? semCifra(s.valor_bonus) : ''}</td>
      <td>${semCifra(saldo)}</td>
    </tr>`;
  }

  // Lançamentos em ordem de data, separados por semana, com o saldo somado linha a linha
  function lancamentosHtml(itens) {
    const emOrdem = [...itens].sort((a, b) => String(a.data_servico).localeCompare(String(b.data_servico)));
    const [ano, numero] = mesAberto.split('-').map(Number);
    const ultimoDia = new Date(ano, numero, 0).getDate();
    const inicio = new Date(ano, numero - 1, 1).getDay();
    let saldo = 0;
    let semanaAtual = -1;
    return emOrdem
      .map((s) => {
        const semana = semanaDe(diaDe(s));
        saldo += comissaoDe(s) + (s.status === 'Finalizado' ? Number(s.valor_bonus || 0) : 0);
        let titulo = '';
        if (semana !== semanaAtual) {
          semanaAtual = semana;
          const de = Math.max(1, semana * 7 - inicio + 1);
          const ate = Math.min(ultimoDia, semana * 7 - inicio + 7);
          titulo = `<tr class="ex-semana"><th colspan="6" scope="rowgroup">${de === ate ? `Dia ${de}` : `De ${de} a ${ate}`}</th></tr>`;
        }
        return titulo + lancamento(s, saldo);
      })
      .join('');
  }

  function extratoHtml(r) {
    const cadastro = String(r.motorista.observacoes || '');
    const placa = cadastro.match(/Placa:\s*([^|\n]+)/)?.[1]?.trim();
    const modelo = cadastro.match(/Modelo:\s*([^|\n]+)/)?.[1]?.trim();
    return `
      <header class="ex-topo">
        <div>
          <h2>${esc(r.motorista.nome)}</h2>
          <p>${[modelo, placa && `placa ${placa}`, r.motorista.telefone].filter(Boolean).map(esc).join(', ')}</p>
        </div>
        <div class="ex-acoes">
          <button type="button" class="btn-outline" onclick="window.navegarPara('perfil_agregado','${r.motorista.id}')">Abrir ficha</button>
          <button type="button" class="btn-primary" onclick="window.navegarPara('calculadora_salario')">Separar por quinzena</button>
        </div>
      </header>
      <dl class="ex-conta">
        <div><dt>Comissão</dt><dd>${formatarMoeda(r.comissao)}</dd></div>
        <div><dt>Bônus</dt><dd>${formatarMoeda(r.bonus)}</dd></div>
        <div class="ex-total"><dt>Total a pagar</dt><dd>${formatarMoeda(r.total)}</dd></div>
      </dl>
      <table class="extrato">
        <thead><tr><th>Dia</th><th>Serviço</th><th>Valor base</th><th>Comissão 2,5%</th><th>Bônus</th><th>Saldo</th></tr></thead>
        <tbody>${lancamentosHtml(r.itens)}</tbody>
        <tfoot><tr><th scope="row" colspan="2">${plural(r.itens.length, 'serviço no mês', 'serviços no mês')}</th><td>${semCifra(r.base)}</td><td>${semCifra(r.comissao)}</td><td>${semCifra(r.bonus)}</td><td>${semCifra(r.total)}</td></tr></tfoot>
      </table>`;
  }

  function desenharAcerto() {
    const resumo = resumoDoMes(mesAberto);
    if (!resumo.some((r) => r.motorista.id === motoristaAberto)) motoristaAberto = resumo[0]?.motorista.id;
    const conferir = conferenciaDoMes();
    const conferencias = [
      ['pendentes', 'Entregas pendentes'],
      ['andamento', 'Serviços em andamento'],
      ['reclamacoes', 'Reclamações'],
    ];
    document.getElementById('acerto').innerHTML = `
      <aside class="ex-lado">
        <label class="ex-mes"><span>Mês do acerto</span>
          <select onchange="window.trocarMesDaFolha(this.value)">${[...meses]
            .reverse()
            .map((m) => `<option value="${m}"${m === mesAberto ? ' selected' : ''}>${nomeMes(m)}</option>`)
            .join('')}</select>
        </label>
        <nav class="ex-motoristas" aria-label="Motoristas do mês">
          ${resumo
            .map(
              (r) => `<button type="button" data-motorista="${r.motorista.id}" aria-current="${r.motorista.id === motoristaAberto}">
              <span>${esc(r.motorista.nome)}</span><b>${semCifra(r.total)}</b>
            </button>`,
            )
            .join('')}
          <p><span>Total do mês</span><b>${semCifra(resumo.reduce((n, r) => n + r.total, 0))}</b></p>
        </nav>
        <div class="ex-conferir">
          <h3>Conferir antes de pagar</h3>
          ${conferencias
            .map(
              ([tipo, nome]) =>
                `<button type="button" onclick="window.abrirTimelineDashboard('${tipo}')"><span>${nome}</span><b>${conferir[tipo].length}</b></button>`,
            )
            .join('')}
        </div>
      </aside>
      <article class="ex-folha">${extratoHtml(resumo.find((r) => r.motorista.id === motoristaAberto))}</article>`;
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

  container.innerHTML = `<div id="acerto">${meses.length ? '' : '<p>O acerto aparece depois do primeiro serviço cadastrado.</p>'}</div>`;
  if (!meses.length) return;

  desenharAcerto();
  document.getElementById('acerto').addEventListener('click', (e) => {
    const botao = e.target.closest('[data-motorista]');
    if (!botao) return;
    motoristaAberto = botao.dataset.motorista;
    desenharAcerto();
    if (window.innerWidth < 900) document.querySelector('.ex-folha').scrollIntoView({ block: 'start' });
    else document.querySelector(`[data-motorista="${motoristaAberto}"]`).focus();
  });
}
