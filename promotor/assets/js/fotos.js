/*
 * Fotos de referência por modelo de veículo, com autor e licença.
 * São imagens públicas do modelo, não dos veículos cadastrados.
 */
(function () {
  const MODELOS = {
    Argo: {
      url: "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/2f/Fiat_Argo_1.3_Firefly.jpg/960px-Fiat_Argo_1.3_Firefly.jpg",
      pagina: "https://commons.wikimedia.org/wiki/File:Fiat_Argo_1.3_Firefly.jpg",
      autor: "Heduardo55",
      licenca: "CC0",
      posicao: '50% 60%',
    },
    Mobi: {
      url: "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/5e/Fiat_Mobi_002.jpg/960px-Fiat_Mobi_002.jpg",
      pagina: "https://commons.wikimedia.org/wiki/File:Fiat_Mobi_002.jpg",
      autor: "DestinationFearFan",
      licenca: "CC BY 4.0",
      posicao: '50% 60%',
    },
    Kwid: {
      url: "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/77/2023_Renault_Kwid_Iconic_%28Colombia%29_front_view_01.png/960px-2023_Renault_Kwid_Iconic_%28Colombia%29_front_view_01.png",
      pagina: "https://commons.wikimedia.org/wiki/File:2023_Renault_Kwid_Iconic_(Colombia)_front_view_01.png",
      autor: "Autosdeprimera",
      licenca: "CC BY 3.0",
      posicao: '50% 60%',
    },
    Virtus: {
      url: "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e3/2018_Volkswagen_Virtus_1.6_MSi_Highline_AT.jpg/960px-2018_Volkswagen_Virtus_1.6_MSi_Highline_AT.jpg",
      pagina: "https://commons.wikimedia.org/wiki/File:2018_Volkswagen_Virtus_1.6_MSi_Highline_AT.jpg",
      autor: "Just a Man",
      licenca: "CC BY 4.0",
      posicao: '50% 60%',
    },
    Cronos: {
      url: "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/36/2022_Fiat_Cronos_1.3_Drive_GSE_%28front_view%29.jpg/960px-2022_Fiat_Cronos_1.3_Drive_GSE_%28front_view%29.jpg",
      pagina: "https://commons.wikimedia.org/wiki/File:2022_Fiat_Cronos_1.3_Drive_GSE_(front_view).jpg",
      autor: "Just a Man",
      licenca: "CC BY 4.0",
      posicao: '50% 60%',
    },
    Logan: {
      url: "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/95/2020_Renault_Logan_Intens_%28Colombia%29_front_view_01.png/960px-2020_Renault_Logan_Intens_%28Colombia%29_front_view_01.png",
      pagina: "https://commons.wikimedia.org/wiki/File:2020_Renault_Logan_Intens_(Colombia)_front_view_01.png",
      autor: "Autosdeprimera",
      licenca: "CC BY 3.0",
      posicao: '50% 60%',
    },
    HB20: {
      url: "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d0/Hyundai_HB20_06_2016_BSB_2592.jpg/960px-Hyundai_HB20_06_2016_BSB_2592.jpg",
      pagina: "https://commons.wikimedia.org/wiki/File:Hyundai_HB20_06_2016_BSB_2592.jpg",
      autor: "Mariordo",
      licenca: "CC BY-SA 4.0",
      posicao: '50% 60%',
    },
    Polo: {
      url: "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/21/2018_Volkswagen_Polo_1.6_MSi_Trendline_%28Brazil%2C_front%29.jpg/960px-2018_Volkswagen_Polo_1.6_MSi_Trendline_%28Brazil%2C_front%29.jpg",
      pagina: "https://commons.wikimedia.org/wiki/File:2018_Volkswagen_Polo_1.6_MSi_Trendline_(Brazil,_front).jpg",
      autor: "Just a Man",
      licenca: "CC BY 4.0",
      posicao: '50% 60%',
    },
  };
  window.fotoDoModelo = (modelo) => {
    const nome = Object.keys(MODELOS).find((chave) => String(modelo || '').includes(chave));
    return nome ? MODELOS[nome] : null;
  };
  window.creditosDasFotos = () => Object.entries(MODELOS).map(([modelo, foto]) => ({ modelo, ...foto }));
})();
