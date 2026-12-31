const DashboardModule = {
  render(container) {
    const vistorias = VistoriasQuery.listar();
    const ncs = NCQuery.listarTodas();
    const dias = (nc) => Utils.diasAte(nc.prazo) ?? 9999;
    const abertas = ncs.filter((n) => n.status !== 'Concluída').sort((a, b) => dias(a) - dias(b));
    const vencidas = abertas.filter((n) => dias(n) < 0).length;
    const criticas = abertas.filter((n) => n.criticidade === 'Crítica').length;
    const numero = (rota, nome, valor, nota) =>
      `<button type="button" class="kpi-card" data-ir="${rota}"><span class="kpi-label">${nome}</span><strong class="kpi-value">${valor}</strong><small>${nota}</small></button>`;

    container.innerHTML = `<div class="pq">
      <div class="kpi-grid">
        ${numero('nao-conformidades', 'Em aberto', abertas.length, `de ${ncs.length} não conformidades`)}
        ${numero('acompanhamento', 'Fora do prazo', vencidas, vencidas ? 'precisam de correção' : 'tudo em dia')}
        ${numero('alertas', 'Críticas', criticas, 'ainda sem correção')}
        ${numero('vistorias', 'Vistorias', vistorias.length, 'realizadas')}
      </div>

      <section class="card">
        <div class="pq-topo"><h2>Para corrigir primeiro</h2><a href="#/nao-conformidades">Ver todas</a></div>
        <ul class="pq-fila">${this._fila(abertas)}</ul>
      </section>

      <div class="pq-dupla">
        <section class="card">
          <div class="pq-topo">
            <h2>Onde se repete</h2>
            <div class="pq-modo" role="group" aria-label="Agrupar por">
              <button type="button" data-modo="setor" aria-pressed="true">Setor</button>
              <button type="button" data-modo="senso" aria-pressed="false">Senso</button>
            </div>
          </div>
          <ul class="pq-barras" id="pqBarras">${this._barras(ncs, 'setor')}</ul>
          <p class="pq-legenda"><i class="aberta"></i>Em aberto <i class="resolvida"></i>Resolvidas</p>
        </section>
        <section class="card">
          <div class="pq-topo"><h2>Últimas vistorias</h2><a href="#/vistorias">Ver todas</a></div>
          <ul class="pq-vistorias">${vistorias.slice(0, 5).map((v) => this._linhaVistoria(v)).join('')}</ul>
        </section>
      </div>
      <p class="pq-creditos">Fotos públicas, sem relação com a empresa fictícia: ${Object.values(window.DEMO_FOTOS || {}).map((f) => `<a href="${Utils.escapeHtml(f.pagina)}" target="_blank" rel="noopener">${Utils.escapeHtml(f.autor)}, ${f.licenca}</a>`).join('; ')}.</p>
    </div>`;

    const barras = container.querySelector('#pqBarras');
    container.querySelector('.pq').addEventListener('click', (e) => {
      const alvo = e.target.closest('[data-ir], [data-goto-vistoria]');
      if (alvo) Router.navigate(alvo.dataset.ir || 'vistorias/' + alvo.dataset.gotoVistoria);
    });
    container.querySelectorAll('[data-modo]').forEach((botao) => {
      botao.addEventListener('click', () => {
        container.querySelectorAll('[data-modo]').forEach((b) => b.setAttribute('aria-pressed', String(b === botao)));
        barras.innerHTML = this._barras(ncs, botao.dataset.modo);
      });
    });
  },

  renderAlertasFull(container) {
    const alertas = AlertsEngine.gerar();
    container.innerHTML = `
      <div class="card">
        ${this._listaAlertas(alertas)}
      </div>
    `;
    container.querySelectorAll('[data-goto-alerta]').forEach((el) => {
      el.addEventListener('click', () => Router.navigate('vistorias/' + el.dataset.gotoAlerta));
    });
  },

  _area(nc) {
    return Store.getById('vistorias', nc.vistoria_id)?.area_local || nc.area_local || 'Sem setor';
  },

  _kpi(value, label) {
    return `<div class="kpi-card"><strong class="kpi-value">${value}</strong><span class="kpi-label">${label}</span></div>`;
  },

  // Uma não conformidade pode citar mais de um senso e entra em cada um deles
  _agrupar(ncs, modo) {
    const grupos = new Map();
    const somar = (nome, nc) => grupos.set(nome, [...(grupos.get(nome) || []), nc]);
    ncs.forEach((nc) => {
      if (modo === 'setor') somar(this._area(nc), nc);
      else Store.select('nc_sensos', (s) => s.nc_id === nc.id).forEach((s) => somar(s.senso, nc));
    });
    return [...grupos]
      .map(([nome, casos]) => ({ nome, casos, abertas: casos.filter((n) => n.status !== 'Concluída').length }))
      .sort((a, b) => b.abertas - a.abertas || b.casos.length - a.casos.length || a.nome.localeCompare(b.nome, 'pt-BR'));
  },

  _barras(ncs, modo) {
    const grupos = this._agrupar(ncs, modo);
    if (!grupos.length) return '<li class="pq-vazio">Aparece depois da primeira vistoria.</li>';
    const maior = Math.max(...grupos.map((g) => g.casos.length));
    return grupos
      .map(({ nome, casos, abertas }) => {
        const largura = (n) => (n / maior) * 100;
        return `<li>
          <b>${Utils.escapeHtml(nome)}</b>
          <span>${abertas ? `<strong>${abertas} em aberto</strong> de ${casos.length}` : `${casos.length} ${casos.length === 1 ? 'resolvida' : 'resolvidas'}`}</span>
          <i class="pq-barra">${abertas ? `<i class="aberta" style="width:${largura(abertas)}%"></i>` : ''}${casos.length > abertas ? `<i class="resolvida" style="width:${largura(casos.length - abertas)}%"></i>` : ''}</i>
        </li>`;
      })
      .join('');
  },

  _prazo(nc) {
    if (nc.status === 'Concluída') return { texto: 'Concluída', classe: 'ok' };
    const dias = Utils.diasAte(nc.prazo);
    if (dias === null) return { texto: 'Sem prazo', classe: '' };
    if (dias < 0) return { texto: `Venceu há ${-dias} ${dias === -1 ? 'dia' : 'dias'}`, classe: 'vencido' };
    if (dias === 0) return { texto: 'Vence hoje', classe: 'vencido' };
    return { texto: `Vence em ${dias} ${dias === 1 ? 'dia' : 'dias'}`, classe: '' };
  },

  _fila(ncs) {
    if (!ncs.length) return '<li class="pq-vazio">Nada em aberto. A próxima vistoria aparece aqui.</li>';
    return ncs
      .slice(0, 5)
      .map((nc) => {
        const foto = EvidenciasQuery.listarPorNC(nc.id)[0]?.foto_url;
        const prazo = this._prazo(nc);
        return `<li><button type="button" data-goto-vistoria="${nc.vistoria_id}">
          ${foto ? `<img src="${Utils.escapeHtml(foto)}" alt="" loading="lazy">` : '<i class="pq-semfoto">Sem foto</i>'}
          <span class="pq-caso"><b>${Utils.escapeHtml(nc.descricao || 'Sem descrição')}</b><small>${Utils.escapeHtml(nc.area_local || this._area(nc))}, com ${Utils.escapeHtml(nc.responsavel || 'ninguém ainda')}</small></span>
          <span class="tag ${prazo.classe}">${prazo.texto}</span>
        </button></li>`;
      })
      .join('');
  },

  _linhaVistoria(v) {
    const { total } = NCQuery.resumoVistoria(v.id);
    return `<li><button type="button" data-goto-vistoria="${v.id}">
      <span>${Utils.formatarData(v.data)}</span>
      <b>${Utils.escapeHtml(v.area_local)}</b>
      <span>${total} ${total === 1 ? 'caso' : 'casos'}</span>
    </button></li>`;
  },

  _listaAlertas(alertas) {
    if (!alertas.length) {
      return `<div class="empty-state"><div class="empty-icon">${icone('circle-check')}</div><p>Nenhum alerta no momento. Tudo sob controle.</p></div>`;
    }
    return `<div class="alert-list">
      ${alertas
        .map(
          (a) => `<div class="alert-item tipo-${a.tipo}" data-goto-alerta="${a.vistoria_id}">
            <span class="alert-icon">${icone(a.icone)}</span>
            <div>
              <div class="alert-title">${Utils.escapeHtml(a.titulo)}</div>
              <div class="alert-detail">${Utils.escapeHtml(a.detalhe)}</div>
            </div>
          </div>`,
        )
        .join('')}
    </div>`;
  },
};

window.DashboardModule = DashboardModule;
