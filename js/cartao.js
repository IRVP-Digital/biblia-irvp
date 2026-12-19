/* Cartão de versículo: desenha uma imagem (canvas) com o texto, a referência, a versão e o
   emblema oficial da IRVP, para postar nas redes. Sem bibliotecas externas.

   Regras do emblema (identidade visual da igreja): é desenhado inteiro, na proporção original
   (a imagem é quadrada, e é desenhada em quadrado), sem recolorir, recortar ou distorcer.

   A parte que não depende do navegador (quebra de linhas, ajuste do tamanho da letra, crédito da
   versão, nome do arquivo) é testada em tests/js/cartao.test.js. */
(function (raiz, fabrica) {
  var modulo = fabrica();
  if (typeof module === "object" && module.exports) module.exports = modulo;
  else raiz.BibliaCartao = modulo;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var FORMATOS = {
    feed: { id: "feed", rotulo: "Quadrado (feed)", larg: 1080, alt: 1080, topo: 110, base: 96, tamMax: 68, logo: 128 },
    // Story: o Instagram cobre a faixa de cima e a de baixo com a interface; o conteúdo fica no meio.
    story: { id: "story", rotulo: "Vertical (status/story)", larg: 1080, alt: 1920, topo: 250, base: 290, tamMax: 84, logo: 176 }
  };

  // Cores e letras do app (app.css): marinho #101b34, dourado #d6ac62, creme #f7f4ed; Georgia e fonte do sistema.
  var ESTILOS = {
    marinho: { id: "marinho", rotulo: "Marinho", fundo: "#101b34", texto: "#f7f4ed", ref: "#d6ac62", linha: "#d6ac62", suave: "#b8b3a6", nome: "#f7f4ed", moldura: false },
    creme: { id: "creme", rotulo: "Creme", fundo: "#f7f4ed", texto: "#1d2433", ref: "#735623", linha: "#d6ac62", suave: "#526075", nome: "#101b34", moldura: false },
    moldura: { id: "moldura", rotulo: "Marinho com moldura", fundo: "#101b34", texto: "#fffdf8", ref: "#d6ac62", linha: "#d6ac62", suave: "#b8b3a6", nome: "#fffdf8", moldura: true }
  };

  var SERIF = 'Georgia, Cambria, "Times New Roman", serif';
  var SANS = 'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
  var TAM_MIN = 30;
  var ENTRELINHA = 1.34;
  var LIMITE_CARACTERES = 1400;   // acima disso nem tenta: não cabe com letra legível

  /** Quebra o texto em linhas que cabem em larguraMax. medir(texto) devolve a largura. Palavra maior que a linha fica sozinha. */
  function quebrarLinhas(texto, medir, larguraMax) {
    var linhas = [];
    String(texto || "").split(/\n/).forEach(function (paragrafo) {
      var palavras = paragrafo.split(/[ \t]+/).filter(Boolean);
      var atual = "";
      palavras.forEach(function (p) {
        var tentativa = atual ? atual + " " + p : p;
        if (atual && medir(tentativa) > larguraMax) { linhas.push(atual); atual = p; }
        else atual = tentativa;
      });
      if (atual) linhas.push(atual);
    });
    return linhas;
  }

  /** Maior tamanho de letra (de tamMax a tamMin, de 2 em 2) em que o texto cabe na altura dada.
      medirPara(tamanho) devolve a função medir(texto) para esse tamanho. */
  function ajustarTexto(texto, medirPara, larguraMax, alturaMax, tamMax, tamMin, entrelinha) {
    var linhas = [];
    for (var t = tamMax; t >= tamMin; t -= 2) {
      linhas = quebrarLinhas(texto, medirPara(t), larguraMax);
      if (linhas.length * t * entrelinha <= alturaMax) return { tamanho: t, linhas: linhas, cabe: true };
    }
    return { tamanho: tamMin, linhas: linhas, cabe: false };
  }

  /** Crédito curto da versão, conforme a licença: a Bíblia Livre (CC BY 3.0 BR) exige fonte e autores;
      as demais são de domínio público. */
  function creditoDaVersao(v) {
    if (!v) return "";
    var lic = (v.licenca && v.licenca.nome) || "";
    var nome = v.nome + " (" + v.sigla + ")";
    if (/Creative Commons/i.test(lic)) {
      var autores = /Copyright ©\s*([^,]+,[^,]+? e [^,]+?),\s*http/.exec((v.licenca && v.licenca.credito) || "");
      var cc = /\(([^)]*CC BY[^)]*)\)/.exec(lic);
      // espaço sem quebra dentro da sigla da licença: "CC BY 3.0 BR" não se parte entre duas linhas
      return nome + (autores ? ", de " + autores[1].trim() : "") + ". Licença " + (cc ? cc[1] : lic).replace(/ /g, "\u00a0") + ".";
    }
    if (/dom[ií]nio p[uú]blico/i.test(lic)) return nome + ", domínio público.";
    return nome + (lic ? ". " + lic + "." : ".");
  }

  function paraArquivo(texto) {
    return String(texto || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  }

  /** "cartao-joao-3-16-feed-marinho.png" */
  function nomeDoArquivo(ref, formato, estilo) {
    return "cartao-" + (paraArquivo(ref).slice(0, 40) || "versiculo") + "-" + formato + "-" + estilo + ".png";
  }

  /** Desenha o cartão. d: { formato, estilo, texto, ref, credito, logo (imagem quadrada), dir, lang, igreja }.
      Devolve { ok, tamanho, motivo }: ok = false quando o texto não cabe com letra legível (nada é cortado). */
  function desenhar(ctx, d) {
    var f = FORMATOS[d.formato] || FORMATOS.feed;
    var e = ESTILOS[d.estilo] || ESTILOS.marinho;
    var W = f.larg, H = f.alt, story = f.id === "story";
    var margem = 100;
    var larguraTexto = W - 2 * margem;
    var texto = String(d.texto || "").replace(/\s+/g, " ").trim();

    ctx.save();
    ctx.fillStyle = e.fundo;
    ctx.fillRect(0, 0, W, H);
    if (e.moldura) {
      ctx.strokeStyle = e.linha;
      ctx.lineWidth = 4;
      ctx.strokeRect(34, 34, W - 68, H - 68);
      ctx.lineWidth = 1.5;
      ctx.strokeRect(50, 50, W - 100, H - 100);
    }
    ctx.textBaseline = "top";
    ctx.textAlign = "center";
    ctx.direction = "ltr";

    // ---- rodapé: emblema + nome da igreja, e o crédito da versão
    var medir = function (fonte) { return function (s) { ctx.font = fonte; return ctx.measureText(s).width; }; };
    var tamCredito = story ? 28 : 25;
    var linhasCredito = quebrarLinhas(d.credito || "", medir(tamCredito + "px " + SANS), larguraTexto);
    var alturaCredito = linhasCredito.length * tamCredito * 1.35;
    var logo = f.logo;
    var alturaRodape = logo + (alturaCredito ? 26 + alturaCredito : 0);
    var topoRodape = H - f.base - alturaRodape;

    var tamNome = story ? 38 : 32;
    var nomeLinhas = String(d.igreja || "Igreja Reformada\nVida e Plenitude").split("\n");
    ctx.font = "600 " + tamNome + "px " + SERIF;
    var larguraNome = Math.max.apply(null, nomeLinhas.map(function (s) { return ctx.measureText(s).width; }));
    var grupo = logo + 22 + larguraNome;
    var x0 = (W - grupo) / 2;
    if (d.logo) ctx.drawImage(d.logo, x0, topoRodape, logo, logo);   // quadrado em quadrado: sem distorcer
    ctx.fillStyle = e.nome;
    ctx.textAlign = "left";
    var alturaNome = nomeLinhas.length * tamNome * 1.25;
    nomeLinhas.forEach(function (s, i) { ctx.fillText(s, x0 + logo + 22, topoRodape + (logo - alturaNome) / 2 + i * tamNome * 1.25); });
    ctx.textAlign = "center";
    ctx.fillStyle = e.suave;
    ctx.font = tamCredito + "px " + SANS;
    linhasCredito.forEach(function (s, i) { ctx.fillText(s, W / 2, topoRodape + logo + 26 + i * tamCredito * 1.35); });

    // ---- versículo e referência
    var tamRef = story ? 46 : 40;
    var alturaRef = 34 + 4 + 34 + tamRef * 1.2;
    var areaAltura = topoRodape - 56 - f.topo;
    var ajuste = ajustarTexto(texto, function (t) { return medir(t + "px " + SERIF); }, larguraTexto, areaAltura - alturaRef, f.tamMax, TAM_MIN, ENTRELINHA);
    if (!texto || !ajuste.cabe) { ctx.restore(); return { ok: false, tamanho: ajuste.tamanho, motivo: texto ? "longo" : "vazio" }; }
    var alturaTexto = ajuste.linhas.length * ajuste.tamanho * ENTRELINHA;
    var y = f.topo + (areaAltura - (alturaTexto + alturaRef)) / 2;
    ctx.direction = d.dir === "rtl" ? "rtl" : "ltr";
    ctx.fillStyle = e.texto;
    ctx.font = ajuste.tamanho + "px " + SERIF;
    ajuste.linhas.forEach(function (s, i) { ctx.fillText(s, W / 2, y + i * ajuste.tamanho * ENTRELINHA); });
    ctx.direction = "ltr";
    y += alturaTexto + 34;
    ctx.fillStyle = e.linha;
    ctx.fillRect(W / 2 - 60, y, 120, 4);
    y += 4 + 34;
    var refTam = tamRef;
    ctx.font = "600 " + refTam + "px " + SANS;
    while (ctx.measureText(d.ref).width > larguraTexto && refTam > 24) { refTam -= 2; ctx.font = "600 " + refTam + "px " + SANS; }
    ctx.fillStyle = e.ref;
    ctx.fillText(d.ref, W / 2, y);
    ctx.restore();
    return { ok: true, tamanho: ajuste.tamanho, motivo: "" };
  }

  return {
    FORMATOS: FORMATOS, ESTILOS: ESTILOS, LIMITE_CARACTERES: LIMITE_CARACTERES, TAM_MIN: TAM_MIN,
    quebrarLinhas: quebrarLinhas, ajustarTexto: ajustarTexto, creditoDaVersao: creditoDaVersao,
    nomeDoArquivo: nomeDoArquivo, desenhar: desenhar
  };
});
