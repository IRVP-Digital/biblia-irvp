/* Morfologia do hebraico (OSHB): traduz o código ("HVqp3ms") numa explicação em português.
   As tabelas seguem a documentação oficial do OSHB (Hebrew Morphology Codes,
   https://hb.openscriptures.org/parsing/HebrewMorphologyCodes.html, CC BY 4.0); os nomes em português
   foram feitos para este aplicativo. Sem dependências do navegador: funciona também no Node (testes).

   Um código é: a língua (H hebraico, A aramaico) e depois partes separadas por "/": prefixos, a palavra
   principal e sufixos. Cada parte começa pela classe (V verbo, N substantivo...) seguida de letras que
   dependem da classe. A letra "x" é um espaço vazio ("não se aplica"). */
(function (raiz, fabrica) {
  var modulo = fabrica();
  if (typeof module === "object" && module.exports) module.exports = modulo;
  else raiz.BibliaMorfologia = modulo;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var LINGUA = { H: "hebraico", A: "aramaico" };
  var CLASSE = {
    A: "Adjetivo", C: "Conjunção", D: "Advérbio", N: "Substantivo", P: "Pronome",
    R: "Preposição", S: "Sufixo", T: "Partícula", V: "Verbo"
  };
  var TRONCO_HEBRAICO = {
    q: "Qal", N: "Nifal", p: "Piel", P: "Pual", h: "Hifil", H: "Hofal", t: "Hitpael", o: "Polel", O: "Polal",
    r: "Hitpolel", m: "Poel", M: "Poal", k: "Palel", K: "Pulal", Q: "Qal passivo", l: "Pilpel", L: "Polpal",
    f: "Hitpalpel", D: "Nitpael", j: "Pealal", i: "Pilel", u: "Hotpaal", c: "Tifil", v: "Hishtafel",
    w: "Nitpalel", y: "Nitpoel", z: "Hitpoel"
  };
  var TRONCO_ARAMAICO = {
    q: "Peal", Q: "Peil", u: "Hitpeel", p: "Pael", P: "Itpaal", M: "Hitpaal", a: "Afel", h: "Hafel",
    s: "Safel", e: "Shafel", H: "Hofal", i: "Itpeel", t: "Hishtafel", v: "Ishtafel", w: "Hitafel",
    o: "Polel", z: "Itpoel", r: "Hitpolel", f: "Hitpalpel", b: "Hefal", c: "Tifel", m: "Poel",
    l: "Palpel", L: "Itpalpel", O: "Itpolel", G: "Ittafal"
  };
  var CONJUGACAO = {
    p: "perfeito", q: "perfeito sequencial", i: "imperfeito", w: "imperfeito sequencial",
    h: "cohortativo", j: "jussivo", v: "imperativo", r: "particípio ativo", s: "particípio passivo",
    a: "infinitivo absoluto", c: "infinitivo construto"
  };
  var TIPO = {
    A: { a: "comum", c: "numeral cardinal", g: "gentílico", o: "numeral ordinal" },
    N: { c: "comum", g: "gentílico", p: "nome próprio" },
    P: { d: "demonstrativo", f: "indefinido", i: "interrogativo", p: "pessoal", r: "relativo" },
    R: { d: "com artigo definido" },
    S: { d: "he direcional", h: "he paragógico", n: "nun paragógico", p: "pronominal" },
    T: { a: "de afirmação", d: "artigo definido", e: "de exortação", i: "interrogativa", j: "interjeição",
         m: "demonstrativa", n: "de negação", o: "marca de objeto direto", r: "relativa" }
  };
  var PESSOA = { "1": "1ª pessoa", "2": "2ª pessoa", "3": "3ª pessoa" };
  var GENERO = { b: "masculino ou feminino", c: "comum", f: "feminino", m: "masculino" };
  var NUMERO = { d: "dual", p: "plural", s: "singular" };
  var ESTADO = { a: "absoluto", c: "construto", d: "determinado" };
  var FINITOS = "pqiwhjv";   // conjugações com pessoa, gênero e número (as outras: particípio e infinitivo)

  function tabela(mapa, letra) { return Object.prototype.hasOwnProperty.call(mapa, letra) ? mapa[letra] : null; }

  /* Uma parte (ex.: "Vqp3ms", "Ncfsa", "Rd", "Sp3ms"). Devolve {texto, campos: [[letra, significado]], completo}. */
  function descreverParte(parte, lingua) {
    var classe = parte.charAt(0), resto = parte.slice(1);
    var nomeClasse = tabela(CLASSE, classe);
    var campos = [], palavras = [], completo = !!nomeClasse;
    if (!nomeClasse) return { texto: parte, campos: [[classe, "classe desconhecida"]], completo: false };
    campos.push([classe, nomeClasse]);
    var detalhes = [];   // pessoa, gênero, número e estado (vão depois de uma vírgula, no verbo, no pronome e no sufixo)

    function usar(mapa, letra, lista) {
      if (!letra || letra === "x") return;
      var nome = tabela(mapa, letra);
      if (nome === null) { completo = false; nome = "?"; }
      campos.push([letra, nome]);
      lista.push(nome);
    }

    if (classe === "V") {
      var tronco = tabela(lingua === "A" ? TRONCO_ARAMAICO : TRONCO_HEBRAICO, resto.charAt(0));
      if (resto.charAt(0)) { if (tronco === null) { completo = false; tronco = "?"; } campos.push([resto.charAt(0), "tronco " + tronco]); palavras.push(tronco); }
      var conj = resto.charAt(1);
      usar(CONJUGACAO, conj, palavras);
      if (conj && FINITOS.indexOf(conj) >= 0) {
        usar(PESSOA, resto.charAt(2), detalhes);
        var gn = [];
        usar(GENERO, resto.charAt(3), gn); usar(NUMERO, resto.charAt(4), gn);
        if (gn.length) detalhes.push(gn.join(" "));
      } else if (resto.length > 2) {   // particípio: gênero, número e estado (sem pessoa)
        var gn2 = [];
        usar(GENERO, resto.charAt(2), gn2); usar(NUMERO, resto.charAt(3), gn2); usar(ESTADO, resto.charAt(4), gn2);
        if (gn2.length) detalhes.push(gn2.join(" "));
      }
    } else if (classe === "A" || classe === "N") {
      usar(TIPO[classe], resto.charAt(0), palavras);
      usar(GENERO, resto.charAt(1), palavras); usar(NUMERO, resto.charAt(2), palavras); usar(ESTADO, resto.charAt(3), palavras);
    } else if (classe === "P" || classe === "S") {
      usar(TIPO[classe], resto.charAt(0), palavras);
      usar(PESSOA, resto.charAt(1), detalhes);
      var gn3 = [];
      usar(GENERO, resto.charAt(2), gn3); usar(NUMERO, resto.charAt(3), gn3);
      if (gn3.length) detalhes.push(gn3.join(" "));
    } else if (TIPO[classe]) {
      usar(TIPO[classe], resto.charAt(0), palavras);
    }
    var texto = nomeClasse + (palavras.length ? " " + palavras.join(" ") : "") + (detalhes.length ? ", " + detalhes.join(" ") : "");
    return { texto: texto, campos: campos, completo: completo };
  }

  /* Descreve um código completo. Devolve
     {codigo, lingua, texto, partes: [{codigo, papel: "prefixo"|"palavra"|"sufixo", texto, campos}], completo}.
     Código vazio ou sem língua: null. */
  function descrever(codigo) {
    codigo = String(codigo || "");
    var letra = codigo.charAt(0);
    if (!tabela(LINGUA, letra) || codigo.length < 2) return null;
    var pedacos = codigo.slice(1).split("/");
    var principal = -1, i;
    for (i = 0; i < pedacos.length; i++) if (pedacos[i].charAt(0) !== "S" && i >= principal) principal = i;
    if (principal < 0) principal = pedacos.length - 1;
    var partes = [], completo = true;
    pedacos.forEach(function (p, k) {
      var d = descreverParte(p, letra);
      if (!d.completo) completo = false;
      partes.push({ codigo: p, papel: k < principal ? "prefixo" : (k === principal ? "palavra" : "sufixo"), texto: d.texto, campos: d.campos });
    });
    return {
      codigo: codigo, lingua: LINGUA[letra],
      texto: partes.map(function (p) { return p.texto; }).join(" + "),
      partes: partes, completo: completo
    };
  }

  /* Código de uma palavra, a partir dos dados de um livro (data/morf-XXX.js).
     `unidade`: "v" (versículo) ou "t" (título); `ordinal`: posição entre as palavras marcadas (0, 1, ...). */
  function codigo(dados, unidade, cap, vers, ordinal) {
    var tabelaUnidade = dados && dados[unidade];
    var linha = tabelaUnidade && tabelaUnidade[cap + "." + vers];
    if (!linha) return "";
    var item = linha.split(",")[ordinal];
    if (!item || item === "-") return "";
    return dados.c[parseInt(item, 36)] || "";
  }

  return { descrever: descrever, codigo: codigo, LINGUA: LINGUA, CLASSE: CLASSE };
});
