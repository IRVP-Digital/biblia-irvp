/* Leitura e escrita de referências bíblicas em português.
   Aceita: "Jo 3.16", "João 3:16-18", "1 Co 13", "1Co 13.4-7", "Rm 8.28,31",
   "Gn 1.1-2.3", "Sl 23", "Jd 3" (livro de um capítulo), "Jo 3,16" (estilo com vírgula),
   várias referências separadas por ";". */
(function (raiz, fabrica) {
  var Livros = (typeof module === "object" && module.exports) ? require("./livros.js") : raiz.BibliaLivros;
  var modulo = fabrica(Livros);
  if (typeof module === "object" && module.exports) module.exports = modulo;
  else raiz.BibliaReferencias = modulo;
})(typeof self !== "undefined" ? self : this, function (Livros) {
  "use strict";

  var RE_REFERENCIA = /^\s*([1-3]\s*[ºª°]?\s*|(?:iii|ii|i)(?:\s+|\.\s*))?([^\d]*[A-Za-zÀ-ÿ])\.?\s*(\d[\s\S]*)?$/i;

  function erro(mensagem) { return { erro: mensagem }; }

  /** Analisa a parte numérica ("3.16-18") de uma referência. */
  function analisarNumeros(livro, resto) {
    var r = String(resto || "").replace(/\s+/g, "").replace(/[–—]/g, "-").replace(/[a-z]+(?=[-,]|$)/gi, "");
    var m;
    var ref = { livro: livro.id, cap: 1 };

    if (!r) return ref;

    // Livro de um só capítulo: "Jd 3" e "Jd 3-5" são versículos.
    if (livro.capitulos === 1 && (m = r.match(/^(\d+)(?:-(\d+))?$/)) && !/^1[:.]/.test(r)) {
      ref.vers = +m[1];
      if (m[2]) ref.versFim = +m[2];
      return validar(livro, ref);
    }
    if ((m = r.match(/^(\d+)$/))) { ref.cap = +m[1]; return validar(livro, ref); }
    if ((m = r.match(/^(\d+)-(\d+)$/))) { ref.cap = +m[1]; ref.capFim = +m[2]; return validar(livro, ref); }

    // Separador capítulo/versículo: ":" ou "."; vírgula só se não houver ":" nem "."
    var sep = /[:.]/.test(r) ? "[:.]" : ",";
    var reCapVers = new RegExp("^(\\d+)" + sep + "(\\d+)$");
    var reFaixa = new RegExp("^(\\d+)" + sep + "(\\d+)-(\\d+)$");
    var reEntreCaps = new RegExp("^(\\d+)" + sep + "(\\d+)-(\\d+)" + sep + "(\\d+)$");

    if ((m = r.match(reCapVers))) { ref.cap = +m[1]; ref.vers = +m[2]; return validar(livro, ref); }
    if ((m = r.match(reFaixa))) { ref.cap = +m[1]; ref.vers = +m[2]; ref.versFim = +m[3]; return validar(livro, ref); }
    if ((m = r.match(reEntreCaps))) {
      ref.cap = +m[1]; ref.vers = +m[2]; ref.capFim = +m[3]; ref.versFim = +m[4];
      return validar(livro, ref);
    }
    // Lista no mesmo capítulo: "8.28,31" ou "8:28-30,35"
    if (sep !== "," && (m = r.match(/^(\d+)[:.](\d+(?:-\d+)?(?:,\d+(?:-\d+)?)+)$/))) {
      ref.cap = +m[1];
      ref.lista = m[2].split(",").map(function (parte) {
        var p = parte.split("-");
        return [+p[0], +(p[1] || p[0])];
      });
      ref.vers = ref.lista[0][0];
      return validar(livro, ref);
    }
    return erro("Não entendi os números da referência: " + resto);
  }

  function validar(livro, ref) {
    if (ref.cap < 1 || ref.cap > livro.capitulos) {
      return erro(livro.nome + " tem " + livro.capitulos + (livro.capitulos === 1 ? " capítulo." : " capítulos."));
    }
    if (ref.capFim !== undefined && (ref.capFim < ref.cap || ref.capFim > livro.capitulos)) {
      return erro("Intervalo de capítulos inválido em " + livro.nome + ".");
    }
    if (ref.vers !== undefined && ref.vers < 1) return erro("O versículo precisa ser 1 ou maior.");
    if (ref.versFim !== undefined && ref.capFim === undefined && ref.versFim < ref.vers) {
      return erro("O versículo final vem antes do inicial.");
    }
    return ref;
  }

  /** Analisa UMA referência. Devolve {livro, cap, vers?, versFim?, capFim?, lista?} ou {erro}. */
  function analisar(texto) {
    var m = String(texto || "").match(RE_REFERENCIA);
    if (!m) return erro("Digite o livro e o capítulo, por exemplo: Jo 3.16");
    var prefixo = (m[1] || "").trim().toLowerCase().replace(/[.\sºª°]/g, "");
    if (prefixo === "i" || prefixo === "ii" || prefixo === "iii") prefixo = String(prefixo.length);
    var nome = (prefixo ? prefixo + " " : "") + m[2].trim();
    var livro = Livros.encontrar(nome);
    if (!livro) return erro("Não encontrei o livro \"" + m[2].trim() + "\".");
    return analisarNumeros(livro, m[3]);
  }

  /** Analisa várias referências separadas por ";". */
  function analisarVarias(texto) {
    return String(texto || "").split(";").map(function (p) { return p.trim(); })
      .filter(Boolean).map(analisar);
  }

  /** Escreve a referência. estilo "longo" = "João 3:16-18"; "curto" = "Jo 3.16-18". */
  function formatar(ref, estilo) {
    var livro = Livros.porId(ref.livro);
    if (!livro) return "";
    var curto = estilo === "curto";
    var nome = curto ? livro.abrev : livro.nome;
    var sep = curto ? "." : ":";
    var s = nome + " " + ref.cap;
    if (ref.lista) {
      return s + sep + ref.lista.map(function (f) { return f[0] === f[1] ? f[0] : f[0] + "-" + f[1]; }).join(",");
    }
    if (ref.vers !== undefined) {
      s += sep + ref.vers;
      if (ref.capFim !== undefined && ref.capFim !== ref.cap) s += "-" + ref.capFim + sep + ref.versFim;
      else if (ref.versFim !== undefined && ref.versFim !== ref.vers) s += "-" + ref.versFim;
    } else if (ref.capFim !== undefined && ref.capFim !== ref.cap) {
      s += "-" + ref.capFim;
    }
    return s;
  }

  /** Junta números de versículos em faixas: [16,17,18,20] -> [[16,18],[20,20]]. */
  function agruparVersiculos(numeros) {
    var ordenados = numeros.slice().sort(function (a, b) { return a - b; });
    var faixas = [];
    ordenados.forEach(function (n) {
      var ultima = faixas[faixas.length - 1];
      if (ultima && n === ultima[1] + 1) ultima[1] = n;
      else if (!ultima || n !== ultima[1]) faixas.push([n, n]);
    });
    return faixas;
  }

  /** Versículos de destaque de uma referência analisada. Devolve {alvo, fim}: `alvo` é a lista
      de números no capítulo inicial; `fim` ({cap, vers}) só existe quando a referência passa
      para outro capítulo ("Jo 3.35-4.2"): a tela mostra um capítulo por vez, então o alvo vai
      do início até o fim do capítulo e `fim` diz onde o intervalo realmente acaba. */
  function alvoDeReferencia(ref) {
    var alvo = [], fim = null, v;
    if (ref.lista) {
      ref.lista.forEach(function (f) { for (v = f[0]; v <= f[1] && v < f[0] + 200; v++) alvo.push(v); });
    } else if (ref.vers) {
      if (ref.capFim !== undefined && ref.capFim !== ref.cap && ref.versFim) {
        for (v = ref.vers; v < ref.vers + 200; v++) alvo.push(v);
        fim = { cap: ref.capFim, vers: ref.versFim };
      } else {
        for (v = ref.vers; v <= (ref.versFim || ref.vers) && v < ref.vers + 200; v++) alvo.push(v);
      }
    }
    return { alvo: alvo, fim: fim };
  }

  /** Parte do endereço (depois de #/LIVRO/CAP/): "16", "16-18", "16,18", "16-18,20" ou "35-4.2". */
  function alvoParaHash(alvo, fim) {
    if (!alvo || !alvo.length) return "";
    if (fim) return alvo[0] + "-" + fim.cap + "." + fim.vers;
    return agruparVersiculos(alvo).map(function (f) { return f[0] === f[1] ? String(f[0]) : f[0] + "-" + f[1]; }).join(",");
  }

  function alvoDeHash(texto) {
    var t = String(texto || ""), m = t.match(/^(\d+)-(\d+)\.(\d+)$/);
    if (m) return alvoDeReferencia({ vers: +m[1], cap: 0, capFim: +m[2], versFim: +m[3] });
    var lista = [];
    t.split(",").forEach(function (parte) {
      var f = parte.split("-"), ini = parseInt(f[0], 10), fimV = parseInt(f[1] || f[0], 10);
      if (ini > 0) for (var v = ini; v <= Math.max(ini, fimV) && v < ini + 200; v++) lista.push(v);
    });
    return { alvo: lista, fim: null };
  }

  /** Chave única de um versículo, igual para todas as versões: "JHN.3.16". */
  function chave(livro, cap, vers) { return livro + "." + cap + "." + vers; }

  function deChave(texto) {
    var p = String(texto || "").split(".");
    return { livro: p[0], cap: +p[1], vers: +p[2] };
  }

  /** Estudos do Acervo da Palavra que tratam do capítulo. indice: { base, estudos: [{t, d, u, p: [[livro, cap, v1, v2], ...]}] }
      (data/estudos-irvp.js). "alvo": versículos em destaque; o estudo que trata de algum deles vem primeiro e leva trataAlvo.
      Devolve [{ titulo, data, url, faixas: [[v1, v2]], trataAlvo }]. */
  function estudosDaPassagem(indice, livro, cap, alvo) {
    var achados = [];
    ((indice && indice.estudos) || []).forEach(function (e) {
      var faixas = (e.p || []).filter(function (f) { return f[0] === livro && f[1] === cap; }).map(function (f) { return [f[2], f[3]]; });
      if (!faixas.length) return;
      var trata = (alvo || []).some(function (v) { return faixas.some(function (f) { return v >= f[0] && v <= f[1]; }); });
      achados.push({ titulo: e.t, data: e.d, url: (indice.base || "") + e.u, faixas: faixas, trataAlvo: trata });
    });
    return achados.filter(function (x) { return x.trataAlvo; }).concat(achados.filter(function (x) { return !x.trataAlvo; }));
  }

  return {
    estudosDaPassagem: estudosDaPassagem,
    analisar: analisar,
    analisarVarias: analisarVarias,
    formatar: formatar,
    agruparVersiculos: agruparVersiculos,
    alvoDeReferencia: alvoDeReferencia,
    alvoParaHash: alvoParaHash,
    alvoDeHash: alvoDeHash,
    chave: chave,
    deChave: deChave
  };
});
