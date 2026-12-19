/* Planos de leitura bíblica: M'Cheyne (calendário de 1842, domínio público) e "Bíblia em 1 ano"
   (ordem canônica, repartida pela contagem de versículos). Sem dependências do navegador:
   funciona também no Node, para os testes. Os dados vêm de planos-dados.js (gerado por
   ferramentas/gerar_planos.py).

   Uma leitura é um texto curto: "GEN 9-10" (capítulos), "PSA 40;41" (lista), "EXO 12:22-51"
   (versículos) ou "EXO 11:1-12:21" (de um capítulo a outro). Um dia tem uma lista de leituras. */
(function (raiz, fabrica) {
  var Dados = (typeof module === "object" && module.exports) ? require("./planos-dados.js") : raiz.BibliaPlanosDados;
  var Livros = (typeof module === "object" && module.exports) ? require("./livros.js") : raiz.BibliaLivros;
  var modulo = fabrica(Dados, Livros);
  if (typeof module === "object" && module.exports) module.exports = modulo;
  else raiz.BibliaPlanos = modulo;
})(typeof self !== "undefined" ? self : this, function (Dados, Livros) {
  "use strict";

  var DIAS = 365;
  var PLANOS = [
    { id: "mcheyne", nome: "M'Cheyne", dias: DIAS,
      descricao: "Quatro leituras por dia, do calendário de Robert Murray M'Cheyne (1842): o Antigo Testamento uma vez, e os Salmos e o Novo Testamento duas vezes." },
    { id: "biblia1ano", nome: "Bíblia em 1 ano", dias: DIAS,
      descricao: "A Bíblia toda em ordem, de Gênesis a Apocalipse, repartida em 365 dias com quantidade parecida de versículos por dia." }
  ];

  function plano(id) { return PLANOS.filter(function (p) { return p.id === id; })[0] || null; }

  // ---- Bíblia em 1 ano ----
  /** Reparte os capítulos (na ordem das chaves) em `dias` dias, cortando só entre capítulos, no ponto mais
      perto de (total de versículos x dia / dias). Todo dia tem ao menos um capítulo. Devolve, para cada dia,
      uma lista de leituras (uma por livro, ex.: ["GEN 1-3"], ["GEN 50","EXO 1-2"]). */
  function repartir(versiculos, dias) {
    var caps = [];
    Object.keys(versiculos).forEach(function (livro) {
      versiculos[livro].forEach(function (n, i) { caps.push({ livro: livro, cap: i + 1, n: n }); });
    });
    var acumulado = [0];
    caps.forEach(function (c, i) { acumulado.push(acumulado[i] + c.n); });
    var total = acumulado[caps.length];
    var resultado = [], inicio = 0;
    for (var d = 1; d <= dias; d++) {
      var fim;
      if (d === dias) fim = caps.length;
      else {
        var alvo = total * d / dias;
        var maximo = caps.length - (dias - d);   // deixa ao menos um capítulo para cada dia que falta
        fim = inicio + 1;
        for (var k = inicio + 1; k <= maximo; k++) {
          if (Math.abs(acumulado[k] - alvo) <= Math.abs(acumulado[fim] - alvo)) fim = k;
          if (acumulado[k] > alvo) break;
        }
      }
      var partes = [];
      for (var i = inicio; i < fim; i++) {
        var c = caps[i], ultima = partes[partes.length - 1];
        if (ultima && ultima.livro === c.livro) ultima.ate = c.cap;
        else partes.push({ livro: c.livro, de: c.cap, ate: c.cap });
      }
      resultado.push(partes.map(function (p) { return p.livro + " " + p.de + (p.ate > p.de ? "-" + p.ate : ""); }));
      inicio = fim;
    }
    return resultado;
  }

  var biblia1ano = null;
  function tabela(id) {
    if (id === "mcheyne") return Dados.MCHEYNE;
    if (id === "biblia1ano") return biblia1ano || (biblia1ano = repartir(Dados.VERSICULOS, DIAS));
    return null;
  }

  /** Leituras do dia (1 a 365) do plano, ou [] se o dia não existe. */
  function leiturasDoDia(id, dia) {
    var t = tabela(id);
    return t && dia >= 1 && dia <= t.length ? t[dia - 1].slice() : [];
  }

  // ---- Leitura -> trechos ----
  /** "EXO 11:1-12:21" -> [{livro, cap, de, ate}] (de/ate = versículos; 0 = capítulo inteiro). */
  function trechos(leitura) {
    var m = /^([0-9A-Z]{3}) (.+)$/.exec(String(leitura));
    if (!m || !Livros.porId(m[1])) return [];
    var saida = [];
    m[2].split(";").forEach(function (peca) {
      var p = /^(\d+)(?::(\d+))?(?:-(\d+)(?::(\d+))?)?$/.exec(peca.trim());
      if (!p) return;
      var a = +p[1], va = p[2] ? +p[2] : 0;
      var cap, final;
      if (!va) {                                   // "9" ou "9-10": capítulos inteiros
        final = p[3] ? +p[3] : a;
        for (cap = a; cap <= final; cap++) saida.push({ livro: m[1], cap: cap, de: 0, ate: 0 });
      } else if (p[4]) {                           // "11:1-12:21": de um capítulo a outro
        var b = +p[3], vb = +p[4];
        saida.push({ livro: m[1], cap: a, de: va, ate: 0 });
        for (cap = a + 1; cap < b; cap++) saida.push({ livro: m[1], cap: cap, de: 0, ate: 0 });
        saida.push({ livro: m[1], cap: b, de: 1, ate: vb });
      } else {                                     // "12:22-51" ou "12:22"
        saida.push({ livro: m[1], cap: a, de: va, ate: p[3] ? +p[3] : va });
      }
    });
    return saida;
  }

  /** Texto para mostrar: "GEN 9-10" -> "Gn 9-10"; "PSA 40;41" -> "Sl 40, 41"; "EXO 12:22-51" -> "Êx 12.22-51". */
  function rotulo(leitura) {
    var m = /^([0-9A-Z]{3}) (.+)$/.exec(String(leitura));
    var livro = m && Livros.porId(m[1]);
    if (!livro) return String(leitura);
    return livro.abrev + " " + m[2].replace(/;/g, ", ").replace(/:/g, ".");
  }

  /** O endereço (hash do app) do trecho: "#/EXO/12/22-51"; capítulo inteiro: "#/GEN/9". `ultimo`: quantos
      versículos tem o capítulo (usado quando o trecho vai até o fim dele). */
  function enderecoDoTrecho(t, ultimo) {
    var fim = t.ate || ultimo || t.de;
    return "#/" + t.livro + "/" + t.cap + (t.de ? "/" + (fim > t.de ? t.de + "-" + fim : t.de) : "");
  }

  // ---- Datas e progresso ----
  function paraDias(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso));
    return m ? Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000) : NaN;
  }
  /** Dia do plano (1 em diante) numa data, contando o dia de início como 1. Antes do início, 1. */
  function diaNaData(inicio, hoje) {
    var d = paraDias(hoje) - paraDias(inicio) + 1;
    return isNaN(d) || d < 1 ? 1 : d;
  }

  var CHAVE_LIDO = /^(\d{1,3})\.(\d)$/;
  /** Quantas leituras do plano já foram lidas e quantos dias estão completos. `lidos`: ["12.0", "12.1"]. */
  function progresso(id, lidos) {
    var t = tabela(id);
    var certos = {};
    (lidos || []).forEach(function (k) {
      var m = CHAVE_LIDO.exec(k);
      if (m && t[+m[1] - 1] && +m[2] < t[+m[1] - 1].length) certos[k] = true;
    });
    var total = 0, feitas = Object.keys(certos).length, diasCompletos = 0, primeiroPendente = 0;
    t.forEach(function (leituras, i) {
      total += leituras.length;
      var tudo = leituras.every(function (_, j) { return certos[(i + 1) + "." + j]; });
      if (tudo) diasCompletos++;
      else if (!primeiroPendente) primeiroPendente = i + 1;
    });
    return { leituras: feitas, total: total, diasCompletos: diasCompletos, dias: t.length,
      primeiroPendente: primeiroPendente, percentual: total ? Math.round(feitas * 100 / total) : 0 };
  }

  return {
    DIAS: DIAS, PLANOS: PLANOS, plano: plano, repartir: repartir, leiturasDoDia: leiturasDoDia,
    trechos: trechos, rotulo: rotulo, enderecoDoTrecho: enderecoDoTrecho,
    diaNaData: diaNaData, progresso: progresso, CHAVE_LIDO: CHAVE_LIDO
  };
});
