/* Os 66 livros da Bíblia: código canônico (padrão USFM), nome em português,
   abreviação, número de capítulos, testamento e apelidos (português e inglês)
   aceitos na busca de referências. */
(function (raiz, fabrica) {
  var Texto = (typeof module === "object" && module.exports) ? require("./texto.js") : raiz.BibliaTexto;
  var modulo = fabrica(Texto);
  if (typeof module === "object" && module.exports) module.exports = modulo;
  else raiz.BibliaLivros = modulo;
})(typeof self !== "undefined" ? self : this, function (Texto) {
  "use strict";

  // [código, nome, abreviação, capítulos, testamento, apelidos]
  var TABELA = [
    ["GEN", "Gênesis", "Gn", 50, "AT", ["gn", "gen", "ge", "genesis"]],
    ["EXO", "Êxodo", "Êx", 40, "AT", ["ex", "exo", "exod", "exodo", "exodus"]],
    ["LEV", "Levítico", "Lv", 27, "AT", ["lv", "lev", "le", "levitico", "leviticus"]],
    ["NUM", "Números", "Nm", 36, "AT", ["nm", "num", "nu", "numeros", "numbers"]],
    ["DEU", "Deuteronômio", "Dt", 34, "AT", ["dt", "deu", "deut", "deuteronomio", "deuteronomy"]],
    ["JOS", "Josué", "Js", 24, "AT", ["js", "jos", "josh", "josue", "joshua"]],
    ["JDG", "Juízes", "Jz", 21, "AT", ["jz", "jui", "juizes", "jdg", "judg", "judges"]],
    ["RUT", "Rute", "Rt", 4, "AT", ["rt", "rut", "rute", "ruth"]],
    ["1SA", "1 Samuel", "1Sm", 31, "AT", ["1sm", "1sa", "1sam", "1samuel"]],
    ["2SA", "2 Samuel", "2Sm", 24, "AT", ["2sm", "2sa", "2sam", "2samuel"]],
    ["1KI", "1 Reis", "1Rs", 22, "AT", ["1rs", "1re", "1reis", "1ki", "1kgs", "1kings"]],
    ["2KI", "2 Reis", "2Rs", 25, "AT", ["2rs", "2re", "2reis", "2ki", "2kgs", "2kings"]],
    ["1CH", "1 Crônicas", "1Cr", 29, "AT", ["1cr", "1cro", "1cronicas", "1ch", "1chr", "1chronicles"]],
    ["2CH", "2 Crônicas", "2Cr", 36, "AT", ["2cr", "2cro", "2cronicas", "2ch", "2chr", "2chronicles"]],
    ["EZR", "Esdras", "Ed", 10, "AT", ["ed", "esd", "esdras", "ezr", "ezra"]],
    ["NEH", "Neemias", "Ne", 13, "AT", ["ne", "nee", "neemias", "neh", "nehemiah"]],
    ["EST", "Ester", "Et", 10, "AT", ["et", "est", "ester", "esth", "esther"]],
    ["JOB", "Jó", "Jó", 42, "AT", ["job"]],
    ["PSA", "Salmos", "Sl", 150, "AT", ["sl", "sal", "salmo", "salmos", "ps", "psa", "psalm", "psalms"]],
    ["PRO", "Provérbios", "Pv", 31, "AT", ["pv", "pr", "prov", "proverbios", "pro", "proverbs"]],
    ["ECC", "Eclesiastes", "Ec", 12, "AT", ["ec", "ecl", "ecle", "eclesiastes", "ecc", "eccl", "ecclesiastes"]],
    ["SNG", "Cânticos", "Ct", 8, "AT", ["ct", "cant", "cantico", "canticos", "cantares", "canticodoscanticos", "cantaresdesalomao", "sng", "song", "songofsongs", "songofsolomon"]],
    ["ISA", "Isaías", "Is", 66, "AT", ["is", "isa", "isaias", "isaiah"]],
    ["JER", "Jeremias", "Jr", 52, "AT", ["jr", "jer", "jeremias", "jeremiah"]],
    ["LAM", "Lamentações", "Lm", 5, "AT", ["lm", "lam", "lamentacoes", "lamentations"]],
    ["EZK", "Ezequiel", "Ez", 48, "AT", ["ez", "eze", "ezeq", "ezequiel", "ezk", "ezek", "ezekiel"]],
    ["DAN", "Daniel", "Dn", 12, "AT", ["dn", "dan", "daniel"]],
    ["HOS", "Oseias", "Os", 14, "AT", ["os", "ose", "oseias", "hos", "hosea"]],
    ["JOL", "Joel", "Jl", 3, "AT", ["jl", "joel", "jol"]],
    ["AMO", "Amós", "Am", 9, "AT", ["am", "amo", "amos"]],
    ["OBA", "Obadias", "Ob", 1, "AT", ["ob", "oba", "obd", "obad", "obadias", "obadiah"]],
    ["JON", "Jonas", "Jn", 4, "AT", ["jn", "jon", "jonas", "jonah"]],
    ["MIC", "Miqueias", "Mq", 7, "AT", ["mq", "miq", "miqueias", "mic", "micah"]],
    ["NAM", "Naum", "Na", 3, "AT", ["na", "nau", "naum", "nam", "nah", "nahum"]],
    ["HAB", "Habacuque", "Hc", 3, "AT", ["hc", "hab", "habacuque", "habakkuk"]],
    ["ZEP", "Sofonias", "Sf", 3, "AT", ["sf", "sof", "sofonias", "zep", "zeph", "zephaniah"]],
    ["HAG", "Ageu", "Ag", 2, "AT", ["ag", "age", "ageu", "hag", "haggai"]],
    ["ZEC", "Zacarias", "Zc", 14, "AT", ["zc", "zac", "zacarias", "zec", "zech", "zechariah"]],
    ["MAL", "Malaquias", "Ml", 4, "AT", ["ml", "mal", "malaquias", "malachi"]],
    ["MAT", "Mateus", "Mt", 28, "NT", ["mt", "mat", "mateus", "matt", "matthew"]],
    ["MRK", "Marcos", "Mc", 16, "NT", ["mc", "mar", "marcos", "mrk", "mk", "mark"]],
    ["LUK", "Lucas", "Lc", 24, "NT", ["lc", "luc", "lucas", "luk", "lk", "luke"]],
    ["JHN", "João", "Jo", 21, "NT", ["jo", "joa", "joao", "jhn", "john"]],
    ["ACT", "Atos", "At", 28, "NT", ["at", "ato", "atos", "act", "acts"]],
    ["ROM", "Romanos", "Rm", 16, "NT", ["rm", "ro", "rom", "romanos", "romans"]],
    ["1CO", "1 Coríntios", "1Co", 16, "NT", ["1co", "1cor", "1corintios", "1corinthians"]],
    ["2CO", "2 Coríntios", "2Co", 13, "NT", ["2co", "2cor", "2corintios", "2corinthians"]],
    ["GAL", "Gálatas", "Gl", 6, "NT", ["gl", "ga", "gal", "galatas", "galatians"]],
    ["EPH", "Efésios", "Ef", 6, "NT", ["ef", "efe", "efesios", "eph", "ephesians"]],
    ["PHP", "Filipenses", "Fp", 4, "NT", ["fp", "fl", "fil", "filipenses", "php", "phil", "philippians"]],
    ["COL", "Colossenses", "Cl", 4, "NT", ["cl", "col", "colossenses", "colossians"]],
    ["1TH", "1 Tessalonicenses", "1Ts", 5, "NT", ["1ts", "1tes", "1tessalonicenses", "1th", "1thess", "1thes", "1thessalonians"]],
    ["2TH", "2 Tessalonicenses", "2Ts", 3, "NT", ["2ts", "2tes", "2tessalonicenses", "2th", "2thess", "2thes", "2thessalonians"]],
    ["1TI", "1 Timóteo", "1Tm", 6, "NT", ["1tm", "1ti", "1tim", "1timoteo", "1timothy"]],
    ["2TI", "2 Timóteo", "2Tm", 4, "NT", ["2tm", "2ti", "2tim", "2timoteo", "2timothy"]],
    ["TIT", "Tito", "Tt", 3, "NT", ["tt", "tit", "tito", "titus"]],
    ["PHM", "Filemom", "Fm", 1, "NT", ["fm", "flm", "filemom", "filemon", "phm", "phlm", "philemon"]],
    ["HEB", "Hebreus", "Hb", 13, "NT", ["hb", "heb", "hebreus", "hebrews"]],
    ["JAS", "Tiago", "Tg", 5, "NT", ["tg", "tia", "tiago", "jas", "jm", "james"]],
    ["1PE", "1 Pedro", "1Pe", 5, "NT", ["1pe", "1pd", "1ped", "1pedro", "1pet", "1peter"]],
    ["2PE", "2 Pedro", "2Pe", 3, "NT", ["2pe", "2pd", "2ped", "2pedro", "2pet", "2peter"]],
    ["1JN", "1 João", "1Jo", 5, "NT", ["1jo", "1joa", "1joao", "1jn", "1john"]],
    ["2JN", "2 João", "2Jo", 1, "NT", ["2jo", "2joa", "2joao", "2jn", "2john"]],
    ["3JN", "3 João", "3Jo", 1, "NT", ["3jo", "3joa", "3joao", "3jn", "3john"]],
    ["JUD", "Judas", "Jd", 1, "NT", ["jd", "jud", "judas", "jude"]],
    ["REV", "Apocalipse", "Ap", 22, "NT", ["ap", "apo", "apoc", "apocalipse", "rev", "re", "revelation", "revelacao"]]
  ];

  var LIVROS = TABELA.map(function (l, i) {
    return { id: l[0], nome: l[1], abrev: l[2], capitulos: l[3], testamento: l[4], indice: i };
  });

  /** Grupos de livros para filtrar a busca (do primeiro ao último livro, na ordem da Bíblia). */
  var GRUPOS = [
    { id: "pentateuco", nome: "Pentateuco", de: "GEN", ate: "DEU" },
    { id: "historicos", nome: "Livros históricos", de: "JOS", ate: "EST" },
    { id: "poeticos", nome: "Livros poéticos", de: "JOB", ate: "SNG" },
    { id: "profetas-maiores", nome: "Profetas Maiores", de: "ISA", ate: "DAN" },
    { id: "profetas-menores", nome: "Profetas Menores", de: "HOS", ate: "MAL" },
    { id: "evangelhos-atos", nome: "Evangelhos e Atos", de: "MAT", ate: "ACT" },
    { id: "cartas-paulo", nome: "Cartas de Paulo", de: "ROM", ate: "PHM" },
    { id: "cartas-gerais", nome: "Cartas Gerais", de: "HEB", ate: "JUD" },
    { id: "apocalipse", nome: "Apocalipse", de: "REV", ate: "REV" }
  ];
  var indicePorId = {};
  TABELA.forEach(function (l, i) { indicePorId[l[0]] = i; });
  GRUPOS.forEach(function (g) {
    g.livros = LIVROS.slice(indicePorId[g.de], indicePorId[g.ate] + 1).map(function (l) { return l.id; });
  });

  /** Quais livros uma escolha de "Onde" da busca cobre: "AT", "NT", "g:" + id de grupo ou "livro" (o atual).
      Devolve a lista de códigos; lista vazia = a Bíblia toda. */
  function livrosDoFiltro(onde, livroAtual) {
    if (onde === "AT" || onde === "NT") return LIVROS.filter(function (l) { return l.testamento === onde; }).map(function (l) { return l.id; });
    if (onde === "livro") return livroAtual ? [livroAtual] : [];
    var m = /^g:(.+)$/.exec(String(onde || ""));
    var grupo = m && GRUPOS.filter(function (g) { return g.id === m[1]; })[0];
    return grupo ? grupo.livros.slice() : [];
  }

  var porId = {};
  var porApelido = {};
  var conflitos = [];

  function chaveApelido(texto) {
    return Texto.normalizar(texto).replace(/[\s.ºª]/g, "");
  }

  function registrar(apelido, livro) {
    var chave = chaveApelido(apelido);
    if (!chave) return;
    if (porApelido[chave] && porApelido[chave] !== livro) {
      conflitos.push(chave + ": " + porApelido[chave].id + " x " + livro.id);
      return;
    }
    porApelido[chave] = livro;
  }

  LIVROS.forEach(function (livro, i) {
    porId[livro.id] = livro;
    registrar(livro.id, livro);
    // "Jó" sem acento viraria "jo", que é João: o livro de Jó é tratado à parte em encontrar().
    if (livro.id !== "JOB") {
      registrar(livro.nome, livro);
      registrar(livro.abrev, livro);
    }
    TABELA[i][5].forEach(function (apelido) { registrar(apelido, livro); });
  });

  /** Encontra um livro pelo nome ou abreviação digitados (com ou sem acento). */
  function encontrar(texto) {
    var bruto = String(texto || "").trim().toLowerCase().replace(/\s+/g, " ");
    if (!bruto) return null;
    // "Jó" (com acento) é o livro de Jó; "Jo" (sem acento) é João.
    if (bruto === "jó" || bruto === "jó.") return porId.JOB;
    // Números romanos separados por espaço: "I Samuel", "II Reis", "III João"
    bruto = bruto.replace(/^(iii|ii|i)(?:\s+|\.\s*)(?=\S)/, function (m, r) { return String(r.length); });
    // "1º Samuel", "1ª Coríntios"
    bruto = bruto.replace(/^([1-3])\s*[ºª°]/, "$1");
    var chave = chaveApelido(bruto);
    if (porApelido[chave]) return porApelido[chave];
    // Começo único do nome completo: "gene" -> Gênesis, "apoc" -> Apocalipse
    if (chave.length >= 3) {
      var achados = LIVROS.filter(function (l) { return chaveApelido(l.nome).indexOf(chave) === 0; });
      if (achados.length === 1) return achados[0];
    }
    return null;
  }

  return {
    LIVROS: LIVROS,
    GRUPOS: GRUPOS,
    livrosDoFiltro: livrosDoFiltro,
    porId: function (id) { return porId[id] || null; },
    encontrar: encontrar,
    conflitos: conflitos,
    totalCapitulos: LIVROS.reduce(function (s, l) { return s + l.capitulos; }, 0)
  };
});
