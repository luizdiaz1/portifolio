/*
 * Fotos de referência por modelo de veículo, com autor e licença.
 * São imagens públicas do modelo, não dos veículos cadastrados.
 */
(function () {
  const COMMONS = 'https://thumb.wikimedia.org/wikipedia/commons/thumb/';
  const PAGINA = 'https://commons.wikimedia.org/wiki/File:';
  const foto = (caminho, arquivo, autor, licenca, posicao = '50% 50%') => ({
    url: `${COMMONS}${caminho}/${arquivo}/960px-${arquivo}`,
    pagina: PAGINA + arquivo,
    autor,
    licenca,
    posicao,
  });
  const MODELOS = [
    ['Constellation 24.280', foto('5/5b', 'Volkswagen_Constellation_24.280._Free_image_Spielvogel_1.jpg', 'Spielvogel', 'CC0', '50% 40%')],
    ['Constellation', foto('0/03', 'Avenida_Jos%C3%A9_Paulino.jpg', 'Moacir Ximenes', 'domínio público', '50% 70%')],
    ['Tector 9', foto('d/da', 'Iveco_Tector_Attack_de_AySA_en_Haedo.jpg', 'Just a Man', 'CC BY 4.0', '50% 60%')],
    ['Tector', foto('6/61', 'IVECO_Tector_8_e_11_toneladas.jpg', 'Rayzakamke', 'CC BY-SA 4.0', '50% 55%')],
    ['Atego', foto('7/75', 'Mercedes-Benz_Atego_818_von_CharterWay_%282023%29.jpg', 'JoachimKohler-HB', 'CC BY-SA 4.0', '50% 65%')],
    ['Cargo', foto('c/c0', 'Ford_Cargo_2428.jpg', 'Túllio F', 'CC BY-SA 4.0', '50% 55%')],
    ['Fiorino', foto('e/e9', 'Fiat_Fiorino_1.4_Fire_Flex.jpg', 'Heduardo55', 'CC0', '50% 60%')],
  ];
  window.fotoDoModelo = (modelo) => {
    const achado = MODELOS.find(([nome]) => String(modelo || '').includes(nome));
    return achado ? achado[1] : null;
  };
})();
