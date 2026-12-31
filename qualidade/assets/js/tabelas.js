// No celular cada linha da tabela vira um bloco, com o nome da coluna acima do valor.
(function () {
  function rotular() {
    document.querySelectorAll('#view-root .data-table:not(.nota-table)').forEach(function (tabela) {
      var titulos = Array.from(tabela.querySelectorAll('thead th'), function (th) {
        return th.textContent.trim();
      });
      if (!titulos.length) return;
      tabela.classList.add('em-blocos');
      tabela.querySelectorAll('tbody tr:not([data-rotulada])').forEach(function (linha) {
        linha.dataset.rotulada = '';
        Array.from(linha.cells).forEach(function (celula, i) {
          if (celula.colSpan === 1) celula.dataset.rotulo = titulos[i] || '';
        });
      });
    });
  }
  document.addEventListener('DOMContentLoaded', function () {
    rotular();
    new MutationObserver(rotular).observe(document.body, { childList: true, subtree: true });
  });
})();
