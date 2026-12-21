/* Busca no texto bíblico, sem diferenciar acentos nem maiúsculas.
   Sintaxe aceita na caixa de busca:
     graça fé           -> versículos com TODAS as palavras (ou QUALQUER, conforme o modo)
     "pão da vida"      -> frase exata
     salv*              -> palavras que começam com "salv"
     -lei               -> versículos SEM a palavra "lei"            */
(function (raiz, fabrica) {
  var ehNode = typeof module === "object" && module.exports;
  var Texto = ehNode ? require("./texto.js") : raiz.BibliaTexto;
  var Livros = ehNode ? require("./livros.js") : raiz.BibliaLivros;
  var modulo = fabrica(Texto, Livros);
  if (ehNode) module.exports = modulo;
  else raiz.BibliaBusca = modulo;
})(typeof self !== "undefined" ? self : this, function (Texto, Livros) {
  "use strict";

  // O que não é letra nem número separa palavras, em qualquer alfabeto (o maqaf
  // hebraico "־" também separa). Navegador antigo: latim, grego e hebraico.
  var NAO_LETRA, NAO_LETRA_NEM_ASTERISCO;
  try {
    NAO_LETRA = new RegExp("[^\\p{L}\\p{N}]+", "gu");
    NAO_LETRA_NEM_ASTERISCO = new RegExp("[^\\p{L}\\p{N}*]+", "gu");
  } catch (e) {
    NAO_LETRA = /[^a-z0-9\u0370-\u03FF\u1F00-\u1FFF\u05D0-\u05EA]+/g;
    NAO_LETRA_NEM_ASTERISCO = /[^a-z0-9*\u0370-\u03FF\u1F00-\u1FFF\u05D0-\u05EA]+/g;
  }

  /** Texto pronto para comparar: sem acento, sem pontuação, com espaços nas pontas. */
  function prepararTexto(html) {
    return " " + Texto.normalizar(Texto.removerEtiquetas(html)).replace(NAO_LETRA, " ").trim() + " ";
  }

  /** Monta (uma vez por versão) a lista de versículos já normalizados. */
  function criarIndice(versao) {
    var indice = [];
    Livros.LIVROS.forEach(function (livro) {
      var dados = versao.livros[livro.id];
      if (!dados) return;
      dados.caps.forEach(function (versos, ci) {
        versos.forEach(function (texto, vi) {
          if (texto) indice.push({ livro: livro.id, li: livro.indice, cap: ci + 1, vers: vi + 1, t: prepararTexto(texto) });
        });
      });
    });
    return indice;
  }

  /** Lê a consulta digitada. modo: "todas" | "qualquer" | "frase". */
  function analisarConsulta(texto, modo) {
    var consulta = { positivos: [], negativos: [], modo: modo || "todas" };
    var bruto = String(texto || "").trim();
    if (!bruto) return consulta;

    if (consulta.modo === "frase") {
      var frase = Texto.normalizar(bruto.replace(/"/g, "")).replace(NAO_LETRA_NEM_ASTERISCO, " ").trim();
      if (frase) consulta.positivos.push({ tipo: "frase", valor: frase.replace(/\*/g, "") });
      return consulta;
    }
    var re = /(-?)"([^"]+)"|(-?)(\S+)/g;
    var m;
    while ((m = re.exec(bruto))) {
      var negativo, termo;
      if (m[2] !== undefined) {
        negativo = m[1] === "-";
        termo = { tipo: "frase", valor: Texto.normalizar(m[2]).replace(NAO_LETRA, " ").trim() };
      } else {
        negativo = m[3] === "-";
        var palavra = Texto.normalizar(m[4]);
        var prefixo = /\*$/.test(palavra);
        palavra = palavra.replace(NAO_LETRA, " ").trim();
        if (!palavra) continue;
        if (palavra.indexOf(" ") !== -1) termo = { tipo: "frase", valor: palavra };
        else termo = { tipo: prefixo ? "prefixo" : "palavra", valor: palavra };
      }
      if (!termo.valor) continue;
      (negativo ? consulta.negativos : consulta.positivos).push(termo);
    }
    return consulta;
  }

  function contem(t, termo) {
    if (termo.tipo === "prefixo") return t.indexOf(" " + termo.valor) !== -1;
    return t.indexOf(" " + termo.valor + " ") !== -1;
  }

  /** O texto preparado (ver prepararTexto) atende à consulta? Vale para versículos e para trechos de obras. */
  function atende(t, consulta) {
    var qualquer = consulta.modo === "qualquer";
    var ok = qualquer
      ? consulta.positivos.some(function (termo) { return contem(t, termo); })
      : consulta.positivos.every(function (termo) { return contem(t, termo); });
    if (ok && consulta.negativos.length) ok = !consulta.negativos.some(function (termo) { return contem(t, termo); });
    return ok;
  }

  /** Faz a busca. opcoes.livros = lista de códigos permitidos (vazio = Bíblia toda). */
  function buscar(indice, consulta, opcoes) {
    opcoes = opcoes || {};
    var permitidos = null;
    if (opcoes.livros && opcoes.livros.length) {
      permitidos = {};
      opcoes.livros.forEach(function (id) { permitidos[id] = true; });
    }
    var resultados = [];
    var porLivro = {};
    if (!consulta.positivos.length) return { resultados: resultados, total: 0, porLivro: porLivro };

    for (var i = 0; i < indice.length; i++) {
      var item = indice[i];
      if (permitidos && !permitidos[item.livro]) continue;
      if (atende(item.t, consulta)) {
        resultados.push({ livro: item.livro, cap: item.cap, vers: item.vers });
        porLivro[item.livro] = (porLivro[item.livro] || 0) + 1;
      }
    }
    if (opcoes.ordenar !== false) ordenarPorProximidade(resultados, indice, consulta);
    return { resultados: resultados, total: resultados.length, porLivro: porLivro };
  }

  /** Com 2 ou mais palavras (modos "todas" e "qualquer"), a frase inteira vem primeiro, depois as
      palavras próximas (até 5 palavras de distância) e por fim o resto; dentro de cada grupo,
      a ordem da Bíblia. "Pai nosso" traz Mt 6.9 antes de Gn 19.31 ("meu pai... nosso pai"). */
  function ordenarPorProximidade(resultados, indice, consulta) {
    var termos = consulta.positivos.filter(function (t) { return t.tipo === "palavra"; });
    if (consulta.modo === "frase" || termos.length < 2 || termos.length !== consulta.positivos.length) return;
    var textos = {};
    indice.forEach(function (it) { textos[it.livro + "." + it.cap + "." + it.vers] = it.t; });
    var frase = " " + termos.map(function (t) { return t.valor; }).join(" ") + " ";
    resultados.forEach(function (r, i) {
      var t = textos[r.livro + "." + r.cap + "." + r.vers] || "";
      r._ordem = i;
      if (t.indexOf(frase) !== -1) { r._grupo = 0; return; }
      var palavras = t.trim().split(" ");
      var pos = termos.map(function (termo) {
        var lugares = [];
        palavras.forEach(function (p, k) { if (p === termo.valor) lugares.push(k); });
        return lugares;
      });
      if (pos.some(function (l) { return !l.length; })) { r._grupo = 2; return; }
      var melhor = Infinity;
      pos[0].forEach(function (a) {
        var min = a, max = a;
        for (var j = 1; j < pos.length; j++) {
          var perto = pos[j].reduce(function (x, y) { return Math.abs(y - a) < Math.abs(x - a) ? y : x; }, pos[j][0]);
          min = Math.min(min, perto); max = Math.max(max, perto);
        }
        melhor = Math.min(melhor, max - min);
      });
      r._grupo = melhor <= termos.length + 3 ? 1 : 2;
    });
    resultados.sort(function (a, b) { return a._grupo - b._grupo || a._ordem - b._ordem; });
    resultados.forEach(function (r) { delete r._grupo; delete r._ordem; });
  }

  // Para destacar no texto ORIGINAL (com acentos), cada letra da busca aceita as
  // suas formas acentuadas: "a" -> [aáàâãä...], "ο" -> [οόὸὀὁ...], "σ" -> [σς...].
  // A tabela é montada uma vez, a partir das próprias letras do Unicode.
  var variantes = null;
  function montarVariantes() {
    variantes = {};
    var faixas = [[0x00c0, 0x024f], [0x0370, 0x03ff], [0x1f00, 0x1fff]];
    faixas.forEach(function (f) {
      for (var c = f[0]; c <= f[1]; c++) {
        var ch = String.fromCharCode(c);
        var base = Texto.normalizar(ch);
        if (base.length === 1 && base !== ch.toLowerCase()) (variantes[base] = variantes[base] || []).push(ch);
      }
    });
    (variantes["σ"] = variantes["σ"] || []).push("ς");
  }

  function escaparRegex(ch) { return ch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }

  function padraoTermo(valor) {
    if (!variantes) montarVariantes();
    return Array.from(valor).map(function (ch) {
      if (ch === " ") return "[^\\p{L}\\p{N}]+";
      var formas = [ch].concat(variantes[ch] || []);
      var classe = formas.length > 1 ? "[" + formas.map(escaparRegex).join("") + "]" : escaparRegex(ch);
      return classe + "\\p{M}*";   // vogais, acentos e cantilação que vêm depois da letra
    }).join("");
  }

  /** Expressão para destacar no texto original os termos buscados (ou null). */
  function expressaoDestaque(consulta) {
    var partes = consulta.positivos.map(function (termo) {
      var p = padraoTermo(termo.valor);
      return termo.tipo === "prefixo" ? p + "[\\p{L}\\p{N}\\p{M}]*" : p;
    });
    if (!partes.length) return null;
    partes.sort(function (a, b) { return b.length - a.length; });
    try {
      return new RegExp("(?<![\\p{L}\\p{N}])(?:" + partes.join("|") + ")(?![\\p{L}\\p{N}])", "giu");
    } catch (e) {
      return null;   // navegador antigo sem suporte: busca funciona, só não destaca
    }
  }

  /** Destaca (com <mark>) os termos num HTML do texto bíblico, sem mexer nas etiquetas. */
  function destacar(html, expressao) {
    if (!expressao) return html;
    var dentroNota = false;
    return String(html).split(/(<[^>]+>)/).map(function (pedaco) {
      if (pedaco.charAt(0) === "<") {
        if (pedaco === "<f>") dentroNota = true;
        else if (pedaco === "</f>") dentroNota = false;
        return pedaco;
      }
      if (dentroNota || !pedaco) return pedaco;
      expressao.lastIndex = 0;
      return pedaco.replace(expressao, "<mark>$&</mark>");
    }).join("");
  }

  // ---- Busca nas obras (Calvino, confissões, Institutas): o texto vem em HTML pequeno e seguro
  /** Trechos de texto puro de um HTML de obra: um por parágrafo, item de lista, título ou linha de tabela. */
  function paragrafosDoHtml(html) {
    return String(html || "")
      .replace(/<p class="aviso-doutrina"[^>]*>.*?<\/p>/g, "")          // caixa "Atenção" da IRVP: não é texto da obra
      .replace(/<button[^>]*class="prova"[^>]*>\d+<\/button>/g, "")      // número da nota de prova
      .split(/<\/?(?:p|li|h[1-6]|tr|ul|ol|table|div|blockquote)\b[^>]*>|<br\s*\/?>/i)
      .map(function (pedaco) {
        return pedaco.replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
          .replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/\s+/g, " ").trim();
      })
      .filter(function (t) { return t.length > 2; });
  }

  /** Procura a consulta nos trechos [{texto, ...}]. Devolve os que atendem (com o texto puro). Em lotes:
      processa `lote` trechos e devolve o ponto onde parou, para quem chama dar um respiro ao navegador. */
  function buscarTrechos(trechos, consulta, de, lote) {
    var achados = [];
    var fim = Math.min(trechos.length, de + (lote || 500));
    for (var i = de; i < fim; i++) {
      if (atende(prepararTexto(trechos[i].texto), consulta)) achados.push(trechos[i]);
    }
    return { achados: achados, proximo: fim, acabou: fim >= trechos.length };
  }

  /** Um pedaço do texto em volta da primeira palavra encontrada (texto puro; quem usa escapa e destaca). */
  function recorte(texto, expressao, largura) {
    largura = largura || 110;
    if (texto.length <= largura * 2) return texto;
    var inicio = 0;
    if (expressao) {
      expressao.lastIndex = 0;
      var m = expressao.exec(texto);
      if (m) inicio = Math.max(0, m.index - largura);
    }
    var fim = Math.min(texto.length, inicio + largura * 2);
    var cortado = texto.slice(inicio, fim);
    if (inicio > 0) cortado = "…" + cortado.replace(/^\S*\s/, "");
    if (fim < texto.length) cortado = cortado.replace(/\s\S*$/, "") + "…";
    return cortado;
  }

  // ---- Busca nas anotações (texto, referência e #etiquetas) ----
  var ETIQUETA = (function () {
    try { return /(^|[\s(])#([\p{L}\p{N}][\p{L}\p{N}_-]*)/gu; }
    catch (e) { return /(^|[\s(])#([A-Za-z0-9\u00C0-\u024F][A-Za-z0-9\u00C0-\u024F_-]*)/g; }
  })();

  /** As #etiquetas escritas numa nota, como foram escritas, sem repetir (comparando sem acento e sem maiúsculas). */
  function etiquetasDe(texto) {
    var vistas = {}, lista = [], m;
    ETIQUETA.lastIndex = 0;
    while ((m = ETIQUETA.exec(String(texto || "")))) {
      var chave = Texto.normalizar(m[2]);
      if (!vistas[chave]) { vistas[chave] = true; lista.push(m[2]); }
    }
    return lista;
  }

  /** Etiquetas de um conjunto de notas, as mais usadas primeiro: [{etiqueta, n}]. */
  function etiquetasDasNotas(notas) {
    var por = {};
    notas.forEach(function (n) {
      etiquetasDe(n.texto).forEach(function (e) {
        var k = Texto.normalizar(e);
        if (!por[k]) por[k] = { etiqueta: e, n: 0 };
        por[k].n++;
      });
    });
    return Object.keys(por).map(function (k) { return por[k]; }).sort(function (a, b) {
      return b.n - a.n || Texto.normalizar(a.etiqueta).localeCompare(Texto.normalizar(b.etiqueta));
    });
  }

  /** Filtra as notas ({chave, texto, ...}) pelo que foi digitado: palavras (no começo, sem acento), "frase",
      -exclusão, referência ("Jo 3.16", "João 3", "Rm 8") e #etiqueta (todas as pedidas). `referencias(chave)`
      devolve os textos da referência (ex.: "Jo 3.16 João 3.16 JHN.3.16"). Sem nada digitado, devolve todas. */
  function filtrarNotas(notas, digitado, referencias) {
    var tags = [];
    var resto = String(digitado || "").replace(/(^|\s)#(\S+)/g, function (_, antes, e) { tags.push(Texto.normalizar(e)); return antes; });
    var consulta = analisarConsulta(resto, "todas");
    consulta.positivos.forEach(function (termo) { if (termo.tipo === "palavra") termo.tipo = "prefixo"; });
    if (!tags.length && !consulta.positivos.length && !consulta.negativos.length) return notas.slice();
    return notas.filter(function (n) {
      if (tags.length) {
        var dela = etiquetasDe(n.texto).map(function (e) { return Texto.normalizar(e); });
        if (!tags.every(function (tg) { return dela.some(function (d) { return d.indexOf(tg) === 0; }); })) return false;
      }
      if (!consulta.positivos.length && !consulta.negativos.length) return true;
      return atende(prepararTexto(n.texto + " " + (referencias ? referencias(n.chave) : n.chave)), consulta);
    });
  }

  return {
    etiquetasDe: etiquetasDe,
    etiquetasDasNotas: etiquetasDasNotas,
    filtrarNotas: filtrarNotas,
    atende: atende,
    paragrafosDoHtml: paragrafosDoHtml,
    buscarTrechos: buscarTrechos,
    recorte: recorte,
    prepararTexto: prepararTexto,
    criarIndice: criarIndice,
    analisarConsulta: analisarConsulta,
    buscar: buscar,
    expressaoDestaque: expressaoDestaque,
    destacar: destacar
  };
});
