/* Dicionário bíblico (Easton): a parte que não depende do navegador (busca por título em português e
   inglês, formato do número, leitura do código de passagem dos links). Testada em tests/js/easton.test.js.
   Os dados vêm de data/easton-pt.js (gerado por ferramentas/gerar_easton.py), carregados só quando alguém abre o dicionário. */
(function (raiz, fabrica) {
  var Texto = (typeof module === "object" && module.exports) ? require("./texto.js") : raiz.BibliaTexto;
  var modulo = fabrica(Texto);
  if (typeof module === "object" && module.exports) module.exports = modulo;
  else raiz.BibliaEaston = modulo;
})(typeof self !== "undefined" ? self : this, function (Texto) {
  "use strict";

  /** 3963 -> "3.963" (sem depender do idioma do aparelho). */
  function numero(n) {
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  }

  /** "600 de 3.963 verbetes traduzidos". */
  function contagem(dados) {
    return numero(dados.traduzidos) + " de " + numero(dados.total) + " verbetes traduzidos";
  }

  /** "BAPTISM, CHRISTIAN" -> "Baptism, Christian"; "ADONI-ZEDEC" -> "Adoni-Zedec". */
  function tituloDoId(id) {
    return String(id).toLowerCase().replace(/(^|[\s\-(])(\S)/g, function (_, a, b) { return a + b.toUpperCase(); });
  }

  /** Índice por id: { id: linha } com linha = [id, título pt, título en, html, aviso]. */
  function indexar(dados) {
    var por = {};
    dados.verbetes.forEach(function (v) { por[v[0]] = v; });
    return por;
  }

  /** Ordem da lista: alfabética pelo título em português, sem acento nem maiúscula. */
  function ordenar(verbetes) {
    return verbetes.slice().sort(function (a, b) {
      var x = Texto.normalizar(a[1]), y = Texto.normalizar(b[1]);
      return x < y ? -1 : x > y ? 1 : 0;
    });
  }

  /** Busca por título em português ou em inglês (sem acento, qualquer parte da palavra).
      Devolve { traduzidos: [linhas], faltam: [ids] }; os que começam com o texto vêm antes. */
  function buscar(dados, ordenados, consulta) {
    var q = Texto.normalizar(consulta).trim();
    if (!q) return { traduzidos: ordenados, faltam: [] };
    var rank = function (v) {
      var pt = Texto.normalizar(v[1]), en = Texto.normalizar(v[2]);
      if (pt.indexOf(q) === 0 || en.indexOf(q) === 0) return 0;
      if (pt.indexOf(q) >= 0 || en.indexOf(q) >= 0) return 1;
      return -1;
    };
    var achados = [];
    ordenados.forEach(function (v) { var r = rank(v); if (r >= 0) achados.push([r, v]); });
    achados.sort(function (a, b) { return a[0] - b[0]; });   // estável: mantém a ordem alfabética dentro do grupo
    var faltam = dados.faltam.filter(function (id) { return Texto.normalizar(id).indexOf(q) >= 0; });
    return { traduzidos: achados.map(function (a) { return a[1]; }), faltam: faltam };
  }

  /** "ROM.3.24" / "1CO.11.24-25" / "GEN.1.27-2.3" / "GEN.15" -> { livro, cap, alvo: [versículos], fim } ou null.
      Faixa que atravessa capítulos: alvo = [primeiro versículo] e fim = { cap, vers }. */
  function alvoDoCodigo(codigo) {
    var m = String(codigo).match(/^([0-9A-Z]{3})\.(\d+)(?:\.(\d+)(?:-(?:(\d+)|(\d+)\.(\d+)|[0-9A-Z]{3}\.(\d+)\.(\d+)))?)?$/);
    if (!m) return null;
    var r = { livro: m[1], cap: +m[2], alvo: [], fim: null };
    if (!m[3]) return r;
    var ini = +m[3];
    var ate = m[4] ? +m[4] : m[6] ? null : m[8] ? null : ini;
    var capFim = m[5] ? +m[5] : m[7] ? +m[7] : 0, versFim = m[6] ? +m[6] : m[8] ? +m[8] : 0;
    if (ate === null && capFim === r.cap) { ate = versFim; capFim = 0; }
    if (ate === null) { r.alvo = [ini]; r.fim = { cap: capFim, vers: versFim }; return r; }
    for (var v = ini; v <= Math.max(ini, ate) && v < ini + 200; v++) r.alvo.push(v);
    return r;
  }

  return { numero: numero, contagem: contagem, tituloDoId: tituloDoId, indexar: indexar, ordenar: ordenar, buscar: buscar, alvoDoCodigo: alvoDoCodigo };
});
