/*
 * Acessibilidade das telas geradas por JavaScript.
 * As telas são montadas com innerHTML; este arquivo observa o DOM e completa:
 * 1. rótulo ligado ao campo;  2. nome para botões só com ícone;
 * 3. uso por teclado (Tab, Enter, Espaço) em linhas e itens clicáveis.
 */
(function () {
  var CLICAVEIS = '.nav-item, .foto-thumb, .alert-item, .linha-clicavel, tr[data-goto-vistoria], .nc-block-header';
  var seq = 0;
  function texto(el) {
    return el ? el.textContent.replace(/\s+/g, ' ').trim() : '';
  }

  function rotular(campo) {
    if (
      campo.type === 'hidden' ||
      (campo.labels && campo.labels.length) ||
      campo.getAttribute('aria-label') ||
      campo.getAttribute('aria-labelledby')
    )
      return;
    var grupo = campo.closest('.field, .form-group');
    var rotulo = grupo && grupo.querySelector('label');
    if (
      rotulo &&
      !rotulo.htmlFor &&
      !rotulo.querySelector('input, select, textarea') &&
      grupo.querySelectorAll('input, select, textarea').length === 1
    ) {
      if (!campo.id) campo.id = 'campo-' + ++seq;
      rotulo.htmlFor = campo.id;
      return;
    }
    var celula = campo.closest('td');
    var titulo = celula && celula.closest('table').querySelectorAll('thead th')[celula.cellIndex];
    var opcao = campo.tagName === 'SELECT' && campo.options[0];
    var nome =
      texto(rotulo) ||
      texto(titulo) ||
      campo.title ||
      campo.placeholder ||
      (opcao ? 'Filtro: ' + texto(opcao) : '') ||
      (campo.type === 'date' ? 'Data' : '');
    if (nome) campo.setAttribute('aria-label', nome.replace(/(\.\.\.|…)$/, ''));
  }

  function completar() {
    document.querySelectorAll('input, select, textarea').forEach(rotular);
    document.querySelectorAll('button[title]:not([aria-label])').forEach(function (b) {
      if (!texto(b)) b.setAttribute('aria-label', b.title);
    });
    document.querySelectorAll(CLICAVEIS).forEach(function (el) {
      if (el.hasAttribute('tabindex')) return;
      el.tabIndex = 0;
      if (el.tagName !== 'TR' && !el.querySelector('button, a, input, select')) el.setAttribute('role', 'button');
    });
    document.querySelectorAll('#toast-container, .toast-container, .toast-wrap, #toast').forEach(function (t) {
      if (!t.hasAttribute('aria-live')) t.setAttribute('aria-live', 'polite');
    });
  }

  document.addEventListener('keydown', function (e) {
    if ((e.key !== 'Enter' && e.key !== ' ') || !e.target.matches || !e.target.matches(CLICAVEIS)) return;
    e.preventDefault();
    e.target.click();
  });

  var agendado = false;
  function agendar() {
    if (agendado) return;
    agendado = true;
    requestAnimationFrame(function () {
      agendado = false;
      completar();
    });
  }
  function iniciar() {
    completar();
    new MutationObserver(agendar).observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
})();
