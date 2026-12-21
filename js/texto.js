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

  // Letra de qualquer alfabeto (para distinguir palavra de pontuação). Navegador antigo: faixas principais.
  var LETRA;
  try { LETRA = new RegExp("\\p{L}", "u"); }
  catch (e) { LETRA = /[A-Za-z\u00C0-\u024F\u0370-\u03FF\u1F00-\u1FBC\u1FC2-\u1FFC\u05D0-\u05EA]/; }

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
      return '<span class="w" data-s="' + codigos + '" tabindex="0" role="button">' + palavra + "</span>" +
        (numeros ? '<sup class="sn" data-s="' + codigos + '" tabindex="0" role="button">' + codigos + "</sup>" : "");
    });
  }

  /** Palavras do texto original (grego/hebraico) para o modo interlinear:
      [{palavra, codigos: ["G3056"], depois: ","}], na ordem do texto. "depois" é a pontuação colada
      na palavra (vírgula, sof pasuq, maqaf). Palavra sem número de Strong vem com codigos vazio. */
  function palavrasOriginais(texto, letra) {
    var saida = [];
    var re = new RegExp(MARCA_STRONG.source, "g");
    var pos = 0, m;
    function solto(trecho) {
      var t = trecho.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
      t.split(/\s+/).forEach(function (p) {
        if (!p) return;
        if (LETRA.test(p)) saida.push({ palavra: escaparHtml(p), codigos: [], depois: "" });
        else if (saida.length) saida[saida.length - 1].depois += p;   // pontuação: o app a escapa ao desenhar
      });
    }
    while ((m = re.exec(texto))) {
      solto(texto.slice(pos, m.index));
      saida.push({ palavra: m[1].replace(/&amp;/g, "&"), depois: "",
        codigos: m[2].split(",").map(function (n) { return letra + n; }) });
      pos = m.index + m[0].length;
    }
    solto(texto.slice(pos));
    return saida;
  }

  /** Glosa curta em português para o interlinear, do nosso dicionário de Strong (tradução própria).
      verbete: [palavra, translit, pron, origem, def, kjv, origem_pt, def_pt, usos "paz (12), pazes (3)"].
      A palavra mais usada pela Bíblia Livre (se aparece 3 vezes ou mais) é a glosa mais fiel ao uso;
      senão, a primeira acepção da definição em português, cortada em ";" ou ",", sem parênteses,
      com até 3 palavras. codigo (opcional): H853, a marca do objeto direto, não tem tradução. */
  function glosaCurta(verbete, codigo) {
    if (codigo === "H853") return "(sinal do objeto)";   // 'et: marca o objeto direto, não tem tradução
    if (!verbete) return "";
    var usos = String(verbete[8] || "");
    var mu = /^([^(,]+?) \((\d+)\)/.exec(usos);
    if (mu && +mu[2] >= 3) return mu[1].trim();
    // primeira acepção que sirva de glosa: pula trechos de remissão ("compare G3588)"), números de Strong e
    // descrições gramaticais ("o pronome reflexivo"), que não são tradução da palavra
    var partes = String(verbete[7] || "").split(/[;,]/);
    for (var i = 0; i < partes.length; i++) {
      var def = limparGlosa(partes[i]);
      if (def) return def;
    }
    return mu ? mu[1].trim() : "";
  }

  var GLOSA_GRAMATICAL = /^(o|a|um|uma)\s+(pronome|artigo|particípio|advérbio|verbo|substantivo|adjetivo|preposição|conjunção|partícula|prefixo|sufixo)\b|^(compare|veja|ver)\b|\b[GH]\d+/i;
  /** Uma acepção do verbete virada em glosa: sem parênteses nem colchetes soltos, até 3 palavras, sem "X ou X".
      Devolve "" se o trecho for remissão, número de Strong ou descrição gramatical. */
  function limparGlosa(trecho) {
    var t = String(trecho || "").replace(/\([^)]*\)?/g, "").replace(/\[[^\]]*\]?/g, "").replace(/[()]/g, "").trim();
    if (!t || GLOSA_GRAMATICAL.test(t) || GLOSA_GRAMATICAL.test(String(trecho || "").trim())) return "";
    var palavras = t.split(/\s+/).filter(Boolean);
    if (palavras.length === 3 && palavras[1] === "ou" && palavras[0] === palavras[2]) palavras = [palavras[0]];   // "para ou para"
    if (palavras.length > 3) palavras = palavras.slice(0, 3);
    return palavras.join(" ");
  }

  var SINAIS_HEBRAICOS = /[\u0591-\u05AF\u05BD\u05BE\u05C0\u05C3\u05C6]/g;
  /** Chave de uma forma na tabela de glosas: grego em minúsculas com a crase virando acento agudo;
      hebraico sem sinais de cantilação nem maqaf. Igual a ferramentas/gerar_glosas_forma.py. */
  function chaveDaForma(letra, palavra) {
    var p = String(palavra || "");
    if (letra === "H") return p.replace(SINAIS_HEBRAICOS, "").normalize("NFC");
    return p.toLowerCase().normalize("NFD").replace(/\u0300/g, "\u0301").normalize("NFC");
  }

  /** Glosa curada da FORMA da palavra no versículo (πρὸς = "com/para junto de"), ou "" se a forma não está na tabela.
      glosas: { grego: {...}, hebraico: {...} } (data/glosas-forma.js). */
  function glosaDaForma(glosas, letra, palavra) {
    var tabela = glosas && glosas[letra === "H" ? "hebraico" : "grego"];
    if (!tabela) return "";
    var g = tabela[chaveDaForma(letra, palavra)];
    return typeof g === "string" ? g : "";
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

  // ---- Tamanho da letra: seis passos simples (px do texto bíblico); o app guarda o px em prefs.fonte ----
  var LETRA_PASSOS = [
    { px: 16, nome: "Pequena" }, { px: 19, nome: "Normal" }, { px: 22, nome: "Grande" },
    { px: 26, nome: "Maior" }, { px: 30, nome: "Muito grande" }, { px: 34, nome: "Gigante" }
  ];
  /** Índice (0 a 5) do passo mais próximo de um tamanho guardado; valor estranho cai em "Normal". */
  function passoDaLetra(px) {
    var n = Number(px);
    if (!isFinite(n) || n <= 0) return 1;
    var melhor = 0;
    LETRA_PASSOS.forEach(function (p, i) { if (Math.abs(p.px - n) < Math.abs(LETRA_PASSOS[melhor].px - n)) melhor = i; });
    return melhor;
  }
  /** O passo vizinho (delta -1 ou +1), sem passar das pontas. */
  function letraVizinha(px, delta) {
    return Math.max(0, Math.min(LETRA_PASSOS.length - 1, passoDaLetra(px) + delta));
  }

  return {
    LETRA_PASSOS: LETRA_PASSOS, passoDaLetra: passoDaLetra, letraVizinha: letraVizinha,
    normalizar: normalizar, removerEtiquetas: removerEtiquetas, escaparHtml: escaparHtml, montarCopia: montarCopia,
    removerStrong: removerStrong, strongParaHtml: strongParaHtml,
    palavrasOriginais: palavrasOriginais, glosaCurta: glosaCurta, glosaDaForma: glosaDaForma, chaveDaForma: chaveDaForma,
    limparGlosa: limparGlosa
  };
});
