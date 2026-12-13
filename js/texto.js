/* Funções de texto usadas por todo o app (sem dependências).
   Funciona no navegador (BibliaTexto) e no Node (require) para os testes. */
(function (raiz, fabrica) {
  var modulo = fabrica();
  if (typeof module === "object" && module.exports) module.exports = modulo;
  else raiz.BibliaTexto = modulo;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // Sinais combinantes de qualquer alfabeto: acentos latinos e gregos, vogais e
  // cantilação do hebraico. Navegador antigo sem \p{M}: usa as faixas principais.
  var MARCAS;
  try { MARCAS = new RegExp("\\p{M}", "gu"); }
  catch (e) { MARCAS = /[\u0300-\u036F\u0483-\u0489\u0591-\u05C7]/g; }

  /** Minúsculas e sem acentos: "Coração" -> "coracao", "λόγος" -> "λογοσ", "בְּרֵאשִׁית" -> "בראשית". */
  function normalizar(texto) {
    return String(texto || "")
      .normalize("NFD")
      .replace(MARCAS, "")
      .toLowerCase()
      .replace(/ς/g, "σ");   // sigma final do grego vale como sigma comum
  }

  // Números de Strong no texto gerado: {palavra|2532} ou {palavra|2249,3956} (ver gerar_dados.py).
  // Sem a letra: no Antigo Testamento é hebraico (H) e no Novo, grego (G).
  var MARCA_STRONG = /\{([^{}|]*)\|([0-9,]+)\}/g;

  /** Tira as marcas de Strong e deixa só as palavras. */
  function removerStrong(texto) {
    return String(texto || "").replace(MARCA_STRONG, "$1");
  }

  /** Troca as marcas de Strong por palavras clicáveis:
      <span class="w" data-s="G3056">λόγος</span>. letra: "G" (grego) ou "H" (hebraico).
      numeros: também mostra o número, pequeno, depois da palavra.
      A palavra já vem escapada do gerador; os códigos só têm letra e dígitos. */
  function strongParaHtml(texto, letra, numeros) {
    return String(texto || "").replace(MARCA_STRONG, function (_, palavra, lista) {
      var codigos = lista.split(",").map(function (n) { return letra + n; }).join(" ");
      return '<span class="w" data-s="' + codigos + '">' + palavra + "</span>" +
        (numeros ? '<sup class="sn" data-s="' + codigos + '">' + codigos + "</sup>" : "");
    });
  }

  /** Tira as etiquetas do texto bíblico gerado (notas <f>a</f> saem inteiras; marcas de Strong viram só a palavra). */
  function removerEtiquetas(html) {
    return String(html || "")
      .replace(MARCA_STRONG, "$1")
      .replace(/<f>[^<]*<\/f>/g, "")
      .replace(/<[^>]+>/g, "")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&amp;/g, "&")
      .replace(/\s+/g, " ")
      .trim();
  }

  /** Escapa texto para colocar com segurança dentro de HTML. */
  function escaparHtml(texto) {
    return String(texto == null ? "" : texto)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  /** Monta o texto para copiar versículos.
      versos: [{inicio: 16, fim: 16, texto: "Porque Deus amou..."}], em ordem e já sem etiquetas
              (fim > inicio numa ponte, como "18-19"); os vazios ficam de fora.
      cabecalho: referência e sigla, ex.: "João 3.16-17 (BLIVRE)". A sigla vai sempre: é o
                 crédito da versão que algumas licenças pedem.
      opcoes: {numeros: true, paragrafo: false, referenciaAntes: false, aspas: false}.
      Sem os números, um "…" mostra onde a seleção pulou versículos (ex.: 1 e 3).
      Com aspas, as aspas que já estão no texto viram simples (citação dentro de citação,
      como pede a ABNT); as palavras não mudam. */
  function montarCopia(versos, cabecalho, opcoes) {
    var o = opcoes || {};
    var numeros = o.numeros !== false;
    var itens = (versos || []).filter(function (v) { return v && v.texto; });
    var pedacos = [];
    itens.forEach(function (v, i) {
      var fim = v.fim || v.inicio;
      if (i > 0 && !numeros && v.inicio > (itens[i - 1].fim || itens[i - 1].inicio) + 1) pedacos.push("…");
      var rotulo = fim > v.inicio ? v.inicio + "-" + fim : String(v.inicio);
      pedacos.push(numeros ? rotulo + " " + v.texto : v.texto);
    });
    var corpo = pedacos.join(o.paragrafo ? " " : "\n");
    if (o.aspas && corpo) corpo = "“" + corpo.replace(/“/g, "‘").replace(/”/g, "’").replace(/"/g, "'") + "”";
    return o.referenciaAntes ? cabecalho + "\n" + corpo : corpo + "\n— " + cabecalho;
  }

  return {
    normalizar: normalizar, removerEtiquetas: removerEtiquetas, escaparHtml: escaparHtml, montarCopia: montarCopia,
    removerStrong: removerStrong, strongParaHtml: strongParaHtml
  };
});
