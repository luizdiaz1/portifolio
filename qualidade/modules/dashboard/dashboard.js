const DashboardModule = {
  _filtro: 'abertas',
  _aberto: null,

  render(container) {
    const ncs = NCQuery.listarTodas();
    const dias = (nc) => Utils.diasAte(nc.prazo) ?? 9999;
    const abertas = ncs.filter((n) => n.status !== 'Concluída').sort((a, b) => dias(a) - dias(b));
    const listas = {
      abertas,
      vencidas: abertas.filter((n) => dias(n) < 0),
      resolvidas: ncs.filter((n) => n.status === 'Concluída').sort((a, b) => dias(b) - dias(a)),
    };
    const lista = listas[this._filtro];
    const caso = lista.find((n) => n.id === this._aberto) || lista[0];
    const filtro = (id, nome) =>
      `<button type="button" data-filtro="${id}" aria-pressed="${this._filtro === id}">${nome} <b>${listas[id].length}</b></button>`;

    container.innerHTML = `<div class="fc">
      <section class="fc-fila" aria-label="Fila de não conformidades">
        <h1>Para corrigir</h1>
        <div class="fc-filtros" role="group" aria-label="Mostrar">
          ${filtro('abertas', 'Em aberto')}${filtro('vencidas', 'Vencidas')}${filtro('resolvidas', 'Resolvidas')}
        </div>
        <ul>${lista.map((nc) => this._itemDaFila(nc, nc === caso)).join('') || '<li class="fc-vazio">Nada por aqui.</li>'}</ul>
      </section>
      <article class="fc-caso" tabindex="-1">${caso ? this._casoHtml(caso, ncs) : '<p class="fc-vazio">Nenhum caso nesta lista.</p>'}</article>
    </div>`;
    this._ligar(container, ncs, caso);
  },

  _ligar(container, ncs, caso) {
    const tela = container.querySelector('.fc');
    const fila = container.querySelector('.fc-fila');
    fila.scrollTop = this._rolagem || 0;
    fila.addEventListener('scroll', () => (this._rolagem = fila.scrollTop));

    tela.addEventListener('click', (e) => {
      const botao = e.target.closest('button');
      if (!botao) return;
      const { filtro, caso: id, status, foto, modo, vistoria } = botao.dataset;
      if (filtro) {
        this._filtro = filtro;
        this._aberto = null;
        this._rolagem = 0;
        this.render(container);
        container.querySelector(`[data-filtro="${filtro}"]`).focus();
      } else if (id) {
        this._aberto = id;
        this.render(container);
        container.querySelector('.fc').classList.add('vendo-caso');
        const noCelular = window.matchMedia('(max-width: 720px)').matches;
        if (noCelular) container.querySelector('.fc-caso').focus({ preventScroll: true });
        else container.querySelector(`[data-caso="${id}"]`).focus({ preventScroll: true });
        window.scrollTo(0, 0);
      } else if (status) {
        NCQuery.atualizarStatus(caso.id, status);
        Utils.toast(status === 'Concluída' ? 'Caso resolvido.' : 'Correção iniciada.');
        if (status === 'Concluída') this._aberto = null;
        this.render(container);
      } else if (foto) {
        Lightbox.open(EvidenciasQuery.listarPorNC(caso.id), Number(foto));
      } else if (vistoria) {
        Router.navigate('vistorias/' + vistoria);
      } else if (modo) {
        container.querySelectorAll('[data-modo]').forEach((b) => b.setAttribute('aria-pressed', String(b === botao)));
        container.querySelector('.fc-barras').innerHTML = this._barras(ncs, modo);
      } else if (botao.classList.contains('fc-voltar')) {
        tela.classList.remove('vendo-caso');
        container.querySelector(`[data-caso="${caso.id}"]`)?.focus();
      }
    });
  },

  _itemDaFila(nc, atual) {
    const prazo = this._prazo(nc);
    return `<li><button type="button" data-caso="${nc.id}" aria-current="${atual}">
      <b>${Utils.escapeHtml(nc.descricao || 'Sem descrição')}</b>
      <span>${Utils.escapeHtml(nc.area_local || this._area(nc))}</span>
      <em class="${prazo.classe}">${prazo.texto}</em>
    </button></li>`;
  },

  _casoHtml(nc, ncs) {
    const fotos = EvidenciasQuery.listarPorNC(nc.id);
    const prazo = this._prazo(nc);
    const texto = (v) => Utils.escapeHtml(v || 'Não informado');
    const botaoFoto = (f, i) =>
      `<button type="button" data-foto="${i}" aria-label="Ampliar foto ${i + 1}"><img src="${Utils.escapeHtml(f.foto_url)}" alt="Foto ${i + 1} do caso"></button>`;
    const escreve = Auth.podeEscrever() && nc.status !== 'Concluída';
    return `
      <button type="button" class="fc-voltar">${icone('chevron-left')}Voltar para a fila</button>
      <div class="fc-fotos">${fotos.map(botaoFoto).join('') || '<p>Sem foto</p>'}</div>
      <div class="fc-corpo">
        <div class="fc-texto">
          <h2>${texto(nc.descricao)}</h2>
          <h3>O que fazer</h3>
          <p>${texto(nc.acao_corretiva)}</p>
          <h3>Se nada for feito</h3>
          <p>${texto(nc.impacto_risco)}</p>
          <div class="fc-acoes">
            ${escreve ? '<button type="button" class="btn btn-primary" data-status="Concluída">Marcar como resolvido</button>' : ''}
            ${escreve && nc.status === 'Pendente' ? '<button type="button" class="btn btn-ghost" data-status="Em andamento">Iniciar correção</button>' : ''}
            <button type="button" class="btn btn-ghost" data-vistoria="${nc.vistoria_id}">Abrir vistoria</button>
          </div>
        </div>
        <dl class="fc-ficha">
          <div class="${prazo.classe}"><dt>Prazo</dt><dd>${prazo.texto}<small>${nc.prazo ? Utils.formatarData(nc.prazo) : ''}</small></dd></div>
          <div><dt>Responsável</dt><dd>${texto(nc.responsavel)}</dd></div>
          <div><dt>Local</dt><dd>${Utils.escapeHtml(nc.area_local || this._area(nc))}</dd></div>
          <div><dt>Situação</dt><dd>${texto(nc.status)}</dd></div>
          <div><dt>Criticidade</dt><dd>${texto(nc.criticidade)}</dd></div>
          <div><dt>Sensos</dt><dd>${texto(NCQuery.sensosDaNC(nc.id).join(', '))}</dd></div>
        </dl>
      </div>
      <section class="fc-repete">
        <div class="fc-repete-topo">
          <h2>Onde se repete</h2>
          <div class="fc-filtros" role="group" aria-label="Agrupar por">
            <button type="button" data-modo="setor" aria-pressed="true">Setor</button>
            <button type="button" data-modo="senso" aria-pressed="false">Senso</button>
          </div>
        </div>
        <ul class="fc-barras">${this._barras(ncs, 'setor')}</ul>
        <p class="pq-legenda"><i class="aberta"></i>Em aberto <i class="resolvida"></i>Resolvidas</p>
      </section>
      <p class="pq-creditos">Fotos públicas, sem relação com a empresa fictícia: ${Object.values(window.DEMO_FOTOS || {}).map((f) => `<a href="${Utils.escapeHtml(f.pagina)}" target="_blank" rel="noopener">${Utils.escapeHtml(f.autor)}, ${f.licenca}</a>`).join('; ')}.</p>`;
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
