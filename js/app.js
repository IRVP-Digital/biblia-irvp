/* Tela principal do app: leitura, navegação, comparação, seleção, busca e painéis. */
(function () {
  "use strict";

  var Texto = window.BibliaTexto;
  var Morfologia = window.BibliaMorfologia;
  var Livros = window.BibliaLivros;
  var Refs = window.BibliaReferencias;
  var Busca = window.BibliaBusca;
  var Planos = window.BibliaPlanos;
  var Biblia = window.Biblia;
  var Arm = window.BibliaArmazenamento.criar();
  var GERAL = window.BibliaArmazenamento.GERAL;                       // caderno "Notas gerais"
  var NOME_GERAL = window.BibliaArmazenamento.NOME_GERAL;
  var TAMANHO_NOME_CADERNO = window.BibliaArmazenamento.TAMANHO_NOME;   // vale também para o nome das listas
  var LIMITE_LISTA = window.BibliaArmazenamento.LIMITE_LISTA;           // versículos por lista

  var APP = { nome: "Bíblia IRVP", igreja: "Igreja Reformada Vida e Plenitude", versao: "0.22.31" };
  var PADRAO = {
    versao: "blivre", comparar: "", maisComparar: [], tema: "creme", fonte: 19,
    leituraSimples: false, dicaSimples: false,
    notasRodape: true, letrasVermelhas: true, cantilacao: false, paragrafos: false, ultimo: "GEN.1",
    // Como os versículos são copiados (Ajustes > Cópia de versículos)
    copiaNumeros: true, copiaParagrafo: false, copiaRefAntes: false, copiaAspas: false,
    // Strong: palavras clicáveis (nas versões com os números), números visíveis, dica já mostrada
    strong: true, strongNumeros: false, dicaStrong: false,
    // Painel "Original": mostra cada palavra em bloco com transliteração e glosa (interlinear)
    interlinear: false,
    // Lembrete de cópia de segurança das anotações (Ajustes > Anotações)
    lembreteCopia: true,
    // Cadernos de anotações: o último usado no editor e o filtro da lista em Anotações ("" = todos)
    cadernoAtual: "geral", filtroCaderno: "",
    // Listas de versículos: a última lista usada e a leitura em sequência ({ lista, indice } ou null)
    listaAtual: "", roteiro: null,
    // Obras de estudo: onde parou ({ obra, secao, titulo } ou null)
    estudo: null,
    // Plano de leitura em exibição (Leitura > Plano) e aba aberta do painel Leitura
    planoAtual: "mcheyne", abaLeitura: "plano"
  };
  var LEXICO_DA_LETRA = { G: "grego", H: "hebraico" };
  // Sinais de cantilação do hebraico (acentos de leitura): podem ser ocultados nos Ajustes.
  var CANTILACAO = /[\u0591-\u05AF]/g;
  var IDIOMAS = { pt: "Português", en: "Inglês", es: "Espanhol", grc: "Grego (original)", hbo: "Hebraico (original)" };
  function nomeIdioma(codigo) { return IDIOMAS[String(codigo).split("-")[0]] || codigo; }
  function atributoDir(versao) { return versao && versao.direcao === "rtl" ? ' dir="rtl"' : ""; }
  var prefs = Arm.obterPreferencias(PADRAO);
  // Primeiro uso (nenhuma preferência guardada com a escolha das palavras clicáveis): começa em "Leitura simples",
  // sem o pontilhado do dicionário. Quem já usa o app guardou "strong" e mantém o que escolheu.
  if (!("strong" in Arm.obterPreferencias({}))) { prefs.strong = false; prefs.leituraSimples = true; }
  var estado = {
    livro: "GEN", cap: 1, alvo: [], selecao: [], indices: {},
    expressaoBusca: null, ultimaBusca: null, instalar: null, painel: null,
    escolha: null,        // caixa "Adicionar à lista" aberta: { chaves, depois, foco }
    conjuntos: {}         // versículos dos botões "Adicionar todos a uma lista" (busca e Strong)
  };

  var el = {};
  function $(sel) { return document.querySelector(sel); }
  var esc = Texto.escaparHtml;

  // ------------------------------------------------------------------ utilidades
  var temporizadorAviso = null;
  /** Mostra um aviso curto. "acao" (opcional), { rotulo, fazer }, vira um botão dentro do aviso. */
  function aviso(mensagem, tempo, acao) {
    var esconder = function () { el.aviso.classList.remove("visivel", "com-acao"); };
    el.aviso.textContent = mensagem;
    el.aviso.classList.toggle("com-acao", !!acao);
    if (acao) {
      var botao = document.createElement("button");
      botao.type = "button";
      botao.className = "acao-aviso";
      botao.textContent = acao.rotulo;
      botao.addEventListener("click", function () { clearTimeout(temporizadorAviso); esconder(); acao.fazer(); });
      el.aviso.appendChild(document.createTextNode(" "));
      el.aviso.appendChild(botao);
    }
    posicionarAviso();
    el.aviso.classList.add("visivel");
    clearTimeout(temporizadorAviso);
    temporizadorAviso = setTimeout(esconder, tempo || 3500);
  }

  /** O aviso fica acima da barra de ações (quando há versículo selecionado), nunca sobre os botões. */
  function posicionarAviso() {
    var barra = el.barraSelecao;
    el.aviso.style.bottom = barra && !barra.hidden ? Math.ceil(barra.getBoundingClientRect().height + 24) + "px" : "";
  }

  function salvarPrefs() { Arm.salvarPreferencias(prefs); }

  function ehCelular() { return window.matchMedia("(max-width: 899px)").matches; }

  function versaoAtual() { return Biblia.versoes[prefs.versao] || null; }
  function versaoComparada() { return prefs.comparar ? Biblia.versoes[prefs.comparar] || null : null; }
  var MAX_COMPARADAS = 3;   // além da versão em leitura: até 4 colunas lado a lado
  /** Ids das versões comparadas, na ordem, sem repetir nem repetir a versão em leitura. */
  function idsComparados() {
    var ids = [];
    [prefs.comparar].concat(prefs.maisComparar || []).forEach(function (id) {
      if (id && id !== prefs.versao && ids.indexOf(id) === -1 && ids.length < MAX_COMPARADAS) ids.push(id);
    });
    return ids;
  }
  /** Arruma prefs.comparar e prefs.maisComparar (sem repetição, sem a versão em leitura, sem buracos). */
  function limparComparadas() {
    var ids = idsComparados();
    prefs.comparar = ids[0] || "";
    prefs.maisComparar = ids.slice(1);
  }
  /** As versões comparadas já carregadas (a 1.ª é a de versaoComparada()). */
  function versoesComparadas() {
    return idsComparados().map(function (id) { return Biblia.versoes[id]; }).filter(Boolean);
  }
  /** A versão da coluna tocada na comparação (a 1.ª coluna é a versão em leitura). */
  function versaoDaColuna(col) {
    var linha = col && col.parentNode;
    if (!linha) return versaoAtual();
    var indice = [].indexOf.call(linha.children, col);
    var todas = [versaoAtual()].concat(versoesComparadas());
    return indice > 0 && todas[indice] ? todas[indice] : versaoAtual();
  }

  function textoVerso(versao, livro, cap, vers) {
    var dados = versao && versao.livros[livro];
    var versos = dados && dados.caps[cap - 1];
    return versos ? versos[vers - 1] || "" : "";
  }

  /** O texto como aparece na tela: no hebraico, sem os sinais de cantilação, se o leitor preferir. */
  function textoExibido(versao, livro, cap, vers) {
    var t = textoVerso(versao, livro, cap, vers);
    return versao && versao.idioma === "hbo" && !prefs.cantilacao ? t.replace(CANTILACAO, "") : t;
  }

  /** Letra dos números de Strong no livro: H (hebraico) no Antigo Testamento, G (grego) no Novo. */
  function letraStrong(livro) {
    var l = Livros.porId(livro);
    return l && l.testamento === "AT" ? "H" : "G";
  }

  /** Texto do versículo pronto para a tela: com as palavras clicáveis (Strong), se a versão
      tiver os números e o leitor quiser; senão, só as palavras. */
  function textoNaTela(versao, livro, cap, vers) {
    var t = textoExibido(versao, livro, cap, vers);
    return versao && versao.strong && prefs.strong
      ? Texto.strongParaHtml(t, letraStrong(livro), prefs.strongNumeros)
      : Texto.removerStrong(t);
  }

  /** O versículo está "dentro" de uma ponte (ex.: 19 em "18-19")? Devolve o número inicial ou 0. */
  function inicioDaPonte(versao, livro, cap, vers) {
    if (!versao || !versao.pontes) return 0;
    for (var v = vers - 1; v >= 1 && v >= vers - 5; v--) {
      var faixa = versao.pontes[Refs.chave(livro, cap, v)];
      if (faixa && +faixa.split("-")[1] >= vers) return v;
    }
    return 0;
  }

  function copiarTexto(texto) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(texto);
    return new Promise(function (ok, falha) {
      var area = document.createElement("textarea");
      area.value = texto;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      try { if (document.execCommand("copy")) ok(); else falha(new Error("cópia recusada")); }
      catch (e) { falha(e); }
      area.remove();
    });
  }

  function baixarArquivo(nome, conteudo, tipo) {
    var blob = new Blob([conteudo], { type: tipo || "application/json" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = nome;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  function dataCurta(iso) {
    try { return new Date(iso).toLocaleDateString("pt-BR"); } catch (e) { return ""; }
  }

  /** Data de hoje no relógio do aparelho, "AAAA-MM-DD" (para nomes de arquivo). */
  function hojeLocal() {
    var d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }

  // ------------------------------------------------------------------ aparência
  /** Temas de cor (Ajustes > Aparência). "auto" segue o aparelho: Creme de dia, Marinho à noite.
   *  barra = cor da barra do navegador no celular; as outras cores só desenham a amostra do cartão. */
  var TEMAS = [
    { id: "auto", nome: "Automático", nota: "segue o aparelho", grupo: "" },
    { id: "claro", nome: "Claro", nota: "branco", grupo: "Claros", fundo: "#ffffff", texto: "#111827", destaque: "#d6ac62", barra: "#101b34" },
    { id: "creme", nome: "Creme", nota: "padrão IRVP", grupo: "Claros", fundo: "#fffdf8", texto: "#1d2433", destaque: "#d6ac62", barra: "#101b34" },
    { id: "sepia", nome: "Sépia", nota: "papel antigo", grupo: "Claros", fundo: "#f7eedb", texto: "#3a2e1f", destaque: "#b5893a", barra: "#3a2e1f" },
    { id: "cinza", nome: "Cinza", nota: "claro suave", grupo: "Intermediários", fundo: "#e3e6ea", texto: "#1a212c", destaque: "#d6ac62", barra: "#1a212c" },
    { id: "penumbra", nome: "Penumbra", nota: "escuro suave", grupo: "Intermediários", fundo: "#2f3541", texto: "#e4e1d9", destaque: "#e6c98c", barra: "#262b35", escuro: true },
    { id: "escuro", nome: "Marinho", nota: "escuro IRVP", grupo: "Escuros", fundo: "#101b34", texto: "#ece6d6", destaque: "#d6ac62", barra: "#0b1426", escuro: true },
    { id: "noite", nome: "Noite", nota: "preto, pouca luz", grupo: "Escuros", fundo: "#000000", texto: "#cfcac0", destaque: "#cfb070", barra: "#000000", escuro: true },
    { id: "contraste", nome: "Alto contraste", nota: "máxima leitura", grupo: "Acessibilidade", fundo: "#000000", texto: "#ffffff", destaque: "#ffd966", barra: "#000000", escuro: true }
  ];
  var escuroNoAparelho = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
  if (escuroNoAparelho && escuroNoAparelho.addEventListener) {
    escuroNoAparelho.addEventListener("change", function () { if (prefs.tema === "auto") aplicarAparencia(); });
  }
  function temaEfetivo() {
    if (prefs.tema === "auto") return escuroNoAparelho && escuroNoAparelho.matches ? "escuro" : "creme";
    return TEMAS.some(function (t) { return t.id === prefs.tema && t.id !== "auto"; }) ? prefs.tema : "creme";
  }

  /** Letra menor/maior (A− e A+): um passo por clique, salvo nas preferências do aparelho. */
  function atualizarBotoesLetra() {
    var i = Texto.passoDaLetra(prefs.fonte), passo = Texto.LETRA_PASSOS[i];
    document.querySelectorAll("[data-letra]").forEach(function (b) {
      var d = +b.getAttribute("data-letra");
      b.setAttribute("aria-disabled", (d < 0 && i === 0) || (d > 0 && i === Texto.LETRA_PASSOS.length - 1) ? "true" : "false");
    });
    var nome = document.getElementById("letra-nome");
    if (nome) nome.textContent = passo.nome + " (" + (i + 1) + " de " + Texto.LETRA_PASSOS.length + ")";
  }
  function mudarLetra(delta) {
    var antes = Texto.passoDaLetra(prefs.fonte), i = Texto.letraVizinha(prefs.fonte, delta), passo = Texto.LETRA_PASSOS[i];
    if (i === antes && Texto.LETRA_PASSOS[antes].px === prefs.fonte) {
      aviso(delta < 0 ? "A letra já está no menor tamanho." : "A letra já está no maior tamanho.", 2500);
      return;
    }
    prefs.fonte = passo.px;
    salvarPrefs();
    aplicarAparencia();
    aviso("Tamanho da letra: " + passo.nome + " (" + (i + 1) + " de " + Texto.LETRA_PASSOS.length + ")", 2000);
  }

  function aplicarAparencia() {
    var efetivo = temaEfetivo();
    var dados = TEMAS.filter(function (t) { return t.id === efetivo; })[0];
    document.documentElement.setAttribute("data-tema", efetivo);
    document.documentElement.setAttribute("data-modo", dados.escuro ? "escuro" : "claro");
    document.documentElement.style.colorScheme = dados.escuro ? "dark" : "light";
    document.documentElement.style.setProperty("--tam-texto", prefs.fonte + "px");
    atualizarBotoesLetra();
    document.body.classList.toggle("sem-notas", !prefs.notasRodape);
    document.body.classList.toggle("letras-vermelhas", !!prefs.letrasVermelhas);
    var cor = dados.barra || "#101b34";
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", cor);
  }

  // ------------------------------------------------------------------ versões
  function montarSeletoresVersao() {
    // Agrupadas por idioma, na ordem do cadastro (ferramentas/versoes.json).
    var grupos = [], porGrupo = {};
    Biblia.catalogo.forEach(function (v) {
      var g = nomeIdioma(v.idioma);
      if (!porGrupo[g]) { porGrupo[g] = []; grupos.push(g); }
      porGrupo[g].push('<option value="' + esc(v.id) + '">' + esc(v.nome + " (" + v.sigla + ")") + "</option>");
    });
    var opcoes = grupos.map(function (g) {
      return '<optgroup label="' + esc(g) + '">' + porGrupo[g].join("") + "</optgroup>";
    }).join("");
    el.selVersao.innerHTML = opcoes;
    el.selComparar.innerHTML = '<option value="">Sem comparação</option>' + opcoes;
    el.selComparar2.innerHTML = '<option value="">Nenhuma</option>' + opcoes;
    el.selComparar3.innerHTML = '<option value="">Nenhuma</option>' + opcoes;
    sincronizarSeletores();
  }
  /** Põe nos seletores o que está nas preferências; o 3.º e o 4.º só aparecem depois de escolhido o anterior. */
  function sincronizarSeletores() {
    var ids = idsComparados();
    el.selVersao.value = prefs.versao;
    el.selComparar.value = ids[0] || "";
    el.selComparar2.value = ids[1] || "";
    el.selComparar3.value = ids[2] || "";
    el.selComparar2.parentNode.hidden = !ids[0];
    el.selComparar3.parentNode.hidden = !ids[1];
    // No celular os seletores ficam recolhidos; o botão mostra a versão em leitura e quantas se comparam.
    var A = Biblia.infoVersao(prefs.versao);
    el.alternarVersoes.textContent = (A ? A.sigla : "Versões") + (ids.length ? " + " + ids.length : "") + (el.alternarVersoes.getAttribute("aria-expanded") === "true" ? " ▴" : " ▾");
  }
  function alternarVersoes() {
    var aberto = el.alternarVersoes.getAttribute("aria-expanded") !== "true";
    el.alternarVersoes.setAttribute("aria-expanded", String(aberto));
    $(".barra-leitura").classList.toggle("versoes-abertas", aberto);
    sincronizarSeletores();
    if (aberto) el.selVersao.focus();
  }

  function carregarNecessarias() {
    var pedidos = [Biblia.carregarVersao(prefs.versao)];
    idsComparados().forEach(function (id) { pedidos.push(Biblia.carregarVersao(id)); });
    return Promise.all(pedidos);
  }

  // ------------------------------------------------------------------ navegação
  function lerEndereco() {
    var partes = decodeURIComponent(location.hash.replace(/^#\/?/, "")).split("/");
    var livro = Livros.porId((partes[0] || "").toUpperCase());
    if (!livro) return null;
    var cap = Math.min(Math.max(parseInt(partes[1], 10) || 1, 1), livro.capitulos);
    var d = Refs.alvoDeHash(partes[2]);
    return { livro: livro.id, cap: cap, alvo: d.alvo, fim: d.fim };
  }

  function navegar(livro, cap, alvo, manterBusca, fim) {
    if (!manterBusca) estado.expressaoBusca = null;
    var hash = "#/" + livro + "/" + cap;
    if (alvo && alvo.length) hash += "/" + Refs.alvoParaHash(alvo, fim);
    if (location.hash === hash) aoMudarEndereco();
    else location.hash = hash;
  }

  function aoMudarEndereco() {
    var destino = lerEndereco();
    if (!destino) {
      var p = String(prefs.ultimo || "GEN.1").split(".");
      navegar(Livros.porId(p[0]) ? p[0] : "GEN", +p[1] || 1);
      return;
    }
    estado.livro = destino.livro;
    estado.cap = destino.cap;
    estado.alvo = destino.alvo;
    estado.selecao = [];
    estado.entradaDeTela = false;   // a entrada de tela, se sobrou, ficou para trás
    desenhar();
    registrarRecenteAtual();
    atualizarEstrela();
    if (estado.painel === "leitura" && prefs.abaLeitura === "recentes") painelLeitura();
    if (destino.fim) {
      // a tela mostra um capítulo por vez: avisa onde o intervalo termina, nunca em silêncio
      var fimRef = Refs.formatar({ livro: destino.livro, cap: destino.fim.cap, vers: destino.fim.vers }, "curto");
      aviso("O intervalo vai até " + fimRef + ", no capítulo seguinte. Aqui estão destacados os versículos de " +
        destino.alvo[0] + " até o fim do capítulo.", 9000,
        { rotulo: "Ir para " + fimRef, fazer: function () { navegar(destino.livro, destino.fim.cap, Refs.alvoDeHash("1-" + destino.fim.vers).alvo); } });
    }
  }

  function capituloVizinho(passo) {
    var livro = Livros.porId(estado.livro);
    var cap = estado.cap + passo;
    if (cap >= 1 && cap <= livro.capitulos) return { livro: livro.id, cap: cap };
    var outro = Livros.LIVROS[livro.indice + passo];
    if (!outro) return null;
    return { livro: outro.id, cap: passo > 0 ? 1 : outro.capitulos };
  }

  function irPara(texto) {
    var famosa = Refs.passagemFamosa(texto);
    if (famosa) { texto = famosa.referencia; }
    var refs = Refs.analisarVarias(texto);
    if (!refs.length) return;
    var ref = refs[0];
    if (ref.erro) {
      var livroNaoAchado = /^Não encontrei o livro/.test(ref.erro);
      var digitado = String(texto || "").trim();
      aviso(livroNaoAchado
        ? "Não achei esse livro. Tente assim: Jo 3.16. Ou procure essas palavras na Bíblia."
        : ref.erro + (ref.erro.indexOf("Jo 3.16") === -1 ? " Tente assim: Jo 3.16." : ""), 7000,
        livroNaoAchado && digitado ? { rotulo: "Buscar “" + digitado.slice(0, 30) + "”", fazer: function () {
          estado.ultimaBusca = { texto: digitado, modo: "todas", onde: "toda", mostrando: 100, em: "versao" };
          painelBusca();
        } } : null);
      return;
    }
    var d = Refs.alvoDeReferencia(ref);
    if (refs.length > 1) aviso("Mostrando a primeira referência. As outras: " + refs.slice(1).map(function (r) { return r.erro ? "?" : Refs.formatar(r, "curto"); }).join("; "), 6000);
    navegar(ref.livro, ref.cap, d.alvo, false, d.fim);
    el.campoIr.value = "";   // com erro o texto fica, para corrigir; com sucesso, limpa
    el.campoIr.blur();
  }

  // ------------------------------------------------------------------ leitura
  /** Um versículo. `corrido` (modo parágrafo): vira trecho dentro do parágrafo, e o título
      fica por conta de htmlCorrido. */
  /** Título de seção ou de Salmo. No hebraico, o título do Salmo traz números de Strong:
      as palavras ficam clicáveis como no texto. */
  function htmlTitulo(versao, livro, t) {
    if (t.indexOf("{") === -1) return t;
    return versao.strong && prefs.strong ? Texto.strongParaHtml(t, letraStrong(livro), prefs.strongNumeros) : Texto.removerStrong(t);
  }

  /** Onde a numeração foi ajustada (hebraico), o número do texto original, ex.: "heb. 3.2". */
  function numeroOriginal(versao, chave) {
    var o = versao.original && versao.original[chave];
    if (!o) return "";
    var mostrado = o.split("+").join(" e ");
    return '<small class="n-original" title="Número no texto hebraico: ' + esc(mostrado) + '">heb. ' + esc(mostrado) + "</small>";
  }

  function htmlVerso(versao, livro, cap, v, comparando, corrido) {
    var chave = Refs.chave(livro, cap, v);
    var texto = textoNaTela(versao, livro, cap, v);
    var ponte = versao.pontes && versao.pontes[chave];
    var classes = ["v"];
    var rotulo = ponte ? ponte : String(v);
    var conteudo;

    if (!texto) {
      var inicio = inicioDaPonte(versao, livro, cap, v);
      var junto = versao.junto && versao.junto[chave];
      if (inicio && !comparando) return "";
      conteudo = inicio
        ? '<span class="vazio">(junto com o versículo ' + inicio + ")</span>"
        : junto
          ? '<span class="vazio">(junto com ' + esc(Refs.formatar(Refs.deChave(junto), "curto")) + ")</span>"
          : '<span class="vazio" title="Este versículo não aparece nesta versão.">—</span>';
    } else {
      if (estado.expressaoBusca) texto = Busca.destacar(texto, estado.expressaoBusca);
      conteudo = texto;
    }
    var cor = Arm.obterDestaque(chave);
    if (cor) classes.push("cor-" + cor);
    if (estado.alvo.indexOf(v) !== -1) classes.push("alvo");
    if (estado.selecao.indexOf(v) !== -1) classes.push("sel");
    var marcas = "";
    if (Arm.temNota(chave)) marcas += '<button type="button" class="icone-nota" data-nota="' + chave + '" aria-label="Ver minha nota">✎</button>';
    if (Arm.temMarcador(chave)) marcas += '<span class="icone-marcador" title="Marcado" aria-label="Marcado">★</span>';

    var titulo = !corrido && versao.titulos && versao.titulos[chave];
    var tag = corrido ? "span" : "p";
    return (titulo ? '<h3 class="titulo-sec" data-tv="' + v + '">' + htmlTitulo(versao, livro, titulo) + "</h3>" : "") +
      "<" + tag + ' class="' + classes.join(" ") + '" data-v="' + v + '">' +
      // no texto corrido, o espaço inseparável não deixa o número sozinho no fim da linha
      '<span class="n" tabindex="0" role="button" aria-label="Versículo ' + esc(rotulo) + ': selecionar">' + esc(rotulo) + numeroOriginal(versao, chave) + "</span>" + (corrido ? " " : " ") +
      '<span class="t">' + conteudo + "</span>" + marcas + "</" + tag + ">";
  }

  /** Modo parágrafo: os versículos correm um atrás do outro e só quebram onde a versão
      marca parágrafo ou linha de poesia, e nos títulos. Cada linha de poesia é um bloco;
      a que abre estrofe ganha um respiro antes. */
  function htmlCorrido(versao, livro, cap, n) {
    var chaveCap = livro + "." + cap;
    var paragrafos = (versao.paragrafos && versao.paragrafos[chaveCap]) || [];
    var poesia = (versao.poesia && versao.poesia[chaveCap]) || [];
    var saida = [], aberto = false, novo = true;
    for (var v = 1; v <= n; v++) {
      var titulo = versao.titulos && versao.titulos[Refs.chave(livro, cap, v)];
      if (titulo) {
        if (aberto) { saida.push("</p>"); aberto = false; }
        saida.push('<h3 class="titulo-sec" data-tv="' + v + '">' + htmlTitulo(versao, livro, titulo) + "</h3>");
        novo = true;
      }
      if (paragrafos.indexOf(v) !== -1) novo = true;
      var linhaPoesia = poesia.indexOf(v) !== -1;
      var html = htmlVerso(versao, livro, cap, v, false, true);
      if (!html) continue;   // versículo dentro de uma ponte: a quebra passa para o seguinte
      if (novo || linhaPoesia) {
        if (aberto) saida.push("</p>");
        saida.push('<p class="par' + (linhaPoesia ? " poesia" + (novo ? " estrofe" : "") : "") + '">');
        aberto = true;
        novo = false;
      }
      saida.push(html, " ");
    }
    if (aberto) saida.push("</p>");
    return saida.join("");
  }

  /** Número do primeiro versículo visível na tela (para não perder o lugar ao redesenhar). */
  function primeiroVersoVisivel() {
    var topo = (parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--altura-barra")) || 61) + 4;
    var versos = el.leitura.querySelectorAll(".v[data-v]");
    for (var i = 0; i < versos.length; i++) {
      if (versos[i].getBoundingClientRect().bottom > topo) return +versos[i].getAttribute("data-v");
    }
    return 0;
  }

  function alternarParagrafos(ligar) {
    var manter = primeiroVersoVisivel();
    prefs.paragrafos = ligar;
    salvarPrefs();
    desenhar({ verso: manter });
  }

  /** Redesenha sem sair do lugar (depois de marcar, destacar, anotar...). */
  function redesenharNoLugar() { desenhar({ rolagem: window.scrollY }); }

  /** Desenha o capítulo. `manter` (opcional): {verso: n} rola até esse versículo, sem piscar;
      {rolagem: y} volta à mesma altura da página. Sem ele, vai ao versículo pedido ou ao topo. */
  function desenhar(manter) {
    var A = versaoAtual();
    if (!A) { el.leitura.innerHTML = '<p class="aviso-fixo">Carregando a versão…</p>'; return; }
    var B = versaoComparada();
    var outras = versoesComparadas();   // B e as demais colunas da comparação
    var livro = Livros.porId(estado.livro);
    var cap = estado.cap;
    // Na barra vai o nome curto (cabe no celular); o título completo da versão
    // ("Evangelho Segundo João") aparece no capítulo 1 e ao passar o mouse.
    var nomeCompleto = A.livros[livro.id] ? A.livros[livro.id].nome : livro.nome;
    el.tituloCap.textContent = livro.nome + " " + cap;
    el.tituloCap.title = nomeCompleto + ", capítulo " + cap;
    document.title = livro.nome + " " + cap + " · " + APP.nome;

    var dadosA = A.livros[livro.id];
    if (!dadosA) {
      el.leitura.innerHTML = '<p class="aviso-fixo">' + esc(livro.nome) + " não faz parte da versão " + esc(A.sigla) + ".</p>";
      atualizarRodape();
      return;
    }
    var nA = (dadosA.caps[cap - 1] || []).length;
    var total = nA;
    outras.forEach(function (x) { if (x.livros[livro.id]) total = Math.max(total, (x.livros[livro.id].caps[cap - 1] || []).length); });
    var partes = [];
    if (cap === 1) partes.push('<h2 class="titulo-livro" lang="' + esc(A.idioma) + '"' + atributoDir(A) + ">" + esc(nomeCompleto) + "</h2>");

    if (B) {
      // Numeração diferente (hebraico, Reina-Valera, ARC 1911): avisa para ninguém estranhar o desencontro.
      // Se a versão lista os capítulos diferentes, o aviso aparece só neles.
      var todas = [A].concat(outras);
      var avisos = todas.filter(function (x) {
        if (!x.versificacao || x.versificacao === "padrao" || !x.nota_versificacao) return false;
        var diferente = todas.some(function (o) {
          return o !== x && !(x.versificacao !== "propria" && (o.versificacao || "padrao") === x.versificacao);
        });
        return diferente && (!x.capitulos_diferentes || x.capitulos_diferentes.indexOf(livro.id + "." + cap) !== -1);
      }).map(function (x) { return "<b>" + esc(x.sigla) + ":</b> " + esc(x.nota_versificacao); });
      if (avisos.length) partes.push('<p class="aviso-versificacao">' + avisos.join("<br>") + "</p>");
      // até 4 colunas; no celular (e com 3 ou 4 em tela média) empilham, cada uma com a sigla da versão
      partes.push('<div class="comparacao' + (todas.length > 2 ? " muitas c" + todas.length : "") + '" style="--colunas:' + todas.length + '">');
      partes.push('<div class="linha cabecalho">' + todas.map(function (x) {
        return '<div class="col">' + esc(x.sigla) + (x.livros[livro.id] ? "" : ' <small class="sem-livro">(não tem este livro)</small>') + "</div>";
      }).join("") + "</div>");
      for (var v = 1; v <= total; v++) {
        partes.push('<div class="linha" data-v="' + v + '">' + todas.map(function (x) {
          return '<div class="col" data-sigla="' + esc(x.sigla) + '" lang="' + esc(x.idioma) + '"' + atributoDir(x) + ">" +
            (x.livros[livro.id] ? htmlVerso(x, livro.id, cap, v, true) : "") + "</div>";
        }).join("") + "</div>");
      }
      partes.push(titulosFinais(A, livro.id, cap, nA));
      partes.push("</div>");
    } else if (prefs.paragrafos) {
      // Modo parágrafo (só sem comparação: lado a lado, os versículos precisam ficar alinhados).
      partes.push('<div class="capitulo corrido" lang="' + esc(A.idioma) + '"' + atributoDir(A) + ">");
      partes.push(htmlCorrido(A, livro.id, cap, nA));
      partes.push(titulosFinais(A, livro.id, cap, nA));
      partes.push("</div>");
    } else {
      partes.push('<div class="capitulo" lang="' + esc(A.idioma) + '"' + atributoDir(A) + ">");
      for (var w = 1; w <= nA; w++) partes.push(htmlVerso(A, livro.id, cap, w, false));
      partes.push(titulosFinais(A, livro.id, cap, nA));
      partes.push("</div>");
    }
    var anterior = capituloVizinho(-1), seguinte = capituloVizinho(1);
    partes.push('<nav class="fim-capitulo" aria-label="Capítulos">' +
      (anterior ? '<button type="button" data-ir="' + anterior.livro + "." + anterior.cap + '">‹ ' + esc(Livros.porId(anterior.livro).abrev + " " + anterior.cap) + "</button>" : "<span></span>") +
      (seguinte ? '<button type="button" data-ir="' + seguinte.livro + "." + seguinte.cap + '">' + esc(Livros.porId(seguinte.livro).abrev + " " + seguinte.cap) + " ›</button>" : "<span></span>") +
      "</nav>");
    el.leitura.innerHTML = partes.join("");
    mostrarEstudosIrvp();
    el.capAnterior.disabled = !anterior;
    el.capSeguinte.disabled = !seguinte;

    atualizarSelecao();
    atualizarRodape();
    prefs.ultimo = livro.id + "." + cap;
    // Na primeira vez numa versão com Strong: explica o toque na palavra e no número.
    if (prefs.strong && !prefs.dicaStrong && [A].concat(outras).some(function (x) { return x && x.strong; })) {
      prefs.dicaStrong = true;
      aviso("Toque numa palavra para ver o significado no grego ou no hebraico (Strong). Para selecionar o versículo, toque no número dele.", 9000);
    }
    if (!prefs.strong && prefs.leituraSimples && !prefs.dicaSimples && [A].concat(outras).some(function (x) { return x && x.strong; })) {
      prefs.dicaSimples = true;
      aviso("Leitura simples: só o texto. Para ver o grego e o hebraico de cada palavra, ligue o modo estudo.", 12000,
        { rotulo: "Ligar o estudo", fazer: function () { prefs.strong = true; salvarPrefs(); redesenharNoLugar(); } });
    }
    salvarPrefs();

    manter = manter && typeof manter === "object" && !Array.isArray(manter) ? manter : {};   // .then(desenhar) passa outra coisa
    if (typeof manter.rolagem === "number") {
      window.scrollTo(0, manter.rolagem);
      return;
    }
    if (typeof manter.verso === "number") {
      // no versículo 1 (ou sem versículo à vista), fica no topo, com o nome do livro à vista
      var lugar = manter.verso > 1 && el.leitura.querySelector('.v[data-v="' + manter.verso + '"]');
      if (lugar) lugar.scrollIntoView({ block: "start" });
      else window.scrollTo(0, 0);
      return;
    }
    if (estado.alvo.length) {
      var alvo = el.leitura.querySelector('[data-v="' + estado.alvo[0] + '"]');
      if (alvo) {
        alvo.scrollIntoView({ block: "center" });
        return;
      }
    }
    window.scrollTo(0, 0);
  }

  function titulosFinais(versao, livro, cap, n) {
    var t = versao.titulos && versao.titulos[Refs.chave(livro, cap, n + 1)];
    return t ? '<h3 class="titulo-sec final" data-tv="' + (n + 1) + '">' + htmlTitulo(versao, livro, t) + "</h3>" : "";
  }

  function atualizarRodape() {
    // O crédito de cada versão na tela abre a ficha dela em "Sobre e licenças".
    el.credito.innerHTML = [versaoAtual()].concat(versoesComparadas()).filter(Boolean).map(function (v) {
      return '<button type="button" class="link" data-sobre-versao="' + esc(v.id) + '" title="Licença e crédito da ' + esc(v.sigla) + '">' +
        esc(v.sigla + ": " + v.licenca.nome) + "</button>";
    }).join(" · ");
  }

  // ------------------------------------------------------------------ seleção
  function alternarSelecao(v) {
    var i = estado.selecao.indexOf(v);
    if (i === -1) estado.selecao.push(v);
    else estado.selecao.splice(i, 1);
    estado.selecao.sort(function (a, b) { return a - b; });
    el.leitura.querySelectorAll('[data-v="' + v + '"]').forEach(function (n) {
      if (n.classList.contains("v") || n.classList.contains("linha")) {
        n.classList.toggle("sel", estado.selecao.indexOf(v) !== -1);
      }
    });
    el.leitura.querySelectorAll('.linha[data-v="' + v + '"] .v').forEach(function (n) {
      n.classList.toggle("sel", estado.selecao.indexOf(v) !== -1);
    });
    atualizarSelecao();
  }

  function refDeVersos(livro, cap, versos, estilo) {
    var faixas = Refs.agruparVersiculos(versos);
    if (!faixas.length) return "";
    if (faixas.length === 1) {
      return Refs.formatar({ livro: livro, cap: cap, vers: faixas[0][0], versFim: faixas[0][1] }, estilo);
    }
    return Refs.formatar({ livro: livro, cap: cap, lista: faixas }, estilo);
  }

  function refSelecao(estilo) { return refDeVersos(estado.livro, estado.cap, estado.selecao, estilo); }

  function atualizarSelecao() {
    var n = estado.selecao.length;
    el.barraSelecao.hidden = n === 0;
    document.body.classList.toggle("com-selecao", n > 0);
    if (n) el.selInfo.textContent = refSelecao("curto") + (n > 1 ? " (" + n + " versículos)" : "");
    posicionarAviso();   // a barra apareceu ou sumiu: o aviso que está na tela acompanha
  }

  function limparSelecao() {
    estado.selecao = [];
    el.leitura.querySelectorAll(".sel").forEach(function (n) { n.classList.remove("sel"); });
    atualizarSelecao();
  }

  function opcoesCopia() {
    return { numeros: !!prefs.copiaNumeros, paragrafo: !!prefs.copiaParagrafo, referenciaAntes: !!prefs.copiaRefAntes, aspas: !!prefs.copiaAspas };
  }

  /** Versículos para a cópia: texto sem etiquetas e, numa ponte ("18-19"), o fim dela. */
  function itensCopia(versao, livro, cap, versos) {
    return versos.map(function (v) {
      var faixa = versao.pontes && versao.pontes[Refs.chave(livro, cap, v)];
      return { inicio: v, fim: faixa ? +faixa.split("-")[1] : v, texto: Texto.removerEtiquetas(textoExibido(versao, livro, cap, v)) };
    });
  }

  function textoParaCopiar() {
    var A = versaoAtual();
    return Texto.montarCopia(itensCopia(A, estado.livro, estado.cap, estado.selecao),
      refSelecao("longo") + " (" + A.sigla + ")", opcoesCopia());
  }

  /** Endereço que abre direto na passagem: base + #/LIVRO/CAP/VERS (o mesmo formato da barra de endereço). */
  function enderecoDaPassagem(livro, cap, versiculos) {
    var hash = "#/" + livro + "/" + cap;
    if (versiculos && versiculos.length) hash += "/" + Refs.alvoParaHash(versiculos);
    return location.origin + location.pathname + hash;
  }

  // ---- Estudos da IRVP sobre a passagem (Acervo da Palavra do site)
  /** Depois de desenhar o capítulo: se algum estudo publicado no site trata dele, mostra a lista com o link. */
  function mostrarEstudosIrvp() {
    var livro = estado.livro, cap = estado.cap;
    Biblia.carregarEstudosIrvp().then(function (dados) {
      if (estado.livro !== livro || estado.cap !== cap) return;   // a pessoa já foi para outro capítulo
      var antigo = document.getElementById("estudos-irvp");
      if (antigo) antigo.remove();
      var achados = Refs.estudosDaPassagem(dados, livro, cap, estado.alvo);
      if (!achados.length) return;
      var caixa = document.createElement("section");
      caixa.id = "estudos-irvp";
      caixa.className = "estudos-irvp";
      caixa.setAttribute("aria-labelledby", "estudos-irvp-titulo");
      caixa.innerHTML = '<h3 id="estudos-irvp-titulo">Estudos da IRVP sobre esta passagem</h3><ul>' + achados.map(function (x) {
        var trechos = x.faixas.map(function (f) {
          if (f[1] === 999) return f[0] === 1 ? Refs.formatar({ livro: livro, cap: cap }, "curto") : Refs.formatar({ livro: livro, cap: cap, vers: f[0] }, "curto") + " até o fim do capítulo";
          return Refs.formatar({ livro: livro, cap: cap, vers: f[0], versFim: f[1] > f[0] ? f[1] : undefined }, "curto");
        }).join("; ");
        return '<li><a href="' + esc(x.url) + '" target="_blank" rel="noopener">' + esc(x.titulo) + "</a><br><small>" +
          (x.trataAlvo ? "Trata do trecho em destaque · " : "") + "Trata de " + esc(trechos) + (x.data ? " · " + esc(dataCurta(x.data + "T12:00:00")) : "") + "</small></li>";
      }).join("") + '</ul><p class="dica">Acervo da Palavra, no site da igreja (abre em outra aba; precisa de internet).</p>';
      var fim = el.leitura.querySelector(".fim-capitulo");
      if (fim) el.leitura.insertBefore(caixa, fim); else el.leitura.appendChild(caixa);
    }, function () { /* sem o índice, a leitura segue sem a lista */ });
  }

  // ---- Cartão de versículo: imagem (PNG) para as redes, com o emblema oficial da IRVP
  var Cartao = window.BibliaCartao;
  var imagemEmblema = null;
  var escolhaCartao = { formato: "feed", estilo: "marinho" };   // vale até fechar o app

  /** O emblema oficial (img/emblema-512.png, vem na instalação): carregado uma vez, desenhado sem alterar. */
  function carregarEmblema() {
    if (!imagemEmblema) {
      imagemEmblema = new Promise(function (ok, falha) {
        var img = new Image();
        img.onload = function () { ok(img); };
        img.onerror = function () { imagemEmblema = null; falha(new Error("emblema")); };
        img.src = "img/emblema-512.png";
      });
    }
    return imagemEmblema;
  }

  function podeCompartilharImagem() {
    try {
      return !!(navigator.share && navigator.canShare && navigator.canShare({ files: [new File([""], "a.png", { type: "image/png" })] }));
    } catch (e) { return false; }
  }

  function painelCartao(livro, cap, versos) {
    var A = versaoAtual();
    if (!A || !versos.length) return;
    var itens = itensCopia(A, livro, cap, versos).filter(function (x) { return x.texto; });
    var texto = itens.length ? Texto.montarCopia(itens, "", { numeros: false, paragrafo: true, referenciaAntes: true }).replace(/^\n/, "") : "";
    var ref = refDeVersos(livro, cap, versos, "longo") + " · " + A.sigla;
    var credito = Cartao.creditoDaVersao(A);
    var botoes = function (lista, chave, atual, rotulo) {
      return '<div class="seletor-obra" role="group" aria-label="' + rotulo + '">' + lista.map(function (x) {
        return '<button type="button" class="botao' + (x.id === atual ? " ativo" : "") + '" data-cartao-' + chave + '="' + x.id + '" aria-pressed="' + (x.id === atual) + '">' + esc(x.rotulo) + "</button>";
      }).join("") + "</div>";
    };
    abrirPainel("cartao", "Cartão de versículo",
      '<p class="dica">Imagem para as redes, com o texto da <b>' + esc(A.sigla) + '</b>, a referência e o emblema oficial da IRVP. ' +
      "Você escolhe o formato e o estilo; nada é enviado para fora do aparelho.</p>" +
      botoes([Cartao.FORMATOS.feed, Cartao.FORMATOS.story], "formato", escolhaCartao.formato, "Formato da imagem") +
      botoes([Cartao.ESTILOS.marinho, Cartao.ESTILOS.creme, Cartao.ESTILOS.moldura], "estilo", escolhaCartao.estilo, "Estilo do cartão") +
      '<p class="aviso-cartao" id="cartao-aviso" role="status" hidden></p>' +
      '<div class="cartao-previa"><canvas id="cartao-canvas" width="1080" height="1080" role="img" aria-label="Pré-visualização do cartão: ' + esc(ref) + '"></canvas></div>' +
      '<div class="linha-botoes"><button type="button" class="botao-principal" id="cartao-baixar">Baixar imagem (PNG)</button>' +
      '<button type="button" class="botao" id="cartao-compartilhar" hidden>Compartilhar</button></div>' +
      '<p class="dica">Crédito na imagem: ' + esc(credito) + "</p>",
      function (corpo) {
        var canvas = corpo.querySelector("#cartao-canvas");
        var avisoCartao = corpo.querySelector("#cartao-aviso");
        var baixar = corpo.querySelector("#cartao-baixar"), compartilhar = corpo.querySelector("#cartao-compartilhar");
        var pronto = false;
        compartilhar.hidden = !podeCompartilharImagem();
        function desenhar() {
          var f = Cartao.FORMATOS[escolhaCartao.formato];
          canvas.width = f.larg;
          canvas.height = f.alt;
          canvas.setAttribute("data-formato", escolhaCartao.formato);
          canvas.setAttribute("data-estilo", escolhaCartao.estilo);
          pronto = false;
          baixar.disabled = compartilhar.disabled = true;
          var motivo = "";
          if (!texto) motivo = "Este trecho não está na " + A.sigla + ".";
          else if (texto.length > Cartao.LIMITE_CARACTERES) motivo = "Este trecho é grande demais para um cartão.";
          var avisoLongo = " Selecione menos versículos (de preferência um a três) e tente de novo.";
          carregarEmblema().then(function (logo) {
            var r = motivo ? { ok: false, motivo: "vazio" } : Cartao.desenhar(canvas.getContext("2d"), {
              formato: escolhaCartao.formato, estilo: escolhaCartao.estilo, texto: texto, ref: ref, credito: credito,
              logo: logo, dir: A.direcao, lang: A.idioma
            });
            if (!r.ok && !motivo) motivo = "Este trecho é grande demais para um cartão com letra legível.";
            avisoCartao.hidden = !motivo;
            avisoCartao.textContent = motivo ? motivo + (texto ? avisoLongo : "") : "";
            if (motivo) { var c = canvas.getContext("2d"); c.fillStyle = "#e5e0d3"; c.fillRect(0, 0, canvas.width, canvas.height); }
            pronto = r.ok;
            baixar.disabled = compartilhar.disabled = !r.ok;
          }, function () { avisoCartao.hidden = false; avisoCartao.textContent = "Não consegui carregar o emblema da igreja. O cartão não é gerado sem ele."; });
        }
        function nomeArquivo() { return Cartao.nomeDoArquivo(ref, escolhaCartao.formato, escolhaCartao.estilo); }
        function comPng(fazer) { canvas.toBlob(function (blob) { if (blob) fazer(blob); else aviso("Não consegui gerar a imagem.", 6000); }, "image/png"); }
        corpo.addEventListener("click", function (e) {
          var fm = e.target.closest("[data-cartao-formato]"), es = e.target.closest("[data-cartao-estilo]");
          if (fm || es) {
            if (fm) escolhaCartao.formato = fm.getAttribute("data-cartao-formato");
            if (es) escolhaCartao.estilo = es.getAttribute("data-cartao-estilo");
            corpo.querySelectorAll("[data-cartao-formato]").forEach(function (b) { var on = b.getAttribute("data-cartao-formato") === escolhaCartao.formato; b.classList.toggle("ativo", on); b.setAttribute("aria-pressed", String(on)); });
            corpo.querySelectorAll("[data-cartao-estilo]").forEach(function (b) { var on = b.getAttribute("data-cartao-estilo") === escolhaCartao.estilo; b.classList.toggle("ativo", on); b.setAttribute("aria-pressed", String(on)); });
            desenhar();
          }
        });
        baixar.addEventListener("click", function () {
          if (!pronto) return;
          comPng(function (blob) { baixarArquivo(nomeArquivo(), blob, "image/png"); aviso("Imagem baixada: " + nomeArquivo(), 6000); });
        });
        compartilhar.addEventListener("click", function () {
          if (!pronto) return;
          comPng(function (blob) {
            var arquivo = new File([blob], nomeArquivo(), { type: "image/png" });
            navigator.share({ files: [arquivo], title: ref }).catch(function (erro) {
              if (erro && erro.name !== "AbortError") aviso("Não consegui compartilhar. Use “Baixar imagem”.", 6000);
            });
          });
        });
        desenhar();
      });
  }

  function acaoSelecao(acao, cor) {
    if (!estado.selecao.length) return;
    var chaves = estado.selecao.map(function (v) { return Refs.chave(estado.livro, estado.cap, v); });
    if (acao === "copiar") {
      copiarTexto(textoParaCopiar()).then(function () { aviso("Copiado: " + refSelecao("curto")); limparSelecao(); },
        function () { aviso("Não consegui copiar automaticamente. Selecione o texto e use Ctrl+C."); });
    } else if (acao === "link") {
      var endereco = enderecoDaPassagem(estado.livro, estado.cap, estado.selecao);
      copiarTexto(endereco).then(function () { aviso("Link copiado: " + refSelecao("curto")); limparSelecao(); },
        function () { aviso("Não consegui copiar. O link é: " + endereco, 12000); });
    } else if (acao === "projetar") {
      abrirProjecao(estado.livro, estado.cap, estado.selecao);
      limparSelecao();
    } else if (acao === "cartao") {
      painelCartao(estado.livro, estado.cap, estado.selecao.slice());
      limparSelecao();
    } else if (acao === "anotar") {
      abrirNota(chaves[0]);
    } else if (acao === "marcar") {
      var marcar = !Arm.temMarcador(chaves[0]);
      chaves.forEach(function (c) { if (Arm.temMarcador(c) !== marcar) Arm.alternarMarcador(c); });
      aviso(marcar ? "Marcado: " + refSelecao("curto") : "Marcador removido.");
      estado.selecao = [];
      redesenharNoLugar();
    } else if (acao === "destacar") {
      chaves.forEach(function (c) { Arm.definirDestaque(c, cor); });
      estado.selecao = [];
      redesenharNoLugar();
    } else if (acao === "lista") {
      escolherLista(chaves, refSelecao("curto") + (chaves.length > 1 ? " (" + textoVersiculos(chaves.length) + ")" : ""), limparSelecao);
    } else if (acao === "original") {
      abrirOriginal(estado.livro, estado.cap, estado.selecao[0]);
    } else if (acao === "referencias") {
      painelReferencias(estado.livro, estado.cap, estado.selecao[0]);
    } else if (acao === "comentario") {
      painelComentario(estado.livro, estado.cap, estado.selecao[0]);
    } else if (acao === "confissoes") {
      painelConfissoes(estado.livro, estado.cap, estado.selecao.slice());
    } else if (acao === "limpar") {
      limparSelecao();
    }
  }


  // ------------------------------------------------------------------ projeção (telão do culto)
  /** Tela cheia, fundo escuro, letra grande. Com mais de um versículo selecionado, anda só por eles;
      com um só (ou nenhum), anda pelo capítulo e passa ao seguinte. Setas, espaço e clique avançam; Esc sai. */
  var projecao = null;
  var PROJECAO_TAMANHOS = [3, 3.6, 4.3, 5.2, 6.2, 7.4, 8.8, 10.5];   // % da menor dimensão da tela

  function abrirProjecao(livro, cap, selecao) {
    var A = versaoAtual();
    if (!A) return;
    var lista = selecao && selecao.length > 1 ? selecao.slice().sort(function (a, b) { return a - b; }) : null;
    projecao = { livro: livro, cap: cap, vers: selecao && selecao.length ? Math.min.apply(null, selecao) : 1, lista: lista,
      indice: 0, ultimoFoco: document.activeElement, tela: false };
    var caixa = $("#projecao");
    caixa.hidden = false;
    document.body.classList.add("projetando");
    registrarEntradaDeTela();
    if (caixa.requestFullscreen) {
      caixa.requestFullscreen().then(function () { if (projecao) projecao.tela = true; }, function () { /* sem tela cheia: o painel já cobre a janela */ });
    }
    desenharProjecao();
    caixa.focus({ preventScroll: true });
  }

  function fecharProjecao() {
    if (!projecao) return;
    var anterior = projecao.ultimoFoco, nav = { livro: projecao.livro, cap: projecao.cap, vers: projecao.vers };
    projecao = null;
    $("#projecao").hidden = true;
    document.body.classList.remove("projetando");
    if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(function () {});
    if (nav.livro !== estado.livro || nav.cap !== estado.cap) navegar(nav.livro, nav.cap, [nav.vers]);
    if (anterior && anterior.focus) anterior.focus({ preventScroll: true });
  }

  function projecaoPasso(passo) {
    if (!projecao) return;
    var p = projecao;
    if (p.lista) {
      var n = p.indice + passo;
      if (n < 0 || n >= p.lista.length) {
        $("#projecao-conta").textContent = passo > 0 ? "fim da passagem" : "início da passagem";
        setTimeout(function () { if (projecao === p) $("#projecao-conta").textContent = (p.indice + 1) + " de " + p.lista.length; }, 1800);
        return;
      }
      p.indice = n;
      p.vers = p.lista[n];
    } else {
      var v = p.vers + passo, livro = Livros.porId(p.livro), A = versaoAtual();
      var total = (A.livros[p.livro] && A.livros[p.livro].caps[p.cap - 1] || []).length || 1;
      if (v < 1) {
        var ant = capituloVizinho(-1);
        if (!ant) return;
        var AntA = A.livros[ant.livro];
        p.livro = ant.livro; p.cap = ant.cap; p.vers = AntA ? AntA.caps[ant.cap - 1].length : 1;
      } else if (v > total) {
        var seg = capituloVizinho(1);
        if (!seg) return;
        p.livro = seg.livro; p.cap = seg.cap; p.vers = 1;
      } else p.vers = v;
      if (!livro) return;
    }
    desenharProjecao();
  }

  function desenharProjecao() {
    var p = projecao, A = versaoAtual();
    if (!p || !A) return;
    var gerar = function () {
      var texto = Texto.removerEtiquetas(textoExibido(A, p.livro, p.cap, p.vers) || "");
      var chave = Refs.chave(p.livro, p.cap, p.vers);
      var ponte = A.pontes && A.pontes[chave];
      $("#projecao-ref").textContent = Refs.formatar({ livro: p.livro, cap: p.cap, vers: p.vers }, "longo") + " · " + A.sigla;
      var corpo = $("#projecao-texto");
      corpo.innerHTML = '<p lang="' + esc(A.idioma || "pt") + '"' + atributoDir(A) + '><span class="projecao-n">' + esc(ponte || String(p.vers)) + "</span> " +
        (texto ? esc(texto) : '<span class="projecao-vazio">(este versículo não aparece nesta versão)</span>') + "</p>";
      corpo.scrollTop = 0;
      $("#projecao-conta").textContent = p.lista ? (p.indice + 1) + " de " + p.lista.length : "";
      $("#projecao").style.setProperty("--proj-fonte", PROJECAO_TAMANHOS[tamanhoProjecao()] + "vmin");
    };
    Biblia.carregarVersao(A.id).then(gerar, gerar);
  }

  function tamanhoProjecao() {
    var i = typeof prefs.projecaoTamanho === "number" ? prefs.projecaoTamanho : 4;
    return Math.max(0, Math.min(PROJECAO_TAMANHOS.length - 1, i));
  }

  function projecaoLetra(passo) {
    var i = Math.max(0, Math.min(PROJECAO_TAMANHOS.length - 1, tamanhoProjecao() + passo));
    prefs.projecaoTamanho = i;
    salvarPrefs();
    $("#projecao").style.setProperty("--proj-fonte", PROJECAO_TAMANHOS[i] + "vmin");
  }

  /** Teclas da projeção. Devolve true se tratou a tecla. */
  function teclaProjecao(e) {
    if (!projecao) return false;
    var k = e.key;
    if (k === "Escape") fecharProjecao();
    else if (k === "ArrowRight" || k === "ArrowDown" || k === "PageDown" || k === " " || k === "Enter") projecaoPasso(1);
    else if (k === "ArrowLeft" || k === "ArrowUp" || k === "PageUp" || k === "Backspace") projecaoPasso(-1);
    else if (k === "+" || k === "=") projecaoLetra(1);
    else if (k === "-" || k === "_") projecaoLetra(-1);
    else return true;     // outras teclas não fazem nada por baixo da projeção (Tab continua andando pelos botões)
    e.preventDefault();
    return true;
  }

  function ligarProjecao() {
    var caixa = $("#projecao");
    caixa.addEventListener("click", function (e) {
      var botao = e.target.closest("[data-proj]");
      if (botao) {
        var a = botao.getAttribute("data-proj");
        if (a === "sair") fecharProjecao();
        else if (a === "mais") projecaoLetra(1);
        else if (a === "menos") projecaoLetra(-1);
        else if (a === "voltar") projecaoPasso(-1);
        else if (a === "avancar") projecaoPasso(1);
        return;
      }
      // clique no texto: terço esquerdo volta, o resto avança
      projecaoPasso(e.clientX < caixa.clientWidth / 3 ? -1 : 1);
    });
    document.addEventListener("fullscreenchange", function () {
      if (projecao && projecao.tela && !document.fullscreenElement) fecharProjecao();
    });
  }

  // ------------------------------------------------------------------ Strong: dicionário e original
  /** Texto do dicionário com as referências (G3004, H433) viradas em links para o verbete. */
  function linksStrong(texto) {
    return esc(texto).replace(/\b([GH])(\d{1,5})\b/g, '<button type="button" class="link ref-strong" data-verbete="$1$2">$1$2</button>');
  }

  /** Versões que têm os números de Strong e o Testamento da letra (H: AT, G: NT). */
  function versoesComStrong(letra) {
    return Biblia.catalogo.filter(function (v) {
      return v.strong && !(letra === "H" && v.id === "tr") && !(letra === "G" && v.id === "wlc");
    });
  }

  /** Abre o verbete de Strong (ex.: "G3056"). contexto (opcional): de onde veio o clique,
      {versao, livro, cap, vers, palavra, codigos}. */
  function abrirVerbete(codigo, contexto) {
    var letra = codigo.charAt(0), numero = String(+codigo.slice(1));
    var id = LEXICO_DA_LETRA[letra];
    if (!id || !+numero) return;
    var titulo = "Dicionário da Bíblia · " + letra + numero;
    estado.verbete = { codigo: letra + numero, contexto: contexto || null };
    abrirPainel("verbete", titulo, '<p class="dica">Abrindo o dicionário…</p>');
    var original = contexto && contexto.livro ? Biblia.carregarVersao(letra === "H" ? "wlc" : "tr").catch(function () { return null; }) : Promise.resolve(null);
    // morfologia do hebraico (OSHB): só quando o clique veio do texto do WLC, com a posição da palavra
    var temMorf = letra === "H" && contexto && contexto.ordinal != null && temMorfologia(contexto.versao);
    var morf = temMorf ? Biblia.carregarMorfologia(contexto.versao.id, contexto.livro).catch(function () { return null; }) : Promise.resolve(null);
    var notas = Biblia.carregarNotasStrong().catch(function () { return null; });
    Promise.all([Biblia.carregarLexico(id), original, morf, notas]).then(function (r) {
      var lex = r[0];
      estado.notasStrong = r[3] || {};
      if (estado.painel !== "verbete" || !estado.verbete || estado.verbete.codigo !== letra + numero) return;
      if (temMorf) {
        contexto.morfCarregada = !!r[2];
        contexto.morfCodigo = r[2] ? Morfologia.codigo(r[2], contexto.unidade, contexto.cap, contexto.unidade === "t" ? contexto.tv : contexto.vers, contexto.ordinal) : "";
      }
      abrirPainel("verbete", titulo, htmlVerbete(lex, letra, numero, contexto), function (corpo) {
        ligarOcorrencias(corpo, letra, numero, contexto);
      });
    }, function (erro) {
      if (estado.painel === "verbete") el.painelCorpo.innerHTML = '<p class="aviso-fixo">' + esc(erro.message) + "</p>";
    });
  }

  /** Onde está a palavra dentro do texto do WLC: título ("t") ou versículo ("v"), e a posição entre as
      palavras com Strong da mesma unidade (é como a morfologia é guardada). null se não der para saber. */
  function temMorfologia(versao) {
    var ficha = versao && Biblia.infoVersao(versao.id);
    return !!(ficha && ficha.morfologia);
  }

  function posicaoDaPalavra(palavra, versao) {
    if (!palavra || !temMorfologia(versao)) return null;
    var titulo = palavra.closest("h3.titulo-sec, .titulo-original");
    var lugar = titulo || palavra.closest(".t, .verso-original, .interlinear");
    if (!lugar || lugar.closest(".verso-traducao")) return null;
    var ordinal = Array.prototype.indexOf.call(lugar.querySelectorAll(".w"), palavra);
    if (ordinal < 0) return null;
    return { unidade: titulo ? "t" : "v", tv: titulo ? +(titulo.getAttribute("data-tv") || 1) : 0, ordinal: ordinal };
  }

  /** Caixa "Morfologia" do dicionário: código do OSHB, explicação em português e "Como ler este código". */
  function htmlMorfologia(codigo, versao) {
    var d = codigo ? Morfologia.descrever(codigo) : null;
    if (!d) return '<p class="dica morfologia-sem">Esta palavra não tem análise morfológica no OSHB (o casamento com o texto do WLC é automático e nem toda palavra casa).</p>';
    var itens = d.partes.map(function (p) {
      return "<li><b dir=\"ltr\">" + esc(p.codigo) + "</b> (" + esc(p.papel) + "): " + esc(p.texto) + ". <span class=\"dica\">" +
        p.campos.map(function (c) { return "<code>" + esc(c[0]) + "</code> " + esc(c[1]); }).join("; ") + "</span></li>";
    }).join("");
    return '<div class="morfologia"><h4>Morfologia</h4>' +
      '<p class="morf-linha"><code class="morf-codigo" dir="ltr" title="Código do OSHB">' + esc(d.codigo) + '</code> <span class="morf-texto">' + esc(d.texto) + "</span></p>" +
      '<details class="morf-como"><summary>Como ler este código</summary><p class="dica">A primeira letra é a língua (' + esc(d.lingua) + "). Cada parte, separada por “/”, começa pela classe da palavra; as letras seguintes dependem dela. " +
      "As partes antes da principal são prefixos (preposição, conjunção, artigo); as depois, sufixos.</p><ul>" + itens + "</ul></details>" +
      '<p class="dica">Morfologia: Open Scriptures Hebrew Bible (OSHB), CC BY 4.0. Casada com o texto do WLC por versículo e posição; confira no original.</p></div>';
  }

  function htmlVerbete(lex, letra, numero, ctx) {
    var e = lex.verbetes[numero];
    var codigo = letra + numero;
    var partes = [];
    if (estado.voltarPainel) partes.push('<button type="button" class="link voltar" data-voltar-painel>‹ Voltar</button>');
    if (!e) return partes.join("") + '<p class="aviso-fixo">O número ' + esc(codigo) + " não está no dicionário de Strong.</p>";
    partes.push('<div class="verbete">');
    partes.push('<p class="verbete-cab"><span class="verbete-palavra" lang="' + (letra === "H" ? 'hbo" dir="rtl"' : 'grc"') + ">" + esc(e[0]) + "</span>" +
      '<span class="verbete-num">' + esc(codigo) + "</span></p>");
    partes.push('<p class="verbete-translit"><i>' + esc(e[1]) + "</i>" + (e[2] ? " · pronúncia: " + esc(e[2]) : "") + "</p>");
    if (ctx && ctx.vers && ctx.palavra) {
      partes.push('<p class="verbete-contexto">Em <b>' + esc(Refs.formatar({ livro: ctx.livro, cap: ctx.cap, vers: ctx.vers }, "curto")) +
        "</b> (" + esc(ctx.versao.sigla) + '): “<span lang="' + esc(ctx.versao.idioma) + '"' + atributoDir(ctx.versao) + ">" + esc(ctx.palavra) + "</span>”</p>");
    }
    if (ctx && ctx.morfCarregada) partes.push(htmlMorfologia(ctx.morfCodigo, ctx.versao));
    if (ctx && ctx.vers && ctx.versao && ctx.versao.strong_automatico) {
      partes.push('<p class="dica aviso-automatico">Na ' + esc(ctx.versao.sigla) + ", a ligação entre a palavra e o número de Strong é <b>automática e aproximada</b> " +
        "(cálculo estatístico entre a tradução e o original). Pode errar: confira no original.</p>");
    }
    if (ctx && ctx.vers) partes.push(htmlCorrespondencias(ctx, codigo));
    if (ctx && ctx.codigos && ctx.codigos.length > 1) {
      partes.push('<p class="dica">Esta palavra tem mais de um número: ' + ctx.codigos.map(function (c) {
        return c === codigo ? "<b>" + esc(c) + "</b>" : '<button type="button" class="link ref-strong" data-verbete="' + esc(c) + '">' + esc(c) + "</button>";
      }).join(" · ") + "</p>");
    }
    // campos: 0 palavra, 1 transliteração, 2 pronúncia, 3 origem, 4 definição, 5 KJV (inglês, Strong original);
    // 6 origem e 7 definição em português (tradução própria, em revisão); 8 como a Bíblia Livre traduz
    var temPt = !!(e[7] || e[6]);
    // no Strong, origem e significado formam uma frase só ("de afinidade incerta; uma divindade...; figuradamente, um magistrado"):
    // mostrar juntos, na ordem dele, com a origem em tom mais leve
    function blocoSentido(origem, definicao) {
      if (!origem && !definicao) return "";
      return '<h4>Origem e significado</h4><p class="verbete-sentido">' + (origem ? '<span class="verbete-origem">' + linksStrong(origem) + "</span> " : "") +
        (definicao ? linksStrong(definicao) : "") + "</p>";
    }
    if (temPt) partes.push(blocoSentido(e[6], e[7]));
    if (e[8]) partes.push('<h4>Na Bíblia Livre</h4><p class="verbete-usos">' + esc(e[8]) +
      ' <small class="dica">(ligação automática: pode haver erros)</small></p>');
    var ingles = blocoSentido(e[3], e[4]) +
      (e[5] ? "<h4>Como a King James traduz</h4><p>" + linksStrong(e[5]) + "</p>" : "");
    if (temPt) {
      partes.push('<p class="dica aviso-traducao">Tradução própria da IRVP a partir do texto original de Strong, <b>em revisão</b>.</p>');
      if (ingles) partes.push('<details class="verbete-original"><summary>Texto original de Strong (inglês)</summary><div lang="en">' + ingles + "</div></details>");
    } else {
      partes.push('<div lang="en">' + ingles + "</div>");
      partes.push('<p class="dica">Este verbete ainda não tem tradução para o português; está como Strong escreveu, em inglês.</p>');
    }
    if (estado.notasStrong && estado.notasStrong[letra + numero]) {
      partes.push('<h4>Nota IRVP <small>(em revisão)</small></h4><p class="nota-irvp">' + esc(estado.notasStrong[letra + numero]) +
        ' <small class="dica">Nota da igreja, separada do texto de Strong acima.</small></p>');
    }
    var opcoes = versoesComStrong(letra);
    var padrao = ctx && ctx.versao && ctx.versao.strong ? ctx.versao.id : (versaoAtual() && versaoAtual().strong && opcoes.some(function (v) { return v.id === prefs.versao; }) ? prefs.versao : (letra === "H" ? "wlc" : "tr"));
    partes.push('<h4>Onde mais aparece</h4><div class="verbete-acoes"><label>Procurar na <select id="versao-ocorrencias">' +
      opcoes.map(function (v) { return '<option value="' + esc(v.id) + '"' + (v.id === padrao ? " selected" : "") + ">" + esc(v.sigla) + "</option>"; }).join("") +
      '</select></label> <button type="button" class="botao" id="ver-ocorrencias">Mostrar</button></div><div id="ocorrencias" class="resultado-busca" aria-live="polite"></div>');
    partes.push('<p class="credito-lexico">' + esc(lex.licenca.credito) + "</p></div>");
    return partes.join("");
  }

  /** Versículos de uma versão onde aparece o número de Strong; e as palavras usadas para ele. */
  function ocorrenciasStrong(versao, letra, numero) {
    var re = new RegExp("\\{([^{}|]*)\\|(?:\\d+,)*" + numero + "(?:,\\d+)*\\}", "g");
    var testamento = letra === "H" ? "AT" : "NT";
    var lista = [], formas = {};
    Livros.LIVROS.forEach(function (l) {
      if (l.testamento !== testamento || !versao.livros[l.id]) return;
      versao.livros[l.id].caps.forEach(function (versos, ci) {
        versos.forEach(function (t, vi) {
          if (!t || t.indexOf("|" ) === -1) return;
          re.lastIndex = 0;
          var m, achou = false;
          while ((m = re.exec(t))) {
            achou = true;
            var forma = Texto.removerEtiquetas(m[1]).replace(CANTILACAO, "").toLowerCase();
            formas[forma] = (formas[forma] || 0) + 1;
          }
          if (achou) lista.push({ livro: l.id, cap: ci + 1, vers: vi + 1 });
        });
      });
    });
    return { lista: lista, formas: formas };
  }

  /** Lista das ocorrências (com as palavras do número destacadas) dentro de `destino`. */
  function mostrarOcorrencias(destino, versao, letra, numero, limite) {
    limite = limite || 50;
    var r = ocorrenciasStrong(versao, letra, numero);
    if (!r.lista.length) {
      destino.innerHTML = '<p class="dica">' + esc(letra + numero) + " não aparece na " + esc(versao.sigla) + ".</p>";
      return;
    }
    var original = versao.idioma === "grc" || versao.idioma === "hbo";
    var formas = Object.keys(r.formas).sort(function (a, b) { return r.formas[b] - r.formas[a]; });
    var marca = new RegExp("\\{([^{}|]*)\\|((?:\\d+,)*" + numero + "(?:,\\d+)*)\\}", "g");
    var itens = r.lista.slice(0, limite).map(function (x) {
      var t = textoExibido(versao, x.livro, x.cap, x.vers).replace(/<f>[^<]*<\/f>/g, "").replace(marca, "<mark>$1</mark>");
      return '<li class="item-com-botao"><button type="button" class="resultado" data-ir="' + x.livro + "." + x.cap + "." + x.vers + '">' +
        '<span class="ref">' + esc(Refs.formatar(x, "curto")) + "</span> " +
        '<span class="txt" lang="' + esc(versao.idioma) + '"' + atributoDir(versao) + ">" + Texto.removerStrong(t) + "</span></button>" + botaoParaLista(x) + "</li>";
    }).join("");
    destino.innerHTML = '<p class="resumo"><b>' + r.lista.length + "</b> versículo" + (r.lista.length > 1 ? "s" : "") + " na " + esc(versao.sigla) + "</p>" +
      botaoTodosParaLista(r.lista, letra + numero + " na " + versao.sigla + ": " + textoVersiculos(r.lista.length)) +
      '<p class="formas"><b>' + (original ? "Formas no texto" : "Traduzida como") + ":</b> " +
      '<span lang="' + esc(versao.idioma) + '">' + formas.slice(0, 15).map(function (f) { return esc(f) + " <small>(" + r.formas[f] + ")</small>"; }).join(", ") +
      (formas.length > 15 ? "…" : "") + "</span></p>" +
      '<ol class="lista-resultados">' + itens + "</ol>" +
      (r.lista.length > limite ? '<button type="button" class="botao" data-mais-ocorrencias="' + (limite + 100) + '">Mostrar mais ' + Math.min(100, r.lista.length - limite) + "</button>" : "");
    var mais = destino.querySelector("[data-mais-ocorrencias]");
    if (mais) mais.addEventListener("click", function () { mostrarOcorrencias(destino, versao, letra, numero, +mais.getAttribute("data-mais-ocorrencias")); });
  }

  function ligarOcorrencias(corpo, letra, numero) {
    var botao = corpo.querySelector("#ver-ocorrencias");
    var escolha = corpo.querySelector("#versao-ocorrencias");
    var destino = corpo.querySelector("#ocorrencias");
    if (!botao || !escolha || !destino) return;
    botao.addEventListener("click", function () {
      destino.innerHTML = '<p class="dica">Procurando…</p>';
      Biblia.carregarVersao(escolha.value).then(function (v) {
        setTimeout(function () { mostrarOcorrencias(destino, v, letra, numero); }, 20);
      }, function (erro) { destino.innerHTML = '<p class="aviso-fixo">' + esc(erro.message) + "</p>"; });
    });
  }

  /** Palavras do versículo que levam o número de Strong dado (a palavra já vem escapada do gerador). */
  function palavrasComCodigo(versao, livro, cap, vers, codigo) {
    if (!versao || !versao.strong || !versao.livros[livro]) return [];
    var letra = letraStrong(livro), achadas = [];
    String(textoExibido(versao, livro, cap, vers) || "").replace(/\{([^{}|]*)\|([0-9,]+)\}/g, function (_, palavra, nums) {
      if (nums.split(",").some(function (n) { return letra + String(+n) === codigo; })) achadas.push(palavra);
      return _;
    });
    return achadas;
  }

  /** "Neste versículo, G3056 aparece como": no original e nas versões com Strong já abertas. */
  function htmlCorrespondencias(ctx, codigo) {
    var ids = [codigo.charAt(0) === "H" ? "wlc" : "tr", prefs.versao].concat(idsComparados()).concat([ctx.versao && ctx.versao.id, "kjv"]);
    var vistos = {}, linhas = [];
    ids.forEach(function (id) {
      var v = id && Biblia.versoes[id];
      if (!v || vistos[id]) return;
      vistos[id] = true;
      var achadas = palavrasComCodigo(v, ctx.livro, ctx.cap, ctx.vers, codigo);
      if (!achadas.length) return;
      linhas.push("<li><b>" + esc(v.sigla) + "</b> " + '<span lang="' + esc(v.idioma) + '"' + atributoDir(v) + ">" +
        achadas.filter(function (p, i) { return achadas.indexOf(p) === i; }).join(", ") + "</span>" +
        (v.strong_automatico ? ' <small class="dica">(automático)</small>' : "") + "</li>");
    });
    if (linhas.length < 2) return "";
    return '<div class="correspondencias"><p class="dica">Neste versículo, ' + esc(codigo) + " aparece como:</p><ul>" + linhas.join("") + "</ul></div>";
  }

  /** Destaca, no mesmo versículo, as palavras com o mesmo número de Strong (na tradução e no original). */
  function destacarPares(no, classe) {
    document.querySelectorAll("." + classe).forEach(function (e) { e.classList.remove(classe); });
    if (!no) return;
    var codigos = (no.getAttribute("data-s") || "").split(" ").filter(Boolean);
    var lugares = [];
    var noPainel = no.closest("#painel-corpo");
    // na comparação lado a lado, a linha (.linha) tem as duas colunas; cada coluna também tem um [data-v] por dentro
    var linha = !noPainel && (no.closest(".linha[data-v]") || no.closest("[data-v]"));
    if (linha) lugares.push(linha);
    var o = estado.original;
    var mesmoVerso = estado.painel === "original" && o && (noPainel || (linha && o.livro === estado.livro && o.cap === estado.cap && o.vers === +linha.getAttribute("data-v")));
    if (mesmoVerso) [].push.apply(lugares, el.painelCorpo.querySelectorAll(".verso-original, .interlinear, .verso-traducao"));
    if (noPainel && !mesmoVerso) lugares.push(noPainel);
    lugares.forEach(function (lugar) {
      lugar.querySelectorAll(".w[data-s]").forEach(function (w) {
        if (w.getAttribute("data-s").split(" ").some(function (c) { return codigos.indexOf(c) !== -1; })) w.classList.add(classe);
      });
    });
  }

  /** Clique numa palavra (ou no número de Strong) do texto em leitura. */
  function abrirVerbeteDaLeitura(no) {
    var linha = no.closest("[data-v]");
    var col = no.closest(".col");
    var versao = versaoAtual();
    if (col) versao = versaoDaColuna(col);
    var palavra = no.classList.contains("sn") ? no.previousElementSibling : no;
    var codigos = no.getAttribute("data-s").split(" ");
    destacarPares(palavra || no, "par");
    estado.voltarPainel = null;
    var contexto = {
      versao: versao, livro: estado.livro, cap: estado.cap, vers: linha ? +linha.getAttribute("data-v") : 0,
      palavra: palavra ? palavra.textContent : "", codigos: codigos
    };
    var posicao = posicaoDaPalavra(palavra, versao);
    if (posicao) { contexto.unidade = posicao.unidade; contexto.tv = posicao.tv; contexto.ordinal = posicao.ordinal; }
    abrirVerbete(codigos[0], contexto);
  }

  /** No painel "Original": o mesmo versículo na versão em leitura, quando ela tem números de Strong. */
  function htmlTraducaoNoOriginal(O, livro, cap, vers, letra) {
    var A = versaoAtual();
    if (!A || !A.strong || A.id === O.id || !A.livros[livro]) return "";
    var t = String(textoExibido(A, livro, cap, vers) || "").replace(/<f>[^<]*<\/f>/g, "");
    if (!t) return "";
    return '<p class="dica">Na ' + esc(A.sigla) + (A.strong_automatico ? " (ligações automáticas, aproximadas)" : "") + ":</p>" +
      '<div class="verso-traducao" lang="' + esc(A.idioma) + '"' + atributoDir(A) + ">" + Texto.strongParaHtml(t, letra, false) + "</div>" +
      '<p class="dica">Passe o mouse sobre uma palavra (no celular, toque nela): a correspondente fica destacada na outra língua.</p>';
  }

  /** Botões "Corrido / Interlinear" do painel Original. */
  function seletorModoOriginal() {
    function botao(valor, rotulo) {
      var ativo = !!prefs.interlinear === (valor === "interlinear");
      return '<button type="button" class="botao' + (ativo ? " ativo" : "") + '" data-original-modo="' + valor + '" aria-pressed="' + ativo + '">' + rotulo + "</button>";
    }
    return '<div class="seletor-obra" role="group" aria-label="Modo de exibição do original">' + botao("corrido", "Texto corrido") + botao("interlinear", "Palavra por palavra") + "</div>";
  }

  /** Modo interlinear: cada palavra original num bloco (palavra, transliteração, glosa em português, Strong).
      Hebraico da direita para a esquerda; os blocos quebram de linha no celular. */
  function htmlInterlinear(O, texto, letra, lex, glosas) {
    var blocos = Texto.palavrasOriginais(texto, letra).map(function (p) {
      var principal = p.codigos.length ? p.codigos[0].slice(1) : "";
      var e = principal && lex.verbetes ? lex.verbetes[principal] : null;
      // a glosa da FORMA (tabela curada) vale mais que a da palavra-base (dicionário de Strong)
      var glosa = Texto.glosaDaForma(glosas, letra, p.palavra) || Texto.glosaCurta(e, p.codigos[0]);
      var translit = e ? e[1] : "";
      var dados = p.codigos.length ? ' data-s="' + esc(p.codigos.join(" ")) + '"' : "";
      var rotulo = p.palavra + (glosa ? ", " + glosa : "");
      return (p.codigos.length ? '<button type="button" class="il-bloco w"' + dados + ' aria-label="' + esc(rotulo) + '">' : '<span class="il-bloco">') +
        '<span class="il-orig" lang="' + esc(O.idioma) + '">' + p.palavra + (p.depois ? '<span class="il-pont">' + esc(p.depois) + "</span>" : "") + "</span>" +
        '<span class="il-translit">' + esc(translit) + "</span>" +
        '<span class="il-glosa">' + esc(glosa) + "</span>" +
        '<span class="il-strong">' + esc(p.codigos.join(" ")) + "</span>" +
        (p.codigos.length ? "</button>" : "</span>");
    }).join("");
    return '<div class="interlinear" lang="' + esc(O.idioma) + '"' + atributoDir(O) + ">" + blocos + "</div>" +
      '<p class="dica">Tradução palavra por palavra: para as palavras mais comuns, uma tabela da IRVP dá o sentido da forma que está no versículo; nas outras, vem do dicionário de Strong e mostra o sentido da palavra-base, não da forma exata (tradução própria da IRVP, em revisão).</p>';
  }

  /** Mostra um versículo no texto original (TR no Novo Testamento, WLC no Antigo), com as
      palavras clicáveis. Serve para as versões sem números de Strong, como a Bíblia Livre. */
  function abrirOriginal(livro, cap, vers) {
    var letra = letraStrong(livro);
    var id = letra === "H" ? "wlc" : "tr";
    var ref = Refs.formatar({ livro: livro, cap: cap, vers: vers }, "curto");
    estado.voltarPainel = null;
    abrirPainel("original", "No original · " + ref, '<p class="dica">Carregando o texto original…</p>');
    var lexico = prefs.interlinear ? Biblia.carregarLexico(LEXICO_DA_LETRA[letra]).catch(function () { return null; }) : Promise.resolve(null);
    var glosasForma = prefs.interlinear ? Biblia.carregarGlosasForma().catch(function () { return null; }) : Promise.resolve(null);
    Promise.all([Biblia.carregarVersao(id), lexico, glosasForma]).then(function (r) {
      var O = r[0], lex = r[1], glosasF = r[2];
      if (estado.painel !== "original") return;
      var dados = O.livros[livro];
      var total = dados ? (dados.caps[cap - 1] || []).length : 0;
      var texto = dados ? textoExibido(O, livro, cap, vers).replace(/<f>[^<]*<\/f>/g, "") : "";
      estado.original = { versao: O, livro: livro, cap: cap, vers: vers };
      // Hebraico com numeração ajustada: número no texto hebraico, título do Salmo e versículo que está no anterior.
      var chaveO = Refs.chave(livro, cap, vers);
      var numHeb = O.original && O.original[chaveO];
      var tituloO = vers === 1 && O.titulos && O.titulos[chaveO];
      var junto = O.junto && O.junto[chaveO];
      var vazio = junto
        ? "No hebraico, este versículo faz parte de " + esc(Refs.formatar(Refs.deChave(junto), "curto")) + "."
        : "Este versículo não aparece no " + esc(O.sigla) + ".";
      var vizinho = function (v, rotulo) {
        return v >= 1 && v <= total ? '<button type="button" class="botao" data-original="' + livro + "." + cap + "." + v + '">' + rotulo + "</button>" : "<span></span>";
      };
      var interlinear = !!(prefs.interlinear && texto && lex);
      var html = seletorModoOriginal() +
        '<p class="dica">Toque numa palavra para abrir o dicionário de Strong.</p>' +
        (prefs.interlinear && !lex ? '<p class="aviso-fixo">Não foi possível carregar o dicionário para o interlinear (sem internet?). Mostrando o texto corrido.</p>' : "") +
        (tituloO ? '<p class="dica">Título do Salmo (no texto hebraico, é o versículo 1):</p><div class="verso-original titulo-original" lang="' + esc(O.idioma) + '"' + atributoDir(O) + ">" +
          htmlTitulo(O, livro, tituloO) + "</div>" : "") +
        (interlinear ? htmlInterlinear(O, texto, letra, lex, glosasF) :
          '<div class="verso-original" lang="' + esc(O.idioma) + '"' + atributoDir(O) + ">" +
          (texto ? Texto.strongParaHtml(texto, letra, prefs.strongNumeros) : '<span class="vazio">' + vazio + "</span>") + "</div>") +
        htmlTraducaoNoOriginal(O, livro, cap, vers, letra) +
        (numHeb ? '<p class="dica numero-hebraico">No texto hebraico, este é o versículo ' + esc(numHeb.split("+").join(" e ")) + ".</p>" : "") +
        '<div class="nav-original">' + vizinho(vers - 1, "‹ versículo " + (vers - 1)) + "<b>" + esc(O.sigla) + " · " + esc(ref) + "</b>" + vizinho(vers + 1, "versículo " + (vers + 1) + " ›") + "</div>" +
        (O.versificacao && O.versificacao !== "padrao" && O.nota_versificacao ? '<p class="aviso-versificacao">' + esc(O.nota_versificacao) + "</p>" : "") +
        '<p class="dica">' + esc(O.nome) + " (" + esc(O.licenca.nome) + "). " + (O.strong_credito ? esc(O.strong_credito) : "") + "</p>";
      abrirPainel("original", "No original · " + ref, html);
    }, function (erro) {
      if (estado.painel === "original") el.painelCorpo.innerHTML = '<p class="aviso-fixo">' + esc(erro.message) + "</p>";
    });
  }

  // ------------------------------------------------------------------ obras de estudo (confissões, catecismos)
  /** Painel "Estudo": a lista das obras (Westminster, Confissão Batista de 1689...). As que têm tradução aparecem uma só vez, em português. */
  function painelEstudo() {
    var lista = Biblia.obras.filter(function (o) { return !o.traducao || !fichaObra(o.traducao); });
    if (!lista.length) { abrirPainel("estudo", "Estudo", '<p class="aviso-fixo">Nenhuma obra de estudo neste aparelho.</p>'); return; }
    var atual = prefs.estudo;
    var itens = lista.map(function (o) {
      var continuar = atual && (atual.obra === o.id || atual.obra === o.original) && atual.titulo
        ? '<button type="button" class="link" data-secao="' + esc(o.id + "|" + atual.secao) + '">Continuar: ' + esc(atual.titulo) + "</button>" : "";
      return '<li class="ficha-obra"><button type="button" class="nome-obra" data-obra="' + esc(o.id) + '">' + esc(o.nome) + "</button>" +
        (o.original ? '<p class="selo-traducao">' + esc(o.selo) + ".</p>" : "") +
        "<p>" + esc(o.descricao) + "</p>" +
        "<p class=\"dica\">" + o.partes.map(function (pt) { return esc(pt.titulo) + " (" + pt.secoes + ")"; }).join(" · ") + "</p>" + continuar + "</li>";
    }).join("");
    abrirPainel("estudo", "Estudo",
      '<p class="dica">Padrões de fé da tradição reformada, com os versículos de prova: toque no número ao lado do texto para ver os versículos na versão que o senhor está lendo. ' +
      "Os textos em português são tradução própria da IRVP, em revisão; o original em inglês fica a um toque de distância. As confissões são apoio: a Escritura é a autoridade final.</p>" +
      '<ul class="lista-obras">' + itens +
      '<li class="ficha-dicionario"><button type="button" class="nome-obra" data-abrir-easton>Dicionário bíblico (Easton)</button>' +
      '<p class="selo-traducao">Tradução própria da IRVP, em revisão.</p>' +
      "<p>Explica pessoas, lugares, costumes e ensinos da Bíblia, com links para as passagens. É traduzido aos poucos: novos verbetes chegam a cada atualização.</p></li>" +
      '<li class="ficha-dicionario"><button type="button" class="nome-obra" data-abrir-topicos="torrey">Tópicos de Torrey</button>' +
      '<p class="selo-traducao">Tradução própria da IRVP, em revisão.</p>' +
      "<p>Procure um assunto, como oração ou perdão, e veja os versículos que tratam dele. Bom para o sermão, a EBD e os pequenos grupos.</p></li>" +
      '<li class="ficha-dicionario"><button type="button" class="nome-obra" data-abrir-topicos="nave">Tópicos de Nave</button>' +
      '<p class="selo-traducao">Tradução própria da IRVP, em revisão.</p>' +
      "<p>O índice de assuntos mais completo: mais de 5 mil temas, pessoas e lugares, com as passagens.</p></li></ul>");
  }

  function fichaObra(id) { return Biblia.obras.filter(function (o) { return o.id === id; })[0]; }

  /** Se a obra tem tradução para o português, devolve a ficha da tradução (a que o Estudo abre por padrão). */
  function fichaPadraoDaObra(id) {
    var ficha = fichaObra(id);
    return ficha && ficha.traducao && fichaObra(ficha.traducao) ? fichaObra(ficha.traducao) : ficha;
  }

  /** "Tradução própria da IRVP, em revisão" com o link para o original, quando a obra é uma tradução. */
  function seloDaTraducao(ficha, modo) {
    if (!ficha.original) return "";
    if (modo === "lado") {
      return '<p class="selo-traducao"><b>Duas colunas.</b> À esquerda, ' + esc(ficha.selo.charAt(0).toLowerCase() + ficha.selo.slice(1)) +
        "; à direita, o original em inglês, domínio público.</p>";
    }
    return '<p class="selo-traducao">' +
      (modo === "pt" ? "<b>" + esc(ficha.selo) + '.</b> <button type="button" class="link" data-modo-obra="en">Ver o original</button>'
        : "<b>Original em inglês.</b> A tradução em português é " + esc(ficha.selo.charAt(0).toLowerCase() + ficha.selo.slice(1)) +
          '. <button type="button" class="link" data-modo-obra="pt">Ver em português</button>') + "</p>";
  }

  /** Índice de uma obra: as partes e as seções (capítulos ou perguntas). */
  function abrirObra(id) {
    var ficha = fichaPadraoDaObra(id);
    if (!ficha) return;
    id = ficha.id;
    abrirPainel("estudo", ficha.nome_curto, '<p class="dica">Carregando…</p>');
    Biblia.carregarObra(id).then(function (obra) {
      if (estado.painel !== "estudo") return;
      var atual = prefs.estudo && prefs.estudo.obra === id ? prefs.estudo.secao : "";
      var partes = obra.partes.map(function (pt, i) {
        var temAtual = pt.secoes.some(function (sc) { return sc.id === atual; });
        return '<details class="parte-obra"' + (temAtual || (!atual && i === 0) || obra.partes.length === 1 ? " open" : "") + "><summary>" + esc(pt.titulo) +
          " <small>(" + pt.secoes.length + ")</small></summary><ol class=\"indice-obra\">" +
          pt.secoes.map(function (sc) {
            return '<li><button type="button" class="link' + (sc.id === atual ? " atual" : "") + '" data-secao="' + esc(id + "|" + sc.id) + '">' + esc(sc.titulo) + "</button></li>";
          }).join("") + "</ol></details>";
      }).join("");
      abrirPainel("estudo", ficha.nome_curto,
        '<p><button type="button" class="link" data-voltar-estudo>‹ Todas as obras</button></p>' +
        "<h3>" + esc(obra.nome) + "</h3>" + (ficha.original ? '<p class="selo-traducao"><b>' + esc(ficha.selo) + ".</b></p>" : "") + partes +
        '<p class="dica">' + esc(obra.licenca.credito) + ' <button type="button" class="link" data-sobre-ficha="licenca-obra-' + esc(id) + '">Licença</button></p>');
    }, function (erro) {
      if (estado.painel === "estudo") el.painelCorpo.innerHTML = '<p class="aviso-fixo">' + esc(erro.message) + "</p>";
    });
  }

  /** Modo de exibição das obras traduzidas: "pt" (padrão), "en" (original) ou "lado" (lado a lado, só no computador). */
  function modoDaObra() {
    var modo = estado.modoObra || "pt";
    if (modo === "lado" && !window.matchMedia("(min-width: 900px)").matches) modo = "pt";
    return modo;
  }

  /** O Peregrino e Manhã e Noite citam a Bíblia no meio do texto: cada referência vira um botão que abre a passagem. */
  function tocarReferencias(raizes, soCapitulo) {
    Array.prototype.forEach.call(raizes, function (raiz) {
      var nos = [], andar = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT), no;
      while ((no = andar.nextNode())) nos.push(no);
      nos.forEach(function (texto) {
        var resto = texto, lido = 0;
        Refs.localizar(texto.nodeValue, soCapitulo).forEach(function (a) {
          var meio = resto.splitText(a.inicio - lido);
          resto = meio.splitText(a.fim - a.inicio);
          lido = a.fim;
          var alvo = Refs.alvoDeReferencia(a.ref).alvo;
          var botao = document.createElement("button");
          botao.type = "button";
          botao.className = "link ref-obra";
          botao.setAttribute("data-ir", a.ref.livro + "." + a.ref.cap + (alvo.length ? "." + alvo[0] + "-" + alvo[alvo.length - 1] : ""));
          botao.textContent = meio.nodeValue;
          meio.parentNode.replaceChild(botao, meio);
        });
      });
    });
  }

  /** Uma seção (capítulo ou pergunta), com anterior e seguinte em toda a obra. */
  function abrirSecao(id, secaoId, prova) {
    var ficha = fichaPadraoDaObra(id);
    if (!ficha) return;
    id = ficha.id;
    var modo = ficha.original ? modoDaObra() : "pt";
    var carregar = [Biblia.carregarObra(id)];
    if (ficha.original && modo !== "pt") carregar.push(Biblia.carregarObra(ficha.original));
    Promise.all(carregar).then(function (obras) {
      var obra = obras[0], original = obras[1];
      var todas = [];
      obra.partes.forEach(function (pt) { pt.secoes.forEach(function (sc) { todas.push({ parte: pt, secao: sc }); }); });
      var i = 0;
      for (var k = 0; k < todas.length; k++) if (todas[k].secao.id === secaoId) { i = k; break; }
      var aqui = todas[i];
      var origem = null;      // a mesma seção no original (mesmo id)
      if (original) original.partes.forEach(function (pt) { pt.secoes.forEach(function (sc) { if (sc.id === aqui.secao.id) origem = sc; }); });
      estado.secaoObra = { obra: id, secao: aqui.secao.id, prova: null };
      prefs.estudo = { obra: id, secao: aqui.secao.id, titulo: aqui.secao.titulo };
      salvarPrefs();
      var vizinho = function (j, rotulo) {
        return todas[j] ? '<button type="button" class="botao" data-secao="' + esc(id + "|" + todas[j].secao.id) + '" title="' + esc(todas[j].secao.titulo) + '">' + rotulo + "</button>" : "<span></span>";
      };
      var navegacao = '<div class="nav-original">' + vizinho(i - 1, "‹ Anterior") +
        '<button type="button" class="link" data-obra="' + esc(id) + '">Índice</button>' + vizinho(i + 1, "Seguinte ›") + "</div>";
      var botaoModo = function (m, rotulo, extra) {
        return '<button type="button" class="botao' + (modo === m ? " ativo" : "") + (extra || "") + '" data-modo-obra="' + m + '" aria-pressed="' + (modo === m) + '">' + rotulo + "</button>";
      };
      var seletor = ficha.original
        ? '<div class="seletor-obra" role="group" aria-label="Idioma do texto">' + botaoModo("pt", "Português") + botaoModo("en", "Original (inglês)") +
          botaoModo("lado", "Lado a lado", " so-computador") + "</div>" + seloDaTraducao(ficha, modo === "pt" ? "pt" : modo === "lado" ? "lado" : "en") : "";
      var colunaPt = '<h3 class="titulo-secao-obra" lang="pt">' + esc(aqui.secao.titulo) + "</h3>" +
        '<div class="texto-obra" lang="pt">' + aqui.secao.html + "</div>";
      var colunaEn = origem ? '<h3 class="titulo-secao-obra" lang="en">' + esc(origem.titulo) + "</h3>" +
        '<div class="texto-obra" lang="en">' + origem.html + "</div>" : "";
      var texto;
      // As caixas "Atenção" da IRVP ficam no texto em português; no original em inglês elas vêm no alto, para quem lê só o inglês.
      var avisosPt = (aqui.secao.html.match(/<p class="aviso-doutrina"[^>]*>.*?<\/p>/g) || []).join("");
      if (modo === "en" && origem) texto = '<p class="dica">Original em inglês, domínio público, como foi publicado.</p>' + avisosPt + colunaEn;
      else if (modo === "lado" && origem) texto = '<div class="obra-lado"><div class="coluna-obra">' + colunaPt + '</div><div class="coluna-obra">' + colunaEn + "</div></div>";
      else texto = colunaPt;
      var credito = ficha.original
        ? "Tradução própria da IRVP (2026), em revisão; original em domínio público."
        : esc(obra.licenca.nome) + ".";
      var leitura = /^(peregrino|manha-noite)/.test(id);
      abrirPainel("estudo", ficha.nome_curto,
        seletor + navegacao +
        '<p class="dica parte-atual">' + esc(aqui.parte.titulo) + "</p>" + texto + navegacao +
        '<p class="dica">' + (leitura ? "Toque numa referência para abrir a passagem. " : "Versículos de prova: toque no número. ") + credito + ' <button type="button" class="link" data-sobre-ficha="licenca-obra-' + esc(id) + '">Licença e crédito</button></p>');
      el.painel.classList.toggle("largo", modo === "lado" && !!origem);
      el.painelCorpo.scrollTop = 0;
      if (leitura) tocarReferencias(el.painelCorpo.querySelectorAll(".texto-obra"));
      if (prova) {
        // vindo de "Confissões": mostra a nota de prova que cita o versículo
        var notas = el.painelCorpo.querySelectorAll(".texto-obra .prova");
        for (var q = 0; q < notas.length; q++) {
          if (notas[q].textContent.trim() === String(prova)) {
            notas[q].classList.add("realce-prova");
            notas[q].scrollIntoView({ block: "center" });
            break;
          }
        }
      }
    }, function (erro) {
      abrirPainel("estudo", ficha.nome_curto, '<p class="aviso-fixo">' + esc(erro.message) + "</p>");
    });
  }

  /** Abre (ou fecha) a caixa com os versículos de prova de uma nota, logo abaixo do parágrafo. */
  function alternarProvas(botao) {
    var bloco = botao.closest("p, li, td, h4") || botao.parentNode;
    var numero = botao.textContent.trim();
    var aberta = bloco.parentNode.querySelector('.caixa-provas[data-de="' + numero + '"]');
    if (aberta) {
      aberta.remove();
      botao.setAttribute("aria-expanded", "false");
      return;
    }
    var A = versaoAtual();
    var itens = botao.getAttribute("data-provas").split(";").filter(Boolean).map(function (texto) {
      var r = lerReferencia(texto);
      var chaves = chavesDaReferencia(r, A);
      var txt = A && A.livros[r.livro] ? textoDaReferencia(A, chaves) : "";
      var alvo = r.livro + "." + r.cap + "." + r.vers + (r.fim.livro === r.livro && r.fim.cap === r.cap && r.fim.vers !== r.vers ? "-" + r.fim.vers : "");
      return '<li><button type="button" class="resultado" data-ir="' + esc(alvo) + '"><span class="ref">' + esc(formatarReferencia(r)) + "</span> " +
        (txt ? '<span class="txt" lang="' + esc(A.idioma) + '"' + atributoDir(A) + ">" + txt + "</span>" : '<span class="txt vazio">(a ' + esc(A ? A.sigla : "versão") + " não tem este livro)</span>") +
        "</button></li>";
    }).join("");
    var caixa = document.createElement("div");
    caixa.className = "caixa-provas";
    caixa.setAttribute("data-de", numero);
    caixa.innerHTML = '<p class="dica">Prova ' + esc(numero) + " (" + esc(A ? A.sigla : "") + '):</p><ol class="lista-resultados">' + itens + "</ol>";
    bloco.parentNode.insertBefore(caixa, bloco.nextSibling);
    botao.setAttribute("aria-expanded", "true");
  }


  // ------------------------------------------------------------------ onde as confissões usam o versículo
  /** Painel "Confissões": do versículo (ou da seleção) para os pontos das obras que o citam como prova. */
  function painelConfissoes(livro, cap, selecao) {
    var versiculos = selecao && selecao.length ? selecao : [1];
    var ini = Math.min.apply(null, versiculos), fim = Math.max.apply(null, versiculos);
    var ref = Refs.formatar({ livro: livro, cap: cap, vers: ini, versFim: fim }, "curto");
    var titulo = "Confissões · " + ref;
    if (!Biblia.obras.length) { abrirPainel("confissoes", titulo, '<p class="aviso-fixo">As obras de estudo não estão neste aparelho.</p>'); return; }
    abrirPainel("confissoes", titulo, '<p class="dica">Procurando nas confissões…</p>');
    Biblia.carregarIndiceProvas().then(function (indice) {
      if (estado.painel !== "confissoes") return;
      var entradas = (indice.cap[livro + "." + cap] || []).filter(function (e) {
        return versiculos.some(function (v) { return e[0] <= v && v <= e[1]; });
      });
      var porRotulo = {}, ordem = [];
      entradas.forEach(function (e) {
        var g = porRotulo[e[2]];
        if (!g) { g = porRotulo[e[2]] = { r: e[2], nota: e[3], v1: e[0], v2: e[1], largo: e[1] - e[0] > 11 }; ordem.push(g); }
        else if (e[1] - e[0] < g.v2 - g.v1) { g.nota = e[3]; g.v1 = e[0]; g.v2 = e[1]; g.largo = e[1] - e[0] > 11; }
      });
      ordem.sort(function (a, b) { return a.largo - b.largo || a.r - b.r; });
      var itens = ordem.map(function (g) {
        var rot = indice.rotulos[g.r];
        var onde = g.v1 === g.v2 ? "v. " + g.v1 : "v. " + g.v1 + "-" + g.v2;
        return '<li><button type="button" class="resultado" data-secao="' + esc(indice.obras[rot[0]].id + "|" + rot[1]) + '" data-prova="' + g.nota + '">' +
          '<span class="ref">' + esc(rot[2]) + "</span> " + '<span class="txt">nota de prova ' + g.nota + " (" + esc(onde) + ")" + (g.largo ? " · trecho amplo" : "") + "</span></button></li>";
      }).join("");
      abrirPainel("confissoes", titulo,
        '<p class="dica"><b>As confissões são apoio, não autoridade:</b> a Escritura é a autoridade final. Os textos em português são tradução própria da IRVP, em revisão; no Estudo o original em inglês está a um toque de distância.</p>' +
        (itens ? "<p>Estes pontos citam " + esc(ref) + " como prova. Toque para abrir no Estudo, já na nota:</p>" +
          '<ol class="lista-resultados">' + itens + "</ol>"
          : '<p class="aviso-fixo">Nenhuma das confissões e obras do app cita ' + esc(ref) + " como versículo de prova.</p>"));
    }, function (erro) {
      if (estado.painel === "confissoes") el.painelCorpo.innerHTML = '<p class="aviso-fixo">' + esc(erro.message) + "</p>";
    });
  }

  // ------------------------------------------------------------------ Dicionário bíblico (Easton)
  var Easton = window.BibliaEaston;
  var FONTE_EASTON = "https://crosswire.org/sword/modules/ModInfo.jsp?modName=Easton";
  var LIMITE_EASTON = 80;      // verbetes mostrados por vez na lista (o resto vem em "Mostrar mais")

  /** Selo e crédito do Easton (o texto do selo vem dos dados). */
  function seloEaston(dados, original) {
    return '<p class="selo-traducao">' + (original
      ? "<b>Original em inglês, domínio público,</b> como foi publicado. A tradução é " + esc(dados.selo.charAt(0).toLowerCase() + dados.selo.slice(1)) +
        '. <button type="button" class="link" data-easton-original="pt">Ver em português</button>'
      : "<b>" + esc(dados.selo) + '.</b> <button type="button" class="link" data-easton-original="en">Ver original</button>') + "</p>";
  }

  function creditoEaston() {
    return '<p class="dica">Easton, <i>Illustrated Bible Dictionary</i>, 1897, domínio público. Texto digital: módulo SWORD "Easton", da CrossWire Bible Society (CCEL). ' +
      '<button type="button" class="link" data-sobre-ficha="licenca-easton">Licença e crédito</button></p>';
  }

  /** Painel com a busca e a lista dos verbetes do Dicionário bíblico (Easton). */
  function painelEaston() {
    var titulo = "Dicionário bíblico (Easton)";
    abrirPainel("easton", titulo, '<p class="dica">Abrindo o dicionário…</p>');
    Biblia.carregarEaston().then(function (dados) {
      if (estado.painel !== "easton") return;
      var antigo = estado.easton;
      var E = estado.easton = antigo && antigo.dados === dados ? antigo : { dados: dados, ordenados: Easton.ordenar(dados.verbetes), por: Easton.indexar(dados), busca: "", limite: LIMITE_EASTON };
      E.aberto = null; E.pilha = []; E.original = false;
      abrirPainel("easton", titulo,
        '<p class="dica">Explica pessoas, lugares, costumes e ensinos da Bíblia. Procure pelo nome em português ou em inglês; as passagens sublinhadas dentro do texto abrem a Bíblia.</p>' +
        seloEaston(dados, false).replace(/ <button.*?<\/button>/, "") +
        '<p class="contagem-easton" id="easton-contagem"><b>' + esc(Easton.contagem(dados)) + '.</b> Os outros estão sendo traduzidos e chegam nas próximas atualizações.</p>' +
        '<form class="busca-easton" id="easton-form" role="search"><label for="easton-busca">Procurar verbete</label>' +
        '<input type="search" id="easton-busca" autocomplete="off" placeholder="Ex.: justificação, grace, Moisés" value="' + esc(E.busca) + '"></form>' +
        '<p class="dica" id="easton-resumo" aria-live="polite"></p><ul class="lista-easton" id="easton-lista"></ul>' + creditoEaston(),
        function (corpo) {
          var campo = corpo.querySelector("#easton-busca");
          corpo.querySelector("#easton-form").addEventListener("submit", function (e) { e.preventDefault(); });
          campo.addEventListener("input", function () { E.busca = campo.value; E.limite = LIMITE_EASTON; preencherListaEaston(); });
          preencherListaEaston();
        });
    }, function (erro) {
      if (estado.painel === "easton") el.painelCorpo.innerHTML = '<p class="aviso-fixo">' + esc(erro.message) + " Sem internet, o dicionário só abre se já foi aberto antes neste aparelho.</p>";
    });
  }

  /** Desenha a lista conforme a busca (até o limite, com "Mostrar mais"). */
  function preencherListaEaston() {
    var E = estado.easton, lista = document.getElementById("easton-lista"), resumo = document.getElementById("easton-resumo");
    if (!E || !lista) return;
    var r = Easton.buscar(E.dados, E.ordenados, E.busca);
    var itens = r.traduzidos.slice(0, E.limite).map(function (v) {
      return '<li><button type="button" class="link" data-easton="' + esc(v[0]) + '"><b>' + esc(v[1]) + "</b>" +
        (Texto.normalizar(v[1]) !== Texto.normalizar(v[2]) ? ' <small lang="en">(' + esc(v[2]) + ")</small>" : "") + "</button></li>";
    });
    var mais = r.traduzidos.length > E.limite
      ? '<li><button type="button" class="botao" data-easton-mais>Mostrar mais (faltam ' + Easton.numero(r.traduzidos.length - E.limite) + ")</button></li>" : "";
    var faltam = E.busca.trim() ? r.faltam.slice(0, 20).map(function (id) {
      return '<li class="falta-easton"><button type="button" class="link" data-easton-falta="' + esc(id) + '">' + esc(Easton.tituloDoId(id)) +
        ' <small lang="en">(em inglês)</small> <small>ainda em tradução</small></button></li>';
    }) : [];
    lista.innerHTML = itens.join("") + mais + faltam.join("");
    resumo.textContent = E.busca.trim()
      ? (r.traduzidos.length ? r.traduzidos.length + (r.traduzidos.length === 1 ? " verbete encontrado." : " verbetes encontrados.") : "Nenhum verbete traduzido com esse nome.") +
        (r.faltam.length ? " " + r.faltam.length + " ainda em tradução." : "")
      : "";
  }

  /** Abre um verbete; "original" mostra o inglês. */
  function abrirVerbeteEaston(id, original) {
    var E = estado.easton, v = E && E.por[id];
    if (!v) { aviso("Verbete ainda em tradução: " + Easton.tituloDoId(id) + ". Ele chega nas próximas atualizações.", 5000); return; }
    E.aberto = id; E.original = !!original;
    var montar = function (html, falhou) {
      if (estado.painel !== "easton" || E.aberto !== id) return;
      var anterior = E.pilha.length ? E.por[E.pilha[E.pilha.length - 1]] : null;
      var nav = '<p class="nav-easton"><button type="button" class="link" data-easton-lista>‹ Todos os verbetes</button>' +
        (anterior ? ' <button type="button" class="link" data-easton-voltar>‹ Voltar a ' + esc(anterior[1]) + "</button>" : "") + "</p>";
      abrirPainel("easton", "Dicionário bíblico (Easton)",
        nav + '<h3 class="titulo-easton">' + esc(v[1]) + (Texto.normalizar(v[1]) !== Texto.normalizar(v[2]) ? ' <small lang="en">(' + esc(v[2]) + ")</small>" : "") + "</h3>" +
        seloEaston(E.dados, !!original) +
        (v[4] ? '<p class="aviso-doutrina" role="note"><b>Atenção:</b> ' + esc(v[4]) + "</p>" : "") +
        (falhou ? '<p class="aviso-fixo">' + esc(falhou) + "</p>" :
          '<div class="texto-obra texto-easton" lang="' + (original ? "en" : "pt-BR") + '">' + html + "</div>") + creditoEaston(),
        function (corpo) {
          corpo.querySelectorAll(".texto-easton a.ref[data-ref]").forEach(function (a) {
            var r = Easton.alvoDoCodigo(a.getAttribute("data-ref")), livro = r && Livros.porId(r.livro);
            if (!livro) return;
            a.setAttribute("href", "#/" + r.livro + "/" + Math.min(r.cap, livro.capitulos) + (r.alvo.length ? "/" + Refs.alvoParaHash(r.alvo, r.fim) : ""));
            a.setAttribute("title", "Abrir " + livro.nome + " " + r.cap + (r.alvo.length ? "." + r.alvo[0] : "") + " na Bíblia");
          });
          corpo.querySelectorAll(".texto-easton a.xref[data-verbete]").forEach(function (a) {
            var alvo = a.getAttribute("data-verbete");
            a.setAttribute("href", "#");
            a.setAttribute("title", E.por[alvo] ? "Abrir o verbete" : "Verbete ainda em tradução");
            if (!E.por[alvo]) a.classList.add("em-traducao");
          });
        });
      el.painelCorpo.scrollTop = 0;
    };
    if (!original) { montar(v[3]); return; }
    Biblia.carregarEastonEn().then(function (en) {
      montar(en[id] || "", en[id] ? "" : "O original em inglês deste verbete não está neste aparelho.");
    }, function (erro) { montar("", erro.message + " Sem internet, o original só abre se já foi aberto antes neste aparelho."); });
  }

  /** Cliques dentro do Dicionário bíblico. Devolve true se tratou o clique (vem antes do tratamento do Strong,
      que também usa data-verbete). */
  function cliqueEaston(alvo, e) {
    var E = estado.easton;
    var abrir = alvo.closest("[data-abrir-easton]");
    if (abrir) { painelEaston(); return true; }
    if (estado.painel !== "easton" || !E) return false;
    var botao = alvo.closest("[data-easton]");
    if (botao) { E.pilha = []; abrirVerbeteEaston(botao.getAttribute("data-easton"), false); return true; }
    var falta = alvo.closest("[data-easton-falta]");
    if (falta) { aviso("Verbete ainda em tradução: " + Easton.tituloDoId(falta.getAttribute("data-easton-falta")) + ". Ele chega nas próximas atualizações.", 5000); return true; }
    if (alvo.closest("[data-easton-mais]")) { E.limite += LIMITE_EASTON * 2; preencherListaEaston(); return true; }
    if (alvo.closest("[data-easton-lista]")) { E.pilha = []; E.aberto = null; painelEaston(); return true; }
    if (alvo.closest("[data-easton-voltar]")) { var volta = E.pilha.pop(); if (volta) abrirVerbeteEaston(volta, false); return true; }
    var troca = alvo.closest("[data-easton-original]");
    if (troca) { abrirVerbeteEaston(E.aberto, troca.getAttribute("data-easton-original") === "en"); return true; }
    var xref = alvo.closest(".texto-easton a.xref[data-verbete]");
    if (xref) {
      e.preventDefault();
      var destino = xref.getAttribute("data-verbete");
      if (!E.por[destino]) { aviso("Verbete ainda em tradução: " + (xref.textContent || Easton.tituloDoId(destino)) + ". Ele chega nas próximas atualizações.", 5000); return true; }
      if (E.aberto) E.pilha.push(E.aberto);
      abrirVerbeteEaston(destino, E.original);
      return true;
    }
    var ref = alvo.closest(".texto-easton a.ref[data-ref]");
    if (ref) {
      e.preventDefault();
      var r = Easton.alvoDoCodigo(ref.getAttribute("data-ref")), livro = r && Livros.porId(r.livro);
      if (!livro) { aviso("Essa passagem não está na Bíblia protestante.", 4000); return true; }
      if (ehCelular()) fecharPainel();
      navegar(r.livro, Math.min(r.cap, livro.capitulos), r.alvo, false, r.fim);
      return true;
    }
    return false;
  }

  // ------------------------------------------------------------------ Tópicos (Torrey e Nave)
  var TOPICOS = {
    torrey: { nome: "Tópicos de Torrey", credito: 'R. A. Torrey, <i>New Topical Textbook</i>, domínio público. Texto digital: módulo SWORD "Torrey", da CrossWire Bible Society.' },
    nave: { nome: "Tópicos de Nave", credito: 'O. J. Nave, <i>Nave\'s Topical Bible</i>, domínio público. Texto digital: módulo SWORD "Nave", da CrossWire Bible Society (CCEL).',
      nota: "Índice temático de autor metodista; leia cada passagem no seu contexto.",
      avisos: {   // pelo título em inglês do assunto; aprovados pelo Pr. Gustavo em 28/12/2026
        "Will": "O ser humano escolhe de fato, mas, caído, não tem capacidade de se converter por si mesmo (Confissão Batista de 1689, cap. 9).",
        "Salvation": "Fé e arrependimento são necessários, mas são dons da graça; a justificação não se baseia neles como mérito (Confissão Batista de 1689, caps. 11, 14 e 15).",
        "Apostasy": "Os verdadeiros crentes podem cair em pecado grave, mas não perdem a salvação final (Confissão Batista de 1689, cap. 17).",
        "Backsliders": "Os verdadeiros crentes podem cair em pecado grave, mas não perdem a salvação final (Confissão Batista de 1689, cap. 17).",
        "Regeneration": "O exemplo do rei Saul é discutível: a mudança de coração em 1 Samuel 10.9 não deve ser entendida necessariamente como regeneração."
      } }
  };
  var LIMITE_TOPICOS = 200;    // assuntos mostrados por vez (o Nave tem mais de 5 mil)

  function creditoTopicos(id) {
    var t = TOPICOS[id];
    return (t.nota ? '<p class="dica nota-topicos">' + t.nota + "</p>" : "") + '<p class="dica">' + t.credito + "</p>";
  }

  /** Painel com a busca (em português ou inglês) e a lista dos assuntos. */
  function painelTopicos(id) {
    var titulo = TOPICOS[id].nome;
    abrirPainel("topicos", titulo, '<p class="dica">Abrindo os tópicos…</p>');
    Biblia.carregarTopicos(id).then(function (dados) {
      if (estado.painel !== "topicos") return;
      var T = estado.topicos;
      if (!T || T.dados !== dados) {
        var linhas = dados.assuntos.map(function (a, i) { return [String(i), a[0], a[1]]; });
        T = estado.topicos = { dados: dados, ordenados: Easton.ordenar(linhas), busca: "", limite: LIMITE_TOPICOS };
      }
      abrirPainel("topicos", titulo,
        '<p class="dica">Escolha um assunto para ver os versículos. Toque numa passagem para abri-la na Bíblia.</p>' +
        '<p class="selo-traducao"><b>' + esc(dados.selo) + ".</b></p>" +
        '<form class="busca-easton" id="topicos-form" role="search"><label for="topicos-busca">Procurar assunto</label>' +
        '<input type="search" id="topicos-busca" autocomplete="off" placeholder="Ex.: oração, perdão, faith" value="' + esc(T.busca) + '"></form>' +
        '<p class="dica" id="topicos-resumo" aria-live="polite"></p><ul class="lista-easton" id="topicos-lista"></ul>' + creditoTopicos(id),
        function (corpo) {
          var campo = corpo.querySelector("#topicos-busca");
          corpo.querySelector("#topicos-form").addEventListener("submit", function (e) { e.preventDefault(); });
          campo.addEventListener("input", function () { T.busca = campo.value; T.limite = LIMITE_TOPICOS; preencherListaTopicos(); });
          preencherListaTopicos();
        });
    }, function (erro) {
      if (estado.painel === "topicos") el.painelCorpo.innerHTML = '<p class="aviso-fixo">' + esc(erro.message) + " Sem internet, os tópicos só abrem se já foram abertos antes neste aparelho.</p>";
    });
  }

  function preencherListaTopicos() {
    var T = estado.topicos, lista = document.getElementById("topicos-lista");
    if (!T || !lista) return;
    var r = Easton.buscar({ faltam: [] }, T.ordenados, T.busca).traduzidos;
    lista.innerHTML = r.slice(0, T.limite).map(function (v) {
      return '<li><button type="button" class="link" data-topico="' + v[0] + '"><b>' + esc(v[1]) + "</b></button></li>";
    }).join("") + (r.length > T.limite
      ? '<li><button type="button" class="botao" data-topicos-mais>Mostrar mais (faltam ' + Easton.numero(r.length - T.limite) + ")</button></li>" : "");
    document.getElementById("topicos-resumo").textContent = !T.busca.trim() ? r.length + " assuntos."
      : r.length === 0 ? "Nenhum assunto com esse nome." : r.length === 1 ? "1 assunto encontrado." : r.length + " assuntos encontrados.";
  }

  function abrirTopico(indice) {
    var a = estado.topicos.dados.assuntos[indice];
    var itens = a[2].map(function (item) {
      var refs = item[2].map(function (ref, i) {
        // ref[2]: passagem paralela ("Gn 12.3, com At 3.25")
        var antes = i ? (ref[2] ? " — com " : "; ") : "";
        var r = Easton.alvoDoCodigo(ref[0]), livro = r && Livros.porId(r.livro);
        if (!livro) return antes + esc(ref[1]);
        var hash = "#/" + r.livro + "/" + r.cap + (r.alvo.length ? "/" + Refs.alvoParaHash(r.alvo, r.fim) : "");
        return antes + '<a class="ref" data-topico-ref="' + esc(ref[0]) + '" href="' + esc(hash) + '">' + esc(ref[1]) + "</a>";
      }).join("");
      return '<li class="item-topico nivel-' + item[0] + '"><span class="txt-topico">' + esc(item[1]) + "</span>" + (refs ? '<span class="refs-topico">' + refs + "</span>" : "") + "</li>";
    }).join("");
    var aviso = (TOPICOS[estado.topicos.dados.id].avisos || {})[a[1]];
    abrirPainel("topicos", TOPICOS[estado.topicos.dados.id].nome,
      '<p class="nav-easton"><button type="button" class="link" data-topicos-lista>‹ Todos os assuntos</button></p>' +
      '<h3 class="titulo-easton">' + esc(a[0]) + ' <small lang="en">(' + esc(a[1]) + ")</small></h3>" +
      (aviso ? '<p class="aviso-doutrina"><b>Atenção:</b> ' + esc(aviso) + "</p>" : "") +
      '<ul class="itens-topico">' + itens + "</ul>" + creditoTopicos(estado.topicos.dados.id));
    // Alguns itens citam a passagem dentro do próprio texto ("Ed 7", "At 26:2,3").
    tocarReferencias(el.painelCorpo.querySelectorAll(".txt-topico"), true);
    el.painelCorpo.scrollTop = 0;
  }

  /** Cliques nos Tópicos. Devolve true se tratou o clique. */
  function cliqueTopicos(alvo, e) {
    var abrir = alvo.closest("[data-abrir-topicos]");
    if (abrir) { painelTopicos(abrir.getAttribute("data-abrir-topicos")); return true; }
    if (estado.painel !== "topicos" || !estado.topicos) return false;
    var botao = alvo.closest("[data-topico]");
    if (botao) { abrirTopico(+botao.getAttribute("data-topico")); return true; }
    if (alvo.closest("[data-topicos-lista]")) { painelTopicos(estado.topicos.dados.id); return true; }
    if (alvo.closest("[data-topicos-mais]")) { estado.topicos.limite += LIMITE_TOPICOS * 2; preencherListaTopicos(); return true; }
    var ref = alvo.closest("a[data-topico-ref]");
    if (ref) {
      e.preventDefault();
      var r = Easton.alvoDoCodigo(ref.getAttribute("data-topico-ref"));
      if (ehCelular()) fecharPainel();
      navegar(r.livro, r.cap, r.alvo, false, r.fim);
      return true;
    }
    return false;
  }

  // ------------------------------------------------------------------ comentários (Calvino, Matthew Henry, Gill)
  /** "3.16" -> 3016 (para comparar posições no livro). */
  function posicaoCV(texto) { var p = texto.split("."); return +p[0] * 1000 + +p[1]; }

  /** Rótulo de uma faixa do comentário: "Jo 3.16", "Jo 3.16-18" ou "Sl 22.1-23.2". */
  function rotuloFaixaComentario(livro, faixa) {
    var a = faixa[0].split("."), b = faixa[1].split(".");
    return Refs.formatar({ livro: livro, cap: +a[0], vers: +a[1], capFim: +b[0], versFim: +b[1] }, "curto");
  }

  /** Obra de comentário para o livro: a que a pessoa escolheu; senão Calvino, quando comenta o livro,
      senão a seguinte na ordem do catálogo (Matthew Henry, depois Gill). */
  function fichaDoComentario(livro) {
    var lista = Biblia.comentarios;
    var escolhida = lista.filter(function (c) { return c.id === estado.obraComentario; })[0];
    if (escolhida) return escolhida;
    return lista.filter(function (c) { return Biblia.partesComentario(c.id, livro).length; })[0] || lista[0];
  }

  /** Botões para trocar de obra no painel Comentário (Calvino / Matthew Henry / Gill). */
  function seletorDeObra(ficha, livro) {
    if (Biblia.comentarios.length < 2) return "";
    return '<div class="seletor-obra" role="group" aria-label="Obra de comentário">' + Biblia.comentarios.map(function (c) {
      var tem = Biblia.partesComentario(c.id, livro).length > 0;
      return '<button type="button" class="botao' + (c.id === ficha.id ? " ativo" : "") + '" data-comentario-obra="' + esc(c.id) + '" aria-pressed="' + (c.id === ficha.id) + '"' +
        (tem ? "" : ' title="' + esc(c.nome_curto) + ' não comenta este livro"') + ">" + esc(c.nome_curto) + (tem ? "" : " (não há)") + "</button>";
    }).join("") + "</div>";
  }

  /** O livro tem tradução portuguesa do comentário (e a pessoa não pediu o original)? */
  function comentarioEmPortugues(ficha, livro) {
    return Biblia.partesComentarioPt(ficha.id, livro).length > 0 && estado.comentarioLingua !== "en";
  }

  /** Selo da tradução, com o botão para alternar entre o português e o original em inglês. */
  function seloDoComentario(ficha, livro) {
    if (!Biblia.partesComentarioPt(ficha.id, livro).length) return "";
    if (comentarioEmPortugues(ficha, livro)) {
      return '<p class="selo-traducao"><b>' + esc(ficha.selo_pt || "Tradução própria da IRVP, em revisão") + '.</b> <button type="button" class="link" data-comentario-lingua="en">Ver original</button></p>';
    }
    return '<p class="selo-traducao">Original em inglês (Calvin Translation Society). <button type="button" class="link" data-comentario-lingua="pt">Ver em português</button></p>';
  }

  /** Aviso fixo das obras em inglês; o de Matthew Henry lembra que ele batizava crianças; o de Gill, o hipercalvinismo. */
  function avisoDaObra(ficha, livro) {
    if (comentarioEmPortugues(ficha, livro)) return seloDoComentario(ficha, livro);
    return seloDoComentario(ficha, livro) + '<p class="dica">Texto em inglês, como foi publicado.' +
      (ficha.id === "henry" ? " Henry era presbiteriano e batizava crianças: leia como apoio, não como doutrina da igreja." : "") +
      (ficha.id === "gill" ? " Gill, batista calvinista, é acusado de tender ao hipercalvinismo (reticente com o convite do Evangelho a todos): leia esse ponto com discernimento." : "") + "</p>";
  }

  /** Painel com o comentário sobre o versículo (ou o trecho que o inclui), na obra escolhida. */
  function painelComentario(livro, cap, vers) {
    var ficha = fichaDoComentario(livro);
    var ref = Refs.formatar({ livro: livro, cap: cap, vers: vers }, "curto");
    if (!ficha) { abrirPainel("comentario", "Comentário", '<p class="aviso-fixo">Os comentários não estão neste aparelho.</p>'); return; }
    estado.comentarioAlvo = { livro: livro, cap: cap, vers: vers };
    var titulo = ficha.nome_curto + " · " + ref;
    var partes = Biblia.partesComentario(ficha.id, livro);
    if (!partes.length) {
      var nome = Livros.porId(livro) ? Livros.porId(livro).nome : livro;
      abrirPainel("comentario", titulo, seletorDeObra(ficha, livro) + '<p class="aviso-fixo">' + esc(ficha.nome_curto) + " não deixou comentário sobre " + esc(nome) + ".</p>" + creditoComentario(ficha));
      return;
    }
    // a parte que contém o capítulo (ou a última que começa antes dele)
    var i = 0;
    partes.forEach(function (p, n) { if (p.de <= cap) i = n; });
    if (estado.painel !== "comentario") abrirPainel("comentario", titulo, '<p class="dica">Carregando o comentário…</p>');
    Biblia.carregarParteComentario(ficha.id, livro, i).then(function (faixas) {
      var alvo = cap * 1000 + vers;
      var k = -1;
      faixas.forEach(function (fx, n) { if (posicaoCV(fx[0]) <= alvo) k = n; });
      var semProprio = k < 0 || posicaoCV(faixas[k][1]) < alvo;
      if (k < 0) k = 0;
      if (semProprio) { painelSemComentario(ficha, livro, partes, i, k, ref, titulo); return; }
      mostrarFaixaComentario(ficha, livro, i, k, null, true);
    }, function (erro) {
      if (estado.painel === "comentario") el.painelCorpo.innerHTML = '<p class="aviso-fixo">' + esc(erro.message) + "</p>";
    });
  }

  /** Nenhum comentário cobre o versículo: diz isso com clareza. O trecho mais próximo só
      aparece se a pessoa pedir, com aviso de que é de outro lugar (nunca como se fosse do versículo). */
  function painelSemComentario(ficha, livro, partes, i, k, ref, titulo) {
    var nome = Livros.porId(livro).nome;
    var cobre = partes[0].de === partes[partes.length - 1].ate ? "o capítulo " + partes[0].de : "os capítulos " + partes[0].de + " a " + partes[partes.length - 1].ate;
    Biblia.carregarParteComentario(ficha.id, livro, i).then(function (faixas) {
      var proximo = rotuloFaixaComentario(livro, faixas[k]);
      estado.comentario = { ficha: ficha, livro: livro, i: i, k: k };
      abrirPainel("comentario", titulo, seletorDeObra(ficha, livro) +
        '<p class="aviso-fixo">Comentário de ' + esc(ficha.nome_curto) + " não disponível nesta fonte para " + esc(ref) + ".</p>" +
        '<p class="dica">Os comentários desta fonte cobrem, em ' + esc(nome) + ", " + esc(cobre) + ". " +
        "Isso não quer dizer que o autor não tenha escrito sobre o texto: pode ser uma lacuna da edição digital que usamos.</p>" +
        '<p class="linha-todos"><button type="button" class="botao" data-comentario-proximo="' + i + "," + k + "," + esc(ref) + '">Ver o trecho mais próximo (' + esc(proximo) + ")</button></p>" +
        creditoComentario(ficha));
    }, function (erro) {
      if (estado.painel === "comentario") el.painelCorpo.innerHTML = '<p class="aviso-fixo">' + esc(erro.message) + "</p>";
    });
  }

  function creditoComentario(ficha) {
    return '<p class="dica">' + esc(ficha.licenca.credito) + ' <button type="button" class="link" data-sobre-ficha="licenca-com-' + esc(ficha.id) + '">Licença e fonte</button></p>';
  }

  /** Mostra a faixa k da parte i; k fora da parte passa para a parte vizinha. semProprioPara: referência sem comentário próprio. */
  function mostrarFaixaComentario(ficha, livro, i, k, semProprioPara, manterAlvo) {
    var partes = Biblia.partesComentario(ficha.id, livro);
    Biblia.carregarParteComentario(ficha.id, livro, i).then(function (faixas) {
      if (k < 0 && i > 0) {
        return Biblia.carregarParteComentario(ficha.id, livro, i - 1).then(function (ant) { mostrarFaixaComentario(ficha, livro, i - 1, ant.length - 1); });
      }
      if (k >= faixas.length && i < partes.length - 1) { mostrarFaixaComentario(ficha, livro, i + 1, 0); return; }
      k = Math.max(0, Math.min(k, faixas.length - 1));
      var fx = faixas[k];
      var rotulo = rotuloFaixaComentario(livro, fx);
      var temAnterior = k > 0 || i > 0;
      var temSeguinte = k < faixas.length - 1 || i < partes.length - 1;
      estado.comentario = { ficha: ficha, livro: livro, i: i, k: k, semProprio: semProprioPara };
      var a = fx[0].split("."), b = fx[1].split(".");
      var irTexto = livro + "." + a[0] + "." + a[1] + (a[0] === b[0] && a[1] !== b[1] ? "-" + b[1] : "");
      if (!manterAlvo) estado.comentarioAlvo = { livro: livro, cap: +a[0], vers: +a[1] };   // ao trocar de obra, volta ao versículo pedido
      var temPt = Biblia.partesComentarioPt(ficha.id, livro).length > 0;
      var emPt = comentarioEmPortugues(ficha, livro);
      return (temPt ? Biblia.carregarParteComentarioPt(ficha.id, livro, i) : Promise.resolve(null)).then(function (faixasPt) {
        var fxPt = faixasPt && faixasPt[k] && faixasPt[k][0] === fx[0] && faixasPt[k][1] === fx[1] ? faixasPt[k] : null;
        if (temPt && !fxPt) throw new Error("A tradução em português deste trecho não bate com o original.");
        var corpoHtml = fx[2];
        if (fxPt) {
          if (emPt) corpoHtml = fxPt[2];
          else {                                  // no original, a caixa "Atenção" da IRVP continua no alto
            var caixa = /^<p class="aviso-doutrina"[^>]*>.*?<\/p>/.exec(fxPt[2]);
            if (caixa) corpoHtml = caixa[0] + corpoHtml;
          }
        }
        var html = seletorDeObra(ficha, livro) + avisoDaObra(ficha, livro) + '<div class="nav-original">' +
          (temAnterior ? '<button type="button" class="botao" data-comentario-passo="-1">‹ anterior</button>' : "<span></span>") +
          "<b>" + esc(rotulo) + "</b>" +
          (temSeguinte ? '<button type="button" class="botao" data-comentario-passo="1">seguinte ›</button>' : "<span></span>") + "</div>" +
          (semProprioPara ? '<p class="aviso-fixo">' + esc(ficha.nome_curto) + " não tem comentário próprio para " + esc(semProprioPara) + ". Este é apenas o trecho mais próximo, de outro lugar do livro; não é comentário sobre " + esc(semProprioPara) + ".</p>" : "") +
          '<p class="linha-todos"><button type="button" class="botao" data-ir="' + esc(irTexto) + '">Ler ' + esc(rotulo) + " no texto</button></p>" +
          '<div class="texto-obra texto-comentario" lang="' + (emPt ? "pt-BR" : esc(ficha.idioma || "en")) + '">' + corpoHtml + "</div>" +
          creditoComentario(ficha);
        abrirPainel("comentario", ficha.nome_curto + " · " + rotulo, html);
        el.painelCorpo.scrollTop = 0;
      });
    }).catch(function (erro) {
      if (estado.painel === "comentario") el.painelCorpo.innerHTML = '<p class="aviso-fixo">' + esc(erro.message) + "</p>";
    });
  }

  // ------------------------------------------------------------------ referências cruzadas
  /** "PRO.8.22-30", "PRO.8.22-9.3" ou "GEN.1.1-EXO.1.2" -> {livro, cap, vers, fim: {livro, cap, vers}}. */
  function lerReferencia(texto) {
    var partes = texto.split("-");
    var ini = Refs.deChave(partes[0]);
    var fim = { livro: ini.livro, cap: ini.cap, vers: ini.vers };
    if (partes[1]) {
      var p = partes[1].split(".");
      if (p.length === 3) fim = { livro: p[0], cap: +p[1], vers: +p[2] };
      else if (p.length === 2) fim = { livro: ini.livro, cap: +p[0], vers: +p[1] };
      else fim = { livro: ini.livro, cap: ini.cap, vers: +p[0] };
    }
    ini.fim = fim;
    return ini;
  }

  function formatarReferencia(r) {
    var f = r.fim;
    var ini = Refs.formatar(r, "curto");
    if (f.livro !== r.livro) return ini + " – " + Refs.formatar(f, "curto");
    if (f.cap !== r.cap) return ini + "–" + f.cap + "." + f.vers;
    return f.vers !== r.vers ? ini + "-" + f.vers : ini;
  }

  /** Chaves dos versículos de uma referência (até 60), na versão dada. */
  function chavesDaReferencia(r, versao) {
    var chaves = [];
    var livro = r.livro, cap = r.cap, vers = r.vers;
    var dados = versao && versao.livros[livro];
    for (var i = 0; i < 60; i++) {
      chaves.push(Refs.chave(livro, cap, vers));
      if (livro === r.fim.livro && cap === r.fim.cap && vers === r.fim.vers) break;
      var total = dados && dados.caps[cap - 1] ? dados.caps[cap - 1].length : (Livros.porId(livro) ? 200 : 0);
      if (vers < total) vers++;
      else if (dados && cap < dados.caps.length) { cap++; vers = 1; }
      else break;
    }
    return chaves;
  }

  /** Texto da referência na versão em leitura (até 3 versículos; depois, "…"). */
  function textoDaReferencia(versao, chaves) {
    var partes = [];
    for (var i = 0; i < chaves.length && i < 3; i++) {
      var r = Refs.deChave(chaves[i]);
      var t = textoExibido(versao, r.livro, r.cap, r.vers);
      if (t) partes.push(Texto.removerStrong(t.replace(/<f>[^<]*<\/f>/g, "")));
    }
    return partes.join(" ") + (chaves.length > 3 ? " …" : "");
  }

  /** Painel com as referências cruzadas de um versículo (OpenBible.info, a maior parte do TSK),
      na ordem dos votos (as mais fortes primeiro), com o texto na versão em leitura. */
  function painelReferencias(livro, cap, vers, limite) {
    limite = limite || 20;
    var ficha = Biblia.fichaReferencias();
    var ref = Refs.formatar({ livro: livro, cap: cap, vers: vers }, "curto");
    var titulo = "Referências · " + ref;
    if (!ficha) { abrirPainel("referencias", titulo, '<p class="aviso-fixo">As referências cruzadas não estão neste aparelho.</p>'); return; }
    if (estado.painel !== "referencias") abrirPainel("referencias", titulo, '<p class="dica">Carregando as referências…</p>');
    Biblia.carregarReferencias(livro).then(function (dados) {
      var A = versaoAtual();
      var lista = (dados[cap + "." + vers] || "").split("|").filter(Boolean);
      estado.referencias = { livro: livro, cap: cap, vers: vers, limite: limite };
      var conj = {};   // abrirPainel limpa estado.conjuntos: guarda aqui e passa depois
      var total = Livros.porId(livro) ? ((A && A.livros[livro] && A.livros[livro].caps[cap - 1]) || []).length : 0;
      var vizinho = function (v, rotulo) {
        return v >= 1 && v <= total ? '<button type="button" class="botao" data-referencias="' + livro + "." + cap + "." + v + '">' + rotulo + "</button>" : "<span></span>";
      };
      var todas = [];
      var itens = lista.slice(0, limite).map(function (texto, i) {
        var r = lerReferencia(texto);
        var chaves = chavesDaReferencia(r, A);
        var token = "r" + i;
        var rotulo = formatarReferencia(r);
        conj[token] = { chaves: chaves, descricao: rotulo };
        var txt = A && A.livros[r.livro] ? textoDaReferencia(A, chaves) : "";
        var alvo = r.livro + "." + r.cap + "." + r.vers + (r.fim.livro === r.livro && r.fim.cap === r.cap && r.fim.vers !== r.vers ? "-" + r.fim.vers : "");
        return '<li class="item-com-botao"><button type="button" class="resultado" data-ir="' + esc(alvo) + '">' +
          '<span class="ref">' + esc(rotulo) + "</span> " +
          (txt ? '<span class="txt" lang="' + esc(A.idioma) + '"' + atributoDir(A) + ">" + txt + "</span>"
               : '<span class="txt vazio">(a ' + esc(A ? A.sigla : "versão") + " não tem este livro)</span>") +
          "</button>" +
          '<button type="button" class="botao-editar" data-por-todos="' + token + '" title="Adicionar a uma lista" aria-label="Adicionar ' + esc(rotulo) + ' a uma lista">+</button></li>';
      });
      lista.slice(0, limite).forEach(function (texto) { todas = todas.concat(chavesDaReferencia(lerReferencia(texto), A)); });
      var html = '<div class="nav-original">' + vizinho(vers - 1, "‹ versículo " + (vers - 1)) + "<b>" + esc(ref) + "</b>" + vizinho(vers + 1, "versículo " + (vers + 1) + " ›") + "</div>";
      if (!lista.length) {
        html += '<p class="dica">Não há referências cruzadas para ' + esc(ref) + ".</p>";
      } else {
        conj.todas = { chaves: todas.filter(function (k, i) { return todas.indexOf(k) === i; }), descricao: "Referências de " + ref };
        html += '<p class="resumo"><b>' + lista.length + "</b> referência" + (lista.length > 1 ? "s" : "") + (lista.length > limite ? " (mostrando as " + limite + " mais votadas)" : "") +
          '. Toque numa delas para ler no texto.</p>' +
          '<p class="linha-todos"><button type="button" class="botao" data-por-todos="todas">' +
          (Math.min(limite, lista.length) === 1 ? "Adicionar a referência a uma lista" : "Adicionar as " + Math.min(limite, lista.length) + " a uma lista") + "</button></p>" +
          '<ol class="lista-resultados lista-referencias">' + itens.join("") + "</ol>" +
          (lista.length > limite ? '<button type="button" class="botao" data-mais-referencias="' + (limite + 50) + '">Mostrar mais ' + Math.min(50, lista.length - limite) + "</button>" : "");
      }
      html += '<p class="dica">Ordem: as mais votadas primeiro. Referências: <button type="button" class="link" data-sobre-ficha="licenca-referencias">' +
        esc(ficha.credito_curto || ficha.fonte) + "</button>, a maior parte do Treasury of Scripture Knowledge. Texto: " + esc(A ? A.sigla : "") + ".</p>";
      var rolagem = estado.painel === "referencias" && limite > 20 ? el.painelCorpo.scrollTop : 0;
      abrirPainel("referencias", titulo, html);
      estado.conjuntos = conj;
      el.painelCorpo.scrollTop = rolagem;
    }, function (erro) {
      if (estado.painel === "referencias") el.painelCorpo.innerHTML = '<p class="aviso-fixo">' + esc(erro.message) + "</p>";
    });
  }

  /** Busca pelo número de Strong digitado na caixa de busca (ex.: G3056, H430). */
  function buscarNumeroStrong(saida, letra, numero) {
    var A = versaoAtual();
    var abrir = '<button type="button" class="link ref-strong" data-verbete="' + letra + numero + '">abrir o verbete ' + letra + numero + "</button>";
    if (!A.strong) {
      saida.innerHTML = '<p class="dica">A ' + esc(A.sigla) + " não tem números de Strong. Escolha uma destas versões no seletor: " +
        esc(versoesComStrong(letra).map(function (v) { return v.sigla; }).join(", ")) + ". Ou " + abrir + ".</p>";
      return;
    }
    if (!A.livros[letra === "H" ? "GEN" : "MAT"]) {
      saida.innerHTML = '<p class="dica">' + letra + numero + " é " + (letra === "H" ? "do hebraico (Antigo Testamento)" : "do grego (Novo Testamento)") +
        ", e a " + esc(A.sigla) + " não tem esse Testamento. Ou " + abrir + ".</p>";
      return;
    }
    saida.innerHTML = '<p class="dica">Procurando ' + letra + numero + "… Você também pode " + abrir + '.</p><div id="ocorrencias-busca"></div>';
    setTimeout(function () { mostrarOcorrencias(saida.querySelector("#ocorrencias-busca"), A, letra, numero, 100); }, 20);
  }

  // ------------------------------------------------------------------ notas de rodapé
  function mostrarNotaRodape(alvo) {
    var p = alvo.closest("[data-v]");
    var col = alvo.closest(".col");
    var versao = versaoAtual();
    if (col) versao = versaoDaColuna(col);
    var v = +p.getAttribute("data-v");
    var lista = (versao.notas || {})[Refs.chave(estado.livro, estado.cap, v)] || [];
    var indice = "abcdefghijklmnopqrstuvwxyz".indexOf(alvo.textContent.trim());
    var texto = lista[indice] || lista[0] || "";
    if (!texto) return;
    el.notaTexto.textContent = Refs.formatar({ livro: estado.livro, cap: estado.cap, vers: v }, "curto") + " (" + versao.sigla + ") — " + texto;
    el.nota.hidden = false;
    if (!ehCelular()) {
      var r = alvo.getBoundingClientRect();
      var largura = Math.min(420, window.innerWidth - 24);
      el.nota.style.width = largura + "px";
      el.nota.style.left = Math.max(12, Math.min(r.left - 40, window.innerWidth - largura - 12)) + "px";
      el.nota.style.top = (r.bottom + 8 + window.scrollY) + "px";
    } else {
      el.nota.style.left = el.nota.style.top = el.nota.style.width = "";
    }
    el.fecharNota.focus();
  }

  function fecharNotaRodape() { el.nota.hidden = true; }

  // ------------------------------------------------------------------ painéis
  function abrirPainel(nome, titulo, html, aoMontar) {
    var outro = estado.painel !== nome;
    var estavaFechado = el.painel.hidden;
    estado.painel = nome;
    el.painel.classList.remove("largo");      // só o Estudo "lado a lado" alarga o painel
    estado.conjuntos = {};
    el.painelTitulo.textContent = titulo;
    el.painelCorpo.innerHTML = html;
    el.painel.hidden = false;
    document.body.classList.add("painel-aberto");
    // outro painel (ou o painel reaberto) começa do alto; o mesmo painel, redesenhado, fica onde estava.
    // Só depois de mostrar o painel o navegador aceita a rolagem.
    if (outro || estavaFechado) el.painelCorpo.scrollTop = 0;
    if (estavaFechado) registrarEntradaDeTela();
    document.querySelectorAll("[data-painel]").forEach(function (b) {
      b.setAttribute("aria-expanded", String(b.getAttribute("data-painel") === nome));
    });
    if (aoMontar) aoMontar(el.painelCorpo);
    var foco = el.painelCorpo.querySelector("input, textarea, select, button");
    if (foco && !ehCelular()) foco.focus({ preventScroll: true });   // o foco não tira o painel do lugar escolhido
  }

  /** Botão Voltar do celular: com um painel (ou a projeção) aberto, "voltar" fecha o painel em vez de sair da página.
      Ao abrir, o app guarda uma entrada no histórico (mesmo endereço); Voltar a consome e fecha a tela. */
  function registrarEntradaDeTela() {
    if (estado.entradaDeTela) return;
    try { history.replaceState({ irvp: "base" }, ""); history.pushState({ irvp: "tela" }, ""); estado.entradaDeTela = true; estado.hashDaEntrada = location.hash; } catch (e) { /* sem histórico: só não fecha com Voltar */ }
  }
  function aoVoltar(e) {
    // ir a outra passagem (mudar o # do endereço) também dispara "popstate": só é Voltar se o endereço continua o mesmo
    // (clicar num link para o mesmo endereço também dispara popstate, mas sem o marcador "base")
    var voltou = location.hash === estado.hashDaEntrada && !!e.state && e.state.irvp === "base";
    if (projecao && voltou) { estado.entradaDeTela = false; fecharProjecao(); return; }
    if (!el.painel.hidden && voltou) { estado.entradaDeTela = false; fecharPainel(); return; }
    if (projecao || !el.painel.hidden) return;
    // entrada que sobrou de um painel fechado pelo ✕: pula-a, para o Voltar não "não fazer nada"
    if (e.state && e.state.irvp === "tela") history.back();
  }

  function fecharPainel() {
    el.painel.hidden = true;
    estado.painel = null;
    document.body.classList.remove("painel-aberto");
    document.querySelectorAll("[data-painel]").forEach(function (b) { b.setAttribute("aria-expanded", "false"); });
  }

  function abrirPainelPorNome(nome) {
    if (estado.painel === nome && nome !== "nota") { fecharPainel(); return; }
    if (nome === "livros") painelLivros();
    else if (nome === "busca") painelBusca();
    else if (nome === "anotacoes") painelAnotacoes();
    else if (nome === "ajustes") painelAjustes();
    else if (nome === "estudo") painelEstudo();
    else if (nome === "leitura") painelLeitura();
    else if (nome === "sobre") painelSobre();
  }

  // ---- Leitura: plano de leitura, últimas passagens e favoritas
  var ABAS_LEITURA = [["plano", "Plano"], ["recentes", "Recentes"], ["favoritas", "Favoritas"]];

  /** A passagem aberta agora, no formato do endereço do app ("JHN/3" ou "JHN/3/16-18"). */
  function passagemAtual() {
    var ref = estado.livro + "/" + estado.cap;
    if (estado.alvo.length) ref += "/" + Refs.alvoParaHash(estado.alvo, null);
    return ref;
  }
  /** "JHN/3/16-18" -> "Jo 3.16-18". */
  function rotuloPassagem(ref) {
    var p = String(ref).split("/"), livro = Livros.porId(p[0]);
    return livro ? livro.abrev + " " + p[1] + (p[2] ? "." + p[2] : "") : ref;
  }
  function nomePassagem(ref) {
    var p = String(ref).split("/"), livro = Livros.porId(p[0]);
    return livro ? livro.nome + " " + p[1] + (p[2] ? "." + p[2] : "") : ref;
  }

  function atualizarEstrela() {
    if (!el.favoritar) return;
    var fav = Arm.ehFavorita(passagemAtual());
    el.favoritar.textContent = fav ? "★" : "☆";
    el.favoritar.setAttribute("aria-pressed", String(fav));
    el.favoritar.title = fav ? "Tirar esta passagem das favoritas" : "Marcar esta passagem como favorita";
    el.favoritar.setAttribute("aria-label", el.favoritar.title);
  }

  function alternarFavoritaAtual() {
    var ref = passagemAtual();
    var ficou;
    try { ficou = Arm.alternarFavorita(ref); } catch (erro) { aviso(erro.message, 5000); return; }
    aviso(ficou ? nomePassagem(ref) + " entrou nas favoritas." : nomePassagem(ref) + " saiu das favoritas.", 2800);
    atualizarEstrela();
    if (estado.painel === "leitura") painelLeitura();
  }

  function registrarRecenteAtual() {
    Arm.registrarRecente(estado.livro + "/" + estado.cap + (estado.alvo.length ? "/" + Refs.alvoParaHash(estado.alvo, null) : ""));
  }

  function htmlPassagens(lista, vazio, comRemover) {
    if (!lista.length) return '<p class="dica">' + vazio + "</p>";
    return '<ul class="lista-passagens">' + lista.map(function (x) {
      return "<li>" + '<a class="passagem" href="#/' + esc(x.ref) + '" data-passagem="' + esc(x.ref) + '" title="' + esc(nomePassagem(x.ref)) + '">' + esc(rotuloPassagem(x.ref)) + "</a>" +
        (comRemover ? '<button type="button" class="link tirar-favorita" data-tirar-favorita="' + esc(x.ref) + '" aria-label="Tirar ' + esc(nomePassagem(x.ref)) + ' das favoritas">tirar ★</button>' : "") + "</li>";
    }).join("") + "</ul>";
  }

  /** Um trecho do plano como link: capítulo inteiro ou versículos. */
  function linkTrecho(t) {
    var ultimo = t.de && !t.ate ? versosNoCapitulo(t.livro, t.cap) : 0;
    var livro = Livros.porId(t.livro);
    var texto = livro.abrev + " " + t.cap + (t.de ? "." + t.de + "-" + (t.ate || ultimo || t.de) : "");
    return '<a class="passagem" href="' + esc(Planos.enderecoDoTrecho(t, ultimo)) + '" data-passagem="' + esc(Planos.enderecoDoTrecho(t, ultimo).slice(2)) + '">' + esc(texto) + "</a>";
  }

  function dataDoDia(inicio, dia) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(inicio);
    var d = new Date(+m[1], +m[2] - 1, +m[3] + dia - 1);
    return d.toLocaleDateString("pt-BR", { weekday: "short", day: "numeric", month: "short" });
  }

  function htmlPlano() {
    var id = Planos.plano(prefs.planoAtual) ? prefs.planoAtual : "mcheyne";
    var seletor = '<div class="seletor-obra" role="group" aria-label="Plano de leitura">' + Planos.PLANOS.map(function (pl) {
      return '<button type="button" class="botao" data-plano-escolher="' + pl.id + '" aria-pressed="' + (pl.id === id) + '">' + esc(pl.nome) + "</button>";
    }).join("") + "</div>";
    var info = Planos.plano(id);
    var guardado = Arm.obterPlano(id);
    if (!guardado) {
      return seletor + "<p>" + esc(info.descricao) + "</p>" +
        '<p class="dica">O plano começa hoje, no dia 1. O que o senhor marcar como lido fica guardado só neste aparelho e vai na cópia de segurança.</p>' +
        '<div class="linha-botoes"><button type="button" class="botao-principal" data-plano-comecar="' + id + '">Começar hoje</button></div>' +
        (id === "mcheyne" ? '<p class="dica">Calendário de Robert Murray M\'Cheyne (1842), de domínio público: duas leituras “em família” e duas “em secreto” por dia.</p>' : "");
    }
    var hoje = Planos.diaNaData(guardado.inicio, hojeLocal());
    var dia = Math.min(Math.max(estado.diaPlano || Math.min(hoje, info.dias), 1), info.dias);
    var pr = Planos.progresso(id, guardado.lidos);
    var leituras = Planos.leiturasDoDia(id, dia);
    var lidas = {};
    guardado.lidos.forEach(function (k) { lidas[k] = true; });
    var rotulosMcheyne = ["Família", "Família", "Em secreto", "Em secreto"];
    var itens = leituras.map(function (l, i) {
      var marcado = !!lidas[dia + "." + i];
      return '<li class="leitura-plano' + (marcado ? " lida" : "") + '">' +
        '<label class="opcao"><input type="checkbox" data-plano-lido="' + dia + "." + i + '"' + (marcado ? " checked" : "") + '> <span class="sr-only">Lido: ' + esc(Planos.rotulo(l)) + "</span></label>" +
        '<span class="trechos">' + (id === "mcheyne" ? '<small class="dica">' + rotulosMcheyne[i] + "</small> " : "") +
        Planos.trechos(l).map(linkTrecho).join(" ") + "</span></li>";
    }).join("");
    var tudo = leituras.every(function (_, i) { return lidas[dia + "." + i]; });
    var aviso1 = dia === hoje ? "hoje" : dia < hoje ? (hoje - dia) + (hoje - dia === 1 ? " dia atrás" : " dias atrás") : "";
    var barra = '<div class="progresso" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pr.percentual + '" aria-label="Progresso do plano"><span style="width:' + pr.percentual + '%"></span></div>';
    return seletor +
      '<p class="plano-resumo"><b>' + pr.percentual + '% lido</b> · ' + pr.leituras + " de " + pr.total + " leituras · " +
      pr.diasCompletos + (pr.diasCompletos === 1 ? " dia completo" : " dias completos") + "</p>" + barra +
      '<div class="dia-plano" role="group" aria-label="Dia do plano">' +
      '<button type="button" class="seta" data-plano-dia="-1" aria-label="Dia anterior"' + (dia <= 1 ? " disabled" : "") + '>‹</button>' +
      '<div class="dia-titulo"><strong id="plano-dia-titulo">Dia ' + dia + " de " + info.dias + '</strong><small>' + esc(dataDoDia(guardado.inicio, dia)) + (aviso1 ? " · " + aviso1 : "") + "</small></div>" +
      '<button type="button" class="seta" data-plano-dia="1" aria-label="Dia seguinte"' + (dia >= info.dias ? " disabled" : "") + '>›</button></div>' +
      '<ul class="leituras-do-dia">' + itens + "</ul>" +
      '<div class="linha-botoes">' +
      '<button type="button" class="botao' + (tudo ? "" : "-principal") + '" data-plano-dia-todo="' + dia + '">' + (tudo ? "Desmarcar o dia" : "Marcar o dia todo como lido") + "</button>" +
      (dia !== Math.min(hoje, info.dias) ? '<button type="button" class="botao" data-plano-ir-hoje>Ir para hoje (dia ' + Math.min(hoje, info.dias) + ")</button>" : "") +
      (pr.primeiroPendente && pr.primeiroPendente !== dia ? '<button type="button" class="botao" data-plano-dia-ir="' + pr.primeiroPendente + '">Primeiro dia pendente (' + pr.primeiroPendente + ")</button>" : "") +
      "</div>" +
      (pr.diasCompletos === info.dias ? '<p class="plano-fim">Plano concluído. Graças a Deus!</p>' : "") +
      '<details class="ajuda"><summary>Recomeçar ou parar este plano</summary>' +
      '<p class="dica">Recomeçar apaga o que foi marcado e volta ao dia 1, com início hoje. Parar apaga o plano e o que foi marcado.</p>' +
      '<div class="linha-botoes"><button type="button" class="botao" data-plano-recomecar="' + id + '">Recomeçar hoje</button>' +
      '<button type="button" class="botao" data-plano-parar="' + id + '">Parar o plano</button></div>' +
      '<p class="dica" id="plano-confirmar" role="status"></p></details>';
  }

  function painelLeitura(aba) {
    if (aba) prefs.abaLeitura = aba;
    var atual = prefs.abaLeitura;
    if (!ABAS_LEITURA.some(function (a) { return a[0] === atual; })) atual = prefs.abaLeitura = "plano";
    var abas = '<div class="abas" role="tablist" aria-label="Leitura">' + ABAS_LEITURA.map(function (a) {
      return '<button type="button" role="tab" class="aba" data-aba-leitura="' + a[0] + '" aria-selected="' + (a[0] === atual) + '">' + a[1] + "</button>";
    }).join("") + "</div>";
    var corpo;
    if (atual === "plano") corpo = htmlPlano();
    else if (atual === "recentes") {
      var rec = Arm.listarRecentes();
      corpo = '<p class="dica">As últimas passagens que o senhor abriu, guardadas só neste aparelho.</p>' +
        htmlPassagens(rec, "Nenhuma passagem ainda. Conforme o senhor ler, elas aparecem aqui.", false) +
        (rec.length ? '<div class="linha-botoes"><button type="button" class="botao" data-limpar-recentes>Limpar a lista</button></div>' : "");
    } else {
      corpo = '<p class="dica">Toque na estrela ☆ ao lado do título para guardar a passagem aberta (com os versículos destacados, se houver).</p>' +
        htmlPassagens(Arm.listarFavoritas(), "Nenhuma favorita ainda.", true);
    }
    abrirPainel("leitura", "Leitura", abas + '<div id="corpo-leitura">' + corpo + "</div>", function (c) {
      var ativa = c.querySelector('[role="tab"][aria-selected="true"]');
      if (ativa && document.activeElement === document.body) ativa.focus({ preventScroll: true });
    });
  }

  /** Cliques do painel Leitura. Devolve true se tratou o clique. */
  function cliqueLeitura(alvo) {
    var b;
    if ((b = alvo.closest("[data-aba-leitura]"))) { painelLeitura(b.getAttribute("data-aba-leitura")); return true; }
    if ((b = alvo.closest("[data-plano-escolher]"))) { prefs.planoAtual = b.getAttribute("data-plano-escolher"); estado.diaPlano = 0; salvarPrefs(); painelLeitura(); return true; }
    if ((b = alvo.closest("[data-plano-comecar]"))) {
      Arm.iniciarPlano(b.getAttribute("data-plano-comecar"), hojeLocal());
      estado.diaPlano = 0;
      painelLeitura();
      aviso("Plano começado: dia 1 é hoje.", 3500);
      return true;
    }
    if ((b = alvo.closest("[data-plano-dia]"))) { estado.diaPlano = (estado.diaPlano || diaDeHoje()) + (+b.getAttribute("data-plano-dia")); painelLeitura(); return true; }
    if ((b = alvo.closest("[data-plano-dia-ir]"))) { estado.diaPlano = +b.getAttribute("data-plano-dia-ir"); painelLeitura(); return true; }
    if (alvo.closest("[data-plano-ir-hoje]")) { estado.diaPlano = 0; painelLeitura(); return true; }
    if ((b = alvo.closest("[data-plano-dia-todo]"))) {
      var dia = +b.getAttribute("data-plano-dia-todo"), id = prefs.planoAtual;
      var lidos = (Arm.obterPlano(id) || { lidos: [] }).lidos;
      var n = Planos.leiturasDoDia(id, dia).length;
      var todos = Planos.leiturasDoDia(id, dia).every(function (_, i) { return lidos.indexOf(dia + "." + i) !== -1; });
      Arm.marcarDia(id, dia, n, !todos);
      painelLeitura();
      return true;
    }
    if ((b = alvo.closest("[data-plano-recomecar], [data-plano-parar]"))) {
      var parar = b.hasAttribute("data-plano-parar");
      var pedido = el.painelCorpo.querySelector("#plano-confirmar");
      if (b.getAttribute("data-confirmar") !== "1") {
        b.setAttribute("data-confirmar", "1");
        b.textContent = parar ? "Confirmar: parar o plano" : "Confirmar: recomeçar";
        pedido.textContent = "Tem certeza? Toque de novo para " + (parar ? "apagar o plano e o que foi marcado." : "voltar ao dia 1 e apagar o que foi marcado.");
        return true;
      }
      var pid = b.getAttribute(parar ? "data-plano-parar" : "data-plano-recomecar");
      if (parar) Arm.apagarPlano(pid); else Arm.iniciarPlano(pid, hojeLocal());
      estado.diaPlano = 0;
      painelLeitura();
      aviso(parar ? "Plano parado." : "Plano recomeçado: dia 1 é hoje.", 3500);
      return true;
    }
    if (alvo.closest("[data-limpar-recentes]")) { Arm.limparRecentes(); painelLeitura(); return true; }
    if ((b = alvo.closest("[data-tirar-favorita]"))) { Arm.alternarFavorita(b.getAttribute("data-tirar-favorita")); painelLeitura(); atualizarEstrela(); return true; }
    if ((b = alvo.closest("a[data-passagem]"))) {
      // o link já leva ao endereço; no celular o painel sai da frente do texto
      if (ehCelular()) fecharPainel();
      return false;
    }
    return false;
  }
  function diaDeHoje() {
    var g = Arm.obterPlano(prefs.planoAtual);
    return g ? Math.min(Planos.diaNaData(g.inicio, hojeLocal()), Planos.DIAS) : 1;
  }

  // ---- Livros
  function painelLivros(livroEscolhido) {
    if (livroEscolhido) {
      var l = Livros.porId(livroEscolhido);
      var caps = "";
      for (var c = 1; c <= l.capitulos; c++) {
        caps += '<button type="button" class="num' + (l.id === estado.livro && c === estado.cap ? " atual" : "") + '" data-ir="' + l.id + "." + c + '">' + c + "</button>";
      }
      abrirPainel("livros", l.nome, '<button type="button" class="link voltar" data-voltar-livros>‹ Todos os livros</button>' +
        '<p class="dica">Escolha o capítulo:</p><div class="grade-numeros">' + caps + "</div>");
      return;
    }
    var A = versaoAtual();
    var grupo = function (testamento, titulo) {
      return "<h3>" + titulo + '</h3><div class="grade-livros">' + Livros.LIVROS.filter(function (l) { return l.testamento === testamento; })
        .map(function (l) {
          var ausente = A && !A.livros[l.id];
          return '<button type="button" class="livro' + (l.id === estado.livro ? " atual" : "") + (ausente ? " ausente" : "") + '" data-livro="' + l.id + '" title="' +
            esc(l.nome + (ausente ? " (não está na versão " + A.sigla + ")" : "")) + '">' +
            "<b>" + esc(l.abrev) + "</b><span>" + esc(l.nome) + "</span></button>";
        }).join("") + "</div>";
    };
    abrirPainel("livros", "Livros da Bíblia", grupo("AT", "Antigo Testamento") + grupo("NT", "Novo Testamento"));
  }

  // ---- Busca
  function painelBusca() {
    var ultima = estado.ultimaBusca || { texto: "", modo: "todas", onde: "toda" };
    var opcao = function (valor, rotulo, atual) { return '<option value="' + valor + '"' + (valor === atual ? " selected" : "") + ">" + rotulo + "</option>"; };
    var A = versaoAtual();
    var exemplo = { grc: "λογος", hbo: "אלהים", en: "grace faith", es: "gracia fe" }[A && A.idioma] || "graça fé";
    abrirPainel("busca", "Buscar na Bíblia",
      '<form id="form-busca" class="form-busca">' +
      '<label for="campo-busca">Palavras ou frase <small>(na versão ' + esc(A ? A.sigla : "") + ")</small></label>" +
      '<input id="campo-busca" type="search" value="' + esc(ultima.texto) + '" placeholder="ex.: ' + esc(exemplo) + '" autocomplete="off" enterkeyhint="search"' +
      (A && A.direcao === "rtl" ? ' dir="auto"' : "") + ">" +
      '<div class="linha-campos"><label>Modo <select id="busca-modo">' +
      opcao("todas", "Todas as palavras", ultima.modo) + opcao("qualquer", "Qualquer palavra", ultima.modo) + opcao("frase", "Frase exata", ultima.modo) +
      '</select></label><label>Onde <select id="busca-onde">' +
      opcao("toda", "Bíblia toda", ultima.onde) + opcao("AT", "Antigo Testamento", ultima.onde) + opcao("NT", "Novo Testamento", ultima.onde) + opcao("livro", "Só no livro atual", ultima.onde) +
      '<optgroup label="Grupos de livros">' + Livros.GRUPOS.map(function (g) { return opcao("g:" + g.id, g.nome, ultima.onde); }).join("") + "</optgroup>" +
      '</select></label></div>' +
      '<div class="linha-campos"><label>Procurar em <select id="busca-em">' +
      opcao("versao", "Esta versão (" + esc(A ? A.sigla : "") + ")", ultima.em || "versao") + opcao("todas", "Todas as versões", ultima.em || "versao") +
      opcao("obras", "Obras (confissões, Institutas, comentários)", ultima.em || "versao") + '</select></label></div>' +
      '<fieldset id="busca-obras" class="busca-obras" hidden><legend>Obras</legend>' +
      Biblia.obras.filter(function (o) { return !o.traducao || !fichaObra(o.traducao); }).map(function (o) {
        return '<label class="marca"><input type="checkbox" name="busca-obra" value="' + esc(o.id) + '" checked> ' + esc(o.nome_curto) +
          (o.original ? " <small>(português e original em inglês)</small>" : "") + "</label>";
      }).join("") +
      Biblia.comentarios.map(function (c) {
        return '<label class="marca"><input type="checkbox" name="busca-obra" value="com:' + esc(c.id) + '"> Comentários de ' + esc(c.nome_curto) + " <small>(muito grande: cerca de " + (c.tamanho_mb || 40) + " MB, carregados na hora)" + (c.livros_pt ? "; " + Object.keys(c.livros_pt).map(function (l) { return Livros.porId(l).abrev; }).join(", ") + " também em português" : "") + "</small></label>";
      }).join("") +
      '<p class="dica">As confissões e catecismos estão em português (tradução própria da IRVP, em revisão) e a busca também olha o original em inglês; as outras obras estão só em inglês (ex.: <code>propitiation</code>).</p></fieldset>' +
      '<button type="submit" class="botao-principal">Buscar</button>' +
      '<details class="ajuda"><summary>Dicas de busca</summary><ul>' +
      "<li>Acentos e maiúsculas não importam: <code>coracao</code> encontra “coração”.</li>" +
      "<li><code>\"pão da vida\"</code> (entre aspas) procura a frase exata.</li>" +
      "<li><code>salv*</code> encontra salvar, salvação, salvo…</li>" +
      "<li><code>-lei</code> exclui os versículos com a palavra “lei”.</li>" +
      "<li>No grego e no hebraico, digite sem acentos e sem vogais: <code>λογος</code> encontra “λόγος”; <code>אלהים</code> encontra “אֱלֹהִים”.</li>" +
      "<li>Número de Strong: <code>G3056</code> (grego) ou <code>H430</code> (hebraico) mostra onde a palavra original aparece, nas versões que têm os números (KJV, RV1909, TR e WLC).</li></ul></details></form>" +
      '<div id="resultado-busca" class="resultado-busca" aria-live="polite"></div>',
      function (corpo) {
        corpo.querySelector("#form-busca").addEventListener("submit", function (e) {
          e.preventDefault();
          executarBusca(corpo.querySelector("#campo-busca").value, corpo.querySelector("#busca-modo").value, corpo.querySelector("#busca-onde").value,
            undefined, corpo.querySelector("#busca-em").value);
        });
        var emCampo = corpo.querySelector("#busca-em");
        var atualizarEm = function () {
          corpo.querySelector("#busca-obras").hidden = emCampo.value !== "obras";
          corpo.querySelector("#busca-onde").disabled = emCampo.value === "obras";
        };
        emCampo.addEventListener("change", atualizarEm);
        atualizarEm();
        if (estado.ultimaBusca && estado.ultimaBusca.texto && (!ultima.em || ultima.em === "versao")) {
          executarBusca(ultima.texto, ultima.modo, ultima.onde, estado.ultimaBusca.mostrando, ultima.em);
        }
      });
  }

  function executarBusca(texto, modo, onde, mostrar, em) {
    var saida = $("#resultado-busca");
    if (!saida) return;
    em = em || "versao";
    if (em === "todas" || em === "obras") {
      var consultaGrupo = Busca.analisarConsulta(texto, modo);
      if (!consultaGrupo.positivos.length) { saida.innerHTML = '<p class="dica">Digite pelo menos uma palavra.</p>'; return; }
      estado.ultimaBusca = { texto: texto, modo: modo, onde: onde, mostrando: 100, em: em };
      if (em === "todas") buscarTodasVersoes(saida, consultaGrupo, texto, onde);
      else buscarNasObras(saida, consultaGrupo, texto);
      return;
    }
    var A = versaoAtual();
    // Número de Strong (G3056, H430): lista onde ele aparece na versão.
    var numeroStrong = /^\s*([GgHh])\s*0*(\d{1,5})\s*$/.exec(texto || "");
    if (numeroStrong) {
      estado.ultimaBusca = { texto: texto, modo: modo, onde: onde, mostrando: 100, em: "versao" };
      buscarNumeroStrong(saida, numeroStrong[1].toUpperCase(), String(+numeroStrong[2]));
      return;
    }
    var consulta = Busca.analisarConsulta(texto, modo);
    if (!consulta.positivos.length) { saida.innerHTML = '<p class="dica">Digite pelo menos uma palavra.</p>'; return; }
    var livros = Livros.livrosDoFiltro(onde, estado.livro);

    if (!estado.indices[A.id]) {
      saida.innerHTML = '<p class="dica">Preparando a busca (só na primeira vez)…</p>';
      setTimeout(function () {
        estado.indices[A.id] = Busca.criarIndice(A);
        executarBusca(texto, modo, onde, mostrar);
      }, 30);
      return;
    }
    var r = Busca.buscar(estado.indices[A.id], consulta, { livros: livros });
    var expressao = Busca.expressaoDestaque(consulta);
    estado.ultimaBusca = { texto: texto, modo: modo, onde: onde, mostrando: mostrar || 100, em: "versao" };
    var limite = estado.ultimaBusca.mostrando;

    if (!r.total) {
      saida.innerHTML = '<p class="dica">Nenhum versículo encontrado na ' + esc(A.sigla) + ".</p>";
      return;
    }
    var nLivros = Object.keys(r.porLivro).length;
    var topo = Object.keys(r.porLivro).sort(function (a, b) { return r.porLivro[b] - r.porLivro[a]; }).slice(0, 8)
      .map(function (id) { return "<li>" + esc(Livros.porId(id).abrev) + " <b>" + r.porLivro[id] + "</b></li>"; }).join("");
    var itens = r.resultados.slice(0, limite).map(function (x) {
      var t = Busca.destacar(Texto.removerStrong(textoExibido(A, x.livro, x.cap, x.vers)).replace(/<f>[^<]*<\/f>/g, ""), expressao);
      return '<li class="item-com-botao"><button type="button" class="resultado" data-ir="' + x.livro + "." + x.cap + "." + x.vers + '">' +
        '<span class="ref">' + esc(Refs.formatar(x, "curto")) + "</span> " +
        '<span class="txt" lang="' + esc(A.idioma) + '"' + atributoDir(A) + ">" + t + "</span></button>" + botaoParaLista(x) + "</li>";
    }).join("");
    saida.innerHTML = '<p class="resumo"><b>' + r.total + "</b> versículo" + (r.total > 1 ? "s" : "") +
      " em <b>" + nLivros + "</b> livro" + (nLivros > 1 ? "s" : "") + " (" + esc(A.sigla) + ")</p>" +
      botaoTodosParaLista(r.resultados, "Busca “" + texto.trim() + "” na " + A.sigla + ": " + textoVersiculos(r.total)) +
      '<ul class="por-livro" aria-label="Livros com mais resultados">' + topo + "</ul>" +
      '<ol class="lista-resultados">' + itens + "</ol>" +
      (r.total > limite ? '<button type="button" class="botao" id="mais-resultados">Mostrar mais ' + Math.min(100, r.total - limite) + "</button>" : "");
    estado.expressaoBuscaPendente = expressao;
    var mais = $("#mais-resultados");
    if (mais) mais.addEventListener("click", function () { executarBusca(texto, modo, onde, limite + 100, "versao"); });
  }


  // ---- Busca em todas as versões e nas obras (em lotes, sem travar o celular)
  var LIMITE_GRUPO = 5;       // versículos mostrados de cada versão, antes de "ver mais"
  var PASSO_MAIS = 20;

  /** Dá um respiro ao navegador entre um lote e outro. */
  function respiro() { return new Promise(function (ok) { setTimeout(ok, 0); }); }

  function avisoSemInternet() {
    return navigator.onLine === false
      ? '<p class="aviso-fixo">Sem internet: a busca usa só o que já está guardado neste aparelho. O que não estiver guardado é pulado e fica anotado abaixo.</p>' : "";
  }

  /** Busca a consulta em cada versão, uma de cada vez, e mostra os grupos à medida que ficam prontos. */
  function buscarTodasVersoes(saida, consulta, texto, onde) {
    var id = estado.buscaGrupo = (estado.buscaGrupo || 0) + 1;
    var livros = Livros.livrosDoFiltro(onde, estado.livro);
    var expressao = Busca.expressaoDestaque(consulta);
    estado.expressaoBuscaPendente = expressao;
    var grupos = [], semResultado = [], falhas = [];
    var lista = Biblia.catalogo.slice();
    var desenhar = function (feito, emAndamento) {
      var corpo = grupos.map(function (g) {
        var itens = g.r.resultados.slice(0, g.mostrando).map(function (x) {
          var t = Busca.destacar(Texto.removerStrong(textoExibido(g.versao, x.livro, x.cap, x.vers)).replace(/<f>[^<]*<\/f>/g, ""), expressao);
          return '<li class="item-com-botao"><button type="button" class="resultado" data-ir="' + x.livro + "." + x.cap + "." + x.vers + '" data-versao-busca="' + esc(g.versao.id) + '">' +
            '<span class="ref">' + esc(Refs.formatar(x, "curto")) + "</span> " +
            '<span class="txt" lang="' + esc(g.versao.idioma) + '"' + atributoDir(g.versao) + ">" + t + "</span></button></li>";
        }).join("");
        return '<section class="grupo-busca"><h3>' + esc(g.versao.sigla) + ' <small>' + g.r.total + " versículo" + (g.r.total > 1 ? "s" : "") + " · " + esc(g.versao.nome) + "</small></h3>" +
          '<ol class="lista-resultados">' + itens + "</ol>" +
          (g.r.total > g.mostrando ? '<button type="button" class="botao" data-mais-grupo="' + esc(g.versao.id) + '">Ver mais ' + Math.min(PASSO_MAIS, g.r.total - g.mostrando) + " em " + esc(g.versao.sigla) + "</button>" : "") + "</section>";
      }).join("");
      saida.innerHTML = avisoSemInternet() +
        '<p class="resumo">' + (emAndamento ? "Buscando… " + feito + " de " + lista.length + " versões (" + esc(emAndamento) + ")" :
          "Busca “" + esc(texto.trim()) + "” em " + lista.length + " versões: " + grupos.length + " com resultado") + "</p>" +
        (emAndamento ? '<progress max="' + lista.length + '" value="' + feito + '"></progress>' : "") +
        corpo +
        (!emAndamento && semResultado.length ? '<p class="dica">Sem resultado em: ' + semResultado.map(esc).join(", ") + ".</p>" : "") +
        (!emAndamento && falhas.length ? '<p class="aviso-fixo">Não foi possível buscar em: ' + falhas.map(esc).join(", ") + " (não guardada neste aparelho e sem internet?).</p>" : "") +
        (!emAndamento && !grupos.length && !falhas.length ? '<p class="dica">Nenhum versículo encontrado em nenhuma versão. Lembre que cada tradução usa as suas palavras: tente outro termo.</p>' : "");
      el.painelCorpo.querySelectorAll("[data-mais-grupo]").forEach(function (b) {
        b.addEventListener("click", function () {
          var g = grupos.filter(function (x) { return x.versao.id === b.getAttribute("data-mais-grupo"); })[0];
          if (g) { g.mostrando += PASSO_MAIS; desenhar(lista.length, null); }
        });
      });
    };
    var passo = function (i) {
      if (id !== estado.buscaGrupo || estado.painel !== "busca") return Promise.resolve();
      if (i >= lista.length) { desenhar(i, null); return Promise.resolve(); }
      var info = lista[i];
      desenhar(i, info.sigla);
      return Biblia.carregarVersao(info.id).then(function (versao) {
        return respiro().then(function () {
          if (id !== estado.buscaGrupo) return;
          // só a versão em leitura guarda o índice; as outras são pesquisadas e descartadas (memória do celular)
          var indice = estado.indices[versao.id] || Busca.criarIndice(versao);
          if (versao.id === prefs.versao) estado.indices[versao.id] = indice;
          var r = Busca.buscar(indice, consulta, { livros: livros });
          if (r.total) grupos.push({ versao: versao, r: r, mostrando: LIMITE_GRUPO }); else semResultado.push(info.sigla);
        });
      }, function () { falhas.push(info.sigla); }).then(function () { return passo(i + 1); });
    };
    passo(0);
  }

  /** Obras de estudo: carrega cada uma sob demanda, separa em parágrafos e procura em lotes. */
  function buscarNasObras(saida, consulta, texto) {
    var id = estado.buscaGrupo = (estado.buscaGrupo || 0) + 1;
    var marcadas = [].map.call(document.querySelectorAll('input[name="busca-obra"]:checked'), function (c) { return c.value; });
    // obra traduzida: busca no português e, em seguida, no original em inglês
    marcadas = marcadas.reduce(function (lista, chave) {
      var f = fichaObra(chave);
      return lista.concat(f && f.original ? [chave, f.original] : [chave]);
    }, []);
    var expressao = Busca.expressaoDestaque(consulta);
    var grupos = [], falhas = [], mensagem = "";
    var desenhar = function (emAndamento) {
      var corpo = grupos.map(function (g) {
        var itens = g.achados.slice(0, g.mostrando).map(function (a) {
          var rec = Busca.recorte(a.texto, expressao);
          return '<li><button type="button" class="resultado" ' + a.atributos + '><span class="ref">' + esc(a.rotulo) + "</span> " +
            '<span class="txt" lang="en">' + Busca.destacar(esc(rec), expressao) + "</span></button></li>";
        }).join("");
        return '<section class="grupo-busca"><h3>' + esc(g.nome) + " <small>" + g.achados.length + " trecho" + (g.achados.length > 1 ? "s" : "") + "</small></h3>" +
          '<ol class="lista-resultados">' + itens + "</ol>" +
          (g.achados.length > g.mostrando ? '<button type="button" class="botao" data-mais-obra="' + esc(g.chave) + '">Ver mais ' + Math.min(PASSO_MAIS, g.achados.length - g.mostrando) + "</button>" : "") + "</section>";
      }).join("");
      saida.innerHTML = avisoSemInternet() +
        '<p class="resumo">' + (emAndamento ? "Buscando… " + esc(emAndamento) : "Busca “" + esc(texto.trim()) + "” nas obras: " + grupos.length + " com resultado") + "</p>" +
        (emAndamento ? "<progress></progress>" : "") + corpo +
        (!emAndamento && !grupos.length && !falhas.length ? '<p class="dica">Nenhum trecho encontrado nas obras escolhidas.</p>' : "") +
        (falhas.length ? '<p class="aviso-fixo">Não foi possível carregar: ' + falhas.map(esc).join(", ") + " (sem internet?).</p>" : "") + mensagem;
      el.painelCorpo.querySelectorAll("[data-mais-obra]").forEach(function (b) {
        b.addEventListener("click", function () {
          var g = grupos.filter(function (x) { return x.chave === b.getAttribute("data-mais-obra"); })[0];
          if (g) { g.mostrando += PASSO_MAIS; desenhar(null); }
        });
      });
    };
    var ativo = function () { return id === estado.buscaGrupo && estado.painel === "busca"; };
    /** Procura nos trechos em lotes de 400, desenhando o progresso. */
    var procurar = function (trechos, grupo, nome) {
      var de = 0;
      var lote = function () {
        if (!ativo()) return Promise.resolve();
        var r = Busca.buscarTrechos(trechos, consulta, de, 400);
        r.achados.forEach(function (a) { grupo.achados.push(a); });
        de = r.proximo;
        if (r.acabou) return Promise.resolve();
        desenhar(nome + ": " + Math.round(100 * de / trechos.length) + "%");
        return respiro().then(lote);
      };
      return lote();
    };
    var obraPorObra = function (n) {
      if (!ativo()) return Promise.resolve();
      if (n >= marcadas.length) { desenhar(null); return Promise.resolve(); }
      var chave = marcadas[n];
      if (chave.indexOf("com:") === 0) return comentarioPorComentario(chave.slice(4)).then(function () { return obraPorObra(n + 1); });
      var ficha = fichaObra(chave);
      desenhar("carregando " + (ficha ? ficha.nome_curto : chave) + "…");
      return Biblia.carregarObra(chave).then(function (obra) {
        var trechos = [];
        obra.partes.forEach(function (pt) {
          pt.secoes.forEach(function (sc) {
            Busca.paragrafosDoHtml(sc.html).forEach(function (t) {
              trechos.push({ texto: t, rotulo: sc.titulo, atributos: 'data-secao="' + esc(obra.id + "|" + sc.id) + '"' + (ficha && (ficha.original || ficha.traducao) ? ' data-modo-obra-ir="' + (ficha.original ? "pt" : "en") + '"' : "") });
            });
          });
        });
        var grupo = { chave: chave, nome: obra.nome + (ficha && ficha.traducao ? " (original em inglês)" : ""), achados: [], mostrando: LIMITE_GRUPO };
        return procurar(trechos, grupo, obra.nome_curto).then(function () { if (grupo.achados.length) grupos.push(grupo); });
      }, function () { falhas.push(ficha ? ficha.nome_curto : chave); }).then(function () { return obraPorObra(n + 1); });
    };
    /** Comentário: um arquivo por vez, para não segurar dezenas de MB na memória do aparelho. */
    var comentarioPorComentario = function (comId) {
      var ficha = Biblia.comentarios.filter(function (c) { return c.id === comId; })[0];
      if (!ficha) return Promise.resolve();
      var grupo = { chave: "com:" + comId, nome: "Comentários de " + ficha.nome_curto, achados: [], mostrando: LIMITE_GRUPO };
      var grupoPt = { chave: "com:" + comId + "-pt", nome: "Comentários de " + ficha.nome_curto + " (português)", achados: [], mostrando: LIMITE_GRUPO };
      var livrosCom = Object.keys(ficha.livros);
      var k = 0;
      var proximo = function (i) {
        if (!ativo()) return Promise.resolve();
        if (k >= livrosCom.length) return Promise.resolve();
        var livro = livrosCom[k];
        var partes = ficha.livros[livro];
        if (i >= partes.length) { k++; return proximo(0); }
        desenhar(ficha.nome_curto + ": " + Livros.porId(livro).nome + " (livro " + (k + 1) + " de " + livrosCom.length + ")");
        var temPt = Biblia.partesComentarioPt(ficha.id, livro).length > 0;
        var trechosDe = function (faixas, lingua) {
          var trechos = [];
          faixas.forEach(function (fx) {
            var a = fx[0].split(".");
            Busca.paragrafosDoHtml(fx[2]).forEach(function (t) {
              trechos.push({ texto: t, rotulo: ficha.nome_curto + " · " + rotuloFaixaComentario(livro, fx),
                atributos: 'data-comentario-ir="' + livro + "." + a[0] + "." + a[1] + '" data-comentario-de="' + esc(ficha.id) + '"' + (lingua ? ' data-comentario-lingua="' + lingua + '"' : "") });
            });
          });
          return trechos;
        };
        return Biblia.carregarParteComentario(ficha.id, livro, i).then(function (faixas) {
          var rotuloBusca = ficha.nome_curto + " " + Livros.porId(livro).abrev;
          if (!temPt) return procurar(trechosDe(faixas, ""), grupo, rotuloBusca);
          // livro com tradução: procura no português (grupo próprio) e no original em inglês
          return Biblia.carregarParteComentarioPt(ficha.id, livro, i).then(function (faixasPt) {
            return procurar(trechosDe(faixasPt, "pt"), grupoPt, rotuloBusca).then(function () { return procurar(trechosDe(faixas, "en"), grupo, rotuloBusca); });
          });
        }, function () { if (falhas.indexOf(ficha.nome_curto) === -1) falhas.push(ficha.nome_curto + " (" + Livros.porId(livro).abrev + ")"); })
          .then(function () { return proximo(i + 1); });
      };
      return proximo(0).then(function () {
        if (grupoPt.achados.length) grupos.push(grupoPt);
        if (grupo.achados.length) grupos.push(grupo);
      });
    };
    if (!marcadas.length) { saida.innerHTML = '<p class="dica">Marque pelo menos uma obra.</p>'; return; }
    obraPorObra(0);
  }

  // ---- Notas pessoais (editor)
  /** Editor da nota de um versículo. Cada caderno tem a sua nota; "caderno" (opcional) diz qual abrir.
      Sem ele: o último caderno usado, se ali houver nota ou se o versículo não tiver nota nenhuma;
      senão, o primeiro caderno em que o versículo tem nota. */
  function abrirNota(chave, caderno) {
    var r = Refs.deChave(chave);
    var A = versaoAtual();
    var textoBiblico = Texto.removerEtiquetas(textoExibido(A, r.livro, r.cap, r.vers));
    var cadernos = Arm.listarCadernos();
    var existe = function (id) { return cadernos.some(function (c) { return c.id === id; }); };
    var comNota = Arm.cadernosComNota(chave);
    if (!caderno || !existe(caderno)) {
      caderno = existe(prefs.cadernoAtual) && (!comNota.length || comNota.indexOf(prefs.cadernoAtual) !== -1) ? prefs.cadernoAtual : (comNota[0] || GERAL);
    }
    abrirPainel("nota", "Minha nota · " + Refs.formatar(r, "curto"),
      '<blockquote class="verso-citado"><span lang="' + esc(A.idioma) + '"' + atributoDir(A) + ">" + esc(textoBiblico) + "</span> <cite>(" + esc(A.sigla) + ")</cite></blockquote>" +
      '<p class="rotulo-cadernos" id="rotulo-cadernos">Caderno</p>' +
      '<div class="abas-cadernos" id="abas-cadernos" role="group" aria-labelledby="rotulo-cadernos"></div>' +
      '<button type="button" class="link" id="mostrar-novo-caderno">+ Novo caderno</button>' +
      '<form class="novo-caderno" id="form-caderno-nota" hidden><input type="text" id="nome-caderno-nota" maxlength="' + TAMANHO_NOME_CADERNO + '" placeholder="Nome do caderno" aria-label="Nome do novo caderno">' +
      '<button type="submit" class="botao">Criar</button></form>' +
      '<label for="texto-nota">Sua anotação em “<span id="nome-caderno-ativo"></span>” (fica só neste aparelho)</label>' +
      '<textarea id="texto-nota" rows="9" placeholder="Escreva sua anotação. Use #etiquetas (por exemplo, #graça) para achá-la depois."></textarea>' +
      '<div class="linha-botoes"><button type="button" class="botao-principal" id="salvar-nota">Salvar</button>' +
      '<button type="button" class="botao" id="apagar-nota">Apagar nota</button></div>',
      function (corpo) {
        var area = corpo.querySelector("#texto-nota");
        var abas = corpo.querySelector("#abas-cadernos");
        var ativo = null, original = "";
        var nomeDe = function (id) { var c = cadernos.filter(function (x) { return x.id === id; })[0]; return c ? c.nome : ""; };
        var desenharAbas = function () {
          comNota = Arm.cadernosComNota(chave);
          abas.innerHTML = cadernos.map(function (c) {
            var tem = comNota.indexOf(c.id) !== -1;
            return '<button type="button" class="aba-caderno' + (c.id === ativo ? " ativa" : "") + '" data-aba-caderno="' + esc(c.id) + '" aria-pressed="' + (c.id === ativo) + '"' +
              (tem ? ' title="Este versículo tem nota neste caderno"' : "") + ">" + esc(c.nome) + (tem ? ' <span aria-hidden="true">✎</span>' : "") + "</button>";
          }).join("");
        };
        // Ao trocar de caderno, o que já foi escrito fica guardado no caderno de antes.
        var guardarSeMudou = function () {
          if (ativo === null || area.value.trim() === original.trim()) return;
          Arm.salvarNota(chave, area.value, ativo);
          aviso("Nota guardada em “" + nomeDe(ativo) + "”.");
        };
        var abrirCaderno = function (id) {
          guardarSeMudou();
          ativo = id;
          prefs.cadernoAtual = id;
          salvarPrefs();
          area.value = original = Arm.obterNota(chave, id);
          corpo.querySelector("#nome-caderno-ativo").textContent = nomeDe(id);
          desenharAbas();
        };
        abrirCaderno(caderno);
        abas.addEventListener("click", function (e) {
          var aba = e.target.closest("[data-aba-caderno]");
          if (aba && aba.getAttribute("data-aba-caderno") !== ativo) { abrirCaderno(aba.getAttribute("data-aba-caderno")); area.focus(); }
        });
        var formulario = corpo.querySelector("#form-caderno-nota");
        corpo.querySelector("#mostrar-novo-caderno").addEventListener("click", function (e) {
          e.currentTarget.hidden = true;
          formulario.hidden = false;
          formulario.querySelector("input").focus();
        });
        formulario.addEventListener("submit", function (e) {
          e.preventDefault();
          var id;
          try { id = Arm.criarCaderno(formulario.querySelector("input").value); } catch (erro) { aviso(erro.message, 5000); return; }
          cadernos = Arm.listarCadernos();
          formulario.querySelector("input").value = "";
          formulario.hidden = true;
          corpo.querySelector("#mostrar-novo-caderno").hidden = false;
          abrirCaderno(id);
          area.focus();
        });
        corpo.querySelector("#salvar-nota").addEventListener("click", function () {
          Arm.salvarNota(chave, area.value, ativo);
          aviso(area.value.trim() ? "Nota salva em “" + nomeDe(ativo) + "”." : "Nota apagada.");
          estado.selecao = [];
          fecharPainel();
          redesenharNoLugar();
        });
        corpo.querySelector("#apagar-nota").addEventListener("click", function () {
          if (!Arm.obterNota(chave, ativo) || window.confirm("Apagar a nota deste versículo no caderno “" + nomeDe(ativo) + "”?")) {
            Arm.salvarNota(chave, "", ativo);
            aviso("Nota apagada.");
            fecharPainel();
            redesenharNoLugar();
          }
        });
        setTimeout(function () { area.focus(); }, 50);
      });
  }

  // ---- Anotações (lista, cópia de segurança)
  /** Textos para achar uma nota pela referência: "Jo 3.16 João 3.16 JHN.3.16". */
  function textosDaReferencia(chave) {
    var r = Refs.deChave(chave), l = Livros.porId(r.livro);
    return l ? l.abrev + " " + r.cap + "." + r.vers + " " + l.nome + " " + r.cap + "." + r.vers + " " + chave : chave;
  }
  function textoContaNotas(achadas, total, buscando) { return buscando ? achadas + " de " + total : String(total); }
  function htmlEtiquetas(notas) {
    var etiquetas = Busca.etiquetasDasNotas(notas).slice(0, 16);
    if (!etiquetas.length) return '<p class="dica">Dica: escreva #etiquetas dentro da nota (por exemplo, #graça) e busque por elas aqui.</p>';
    var atual = " " + Texto.normalizar(estado.buscaNotas || "") + " ";
    return etiquetas.map(function (e) {
      var ativa = atual.indexOf(" #" + Texto.normalizar(e.etiqueta) + " ") !== -1;
      return '<button type="button" class="etiqueta' + (ativa ? " ativa" : "") + '" data-etiqueta="' + esc(e.etiqueta) + '" aria-pressed="' + ativa + '">#' + esc(e.etiqueta) + " <small>" + e.n + "</small></button>";
    }).join(" ");
  }
  function htmlListaNotas(notas, itemNota, buscando) {
    if (notas.length) return '<ul class="lista-resultados">' + notas.map(itemNota).join("") + "</ul>";
    return '<p class="dica">' + (buscando ? "Nenhuma nota encontrada. Tente menos palavras, ou procure por referência (Jo 3.16) ou #etiqueta."
      : prefs.filtroCaderno ? "Nenhuma nota neste caderno." : "Selecione um versículo e toque em “Anotar”.") + "</p>";
  }

  function painelAnotacoes() {
    var cadernos = Arm.listarCadernos();
    var nomes = {};
    cadernos.forEach(function (c) { nomes[c.id] = c.nome; });
    if (prefs.filtroCaderno && !nomes[prefs.filtroCaderno]) prefs.filtroCaderno = "";
    var variosCadernos = cadernos.length > 1;
    var todasAsNotas = Arm.listarNotas(prefs.filtroCaderno).sort(function (a, b) { return (b.atualizada || "").localeCompare(a.atualizada || ""); });
    var notas = Busca.filtrarNotas(todasAsNotas, estado.buscaNotas || "", textosDaReferencia);
    var buscandoNotas = !!(estado.buscaNotas || "").trim();
    var marcadores = Arm.listarMarcadores();
    var destaques = Arm.listarDestaques();
    var item = function (chave, extra) {
      var r = Refs.deChave(chave);
      return '<li><button type="button" class="resultado" data-ir="' + esc(chave) + '"><span class="ref">' + esc(Refs.formatar(r, "curto")) + "</span> " + extra + "</button></li>";
    };
    var limiteNota = buscandoNotas ? 300 : 140;   // buscando, mostra um pouco mais para ver onde a palavra está
    // Nota: tocar leva ao versículo; o ✎ ao lado abre a nota no caderno dela.
    var itemNota = function (n) {
      var ref = Refs.formatar(Refs.deChave(n.chave), "curto");
      var nomeCaderno = nomes[n.caderno] || "";
      return '<li class="item-nota"><button type="button" class="resultado" data-ir="' + esc(n.chave) + '"><span class="ref">' + esc(ref) + "</span> " +
        (variosCadernos ? '<span class="etiqueta-caderno">' + esc(nomeCaderno) + "</span> " : "") +
        esc(n.texto.length > limiteNota ? n.texto.slice(0, limiteNota) + "…" : n.texto) + " <small>" + esc(dataCurta(n.atualizada)) + "</small></button>" +
        '<button type="button" class="botao-editar" data-editar-nota="' + esc(n.chave) + '" data-caderno="' + esc(n.caderno) + '" title="Editar esta nota"' +
        ' aria-label="Editar a nota de ' + esc(ref) + (variosCadernos ? " em " + esc(nomeCaderno) : "") + '">✎</button></li>';
    };
    var filtro = variosCadernos ? '<label for="filtro-caderno">Mostrar as notas de</label><select id="filtro-caderno"><option value="">Todos os cadernos</option>' +
      cadernos.map(function (c) {
        return '<option value="' + esc(c.id) + '"' + (c.id === prefs.filtroCaderno ? " selected" : "") + ">" + esc(c.nome) + " (" + c.notas + ")</option>";
      }).join("") + "</select>" : "";
    var secaoCadernos = '<h3 id="anotacoes-cadernos">Cadernos (' + cadernos.length + ")</h3>" +
      '<p class="dica">Separe as notas por assunto (por exemplo: Sermões, Escola Dominical, Devocional). Ao anotar um versículo, escolha o caderno.</p>' +
      '<div id="area-cadernos"><ul class="lista-cadernos">' + cadernos.map(function (c) {
        return '<li data-caderno-item="' + esc(c.id) + '"><span class="nome-caderno">' + esc(c.nome) + "</span> <small>" + (c.notas === 1 ? "1 nota" : c.notas + " notas") + "</small>" +
          (c.fixo ? "" : '<span class="acoes-caderno"><button type="button" class="link" data-renomear-caderno="' + esc(c.id) + '">Renomear</button>' +
            '<button type="button" class="link" data-apagar-caderno="' + esc(c.id) + '">Apagar</button></span>') + "</li>";
      }).join("") + "</ul>" +
      '<form class="novo-caderno" id="form-novo-caderno"><input type="text" id="nome-novo-caderno" maxlength="' + TAMANHO_NOME_CADERNO + '" placeholder="Novo caderno" aria-label="Nome do novo caderno">' +
      '<button type="submit" class="botao">Criar caderno</button></form></div>';
    var listas = Arm.listarListas();
    var secaoListas = '<h3 id="anotacoes-listas">Listas de versículos (' + listas.length + ")</h3>" +
      '<p class="dica">Junte versículos para um sermão ou um estudo e leia-os em sequência. Selecione versículos e toque em “Lista”, ou use o <b>+</b> nos resultados da busca.</p>' +
      (listas.length ? '<ul class="lista-cadernos lista-listas">' + listas.map(function (l) {
        return '<li><button type="button" class="link nome-lista" data-abrir-lista="' + esc(l.id) + '">' + esc(l.nome) + "</button> <small>" + textoVersiculos(l.itens) + "</small></li>";
      }).join("") + "</ul>" : "") +
      '<form class="novo-caderno" id="form-nova-lista"><input type="text" id="nome-nova-lista" maxlength="' + TAMANHO_NOME_CADERNO + '" placeholder="Nova lista" aria-label="Nome da nova lista">' +
      '<button type="submit" class="botao">Criar lista</button></form>' + htmlListasProntas();
    // Índice no alto: leva direto a cada parte do painel.
    var indice = '<nav class="indice-sobre" aria-label="Nesta página"><p><b>Nesta página:</b> ' +
      [["anotacoes-notas", "Notas"], ["anotacoes-cadernos", "Cadernos"], ["anotacoes-listas", "Listas"], ["anotacoes-marcadores", "Marcadores"],
        ["anotacoes-destaques", "Destaques"], ["anotacoes-copia", "Cópia de segurança"]].map(function (p) {
        return '<button type="button" class="link" data-ir-ficha="' + p[0] + '">' + p[1] + "</button>";
      }).join(" · ") + "</p></nav>";
    var copia = Arm.estadoCopia();
    var situacao = situacaoCopia(copia);
    var html =
      (copia.atrasada ? '<div class="alerta-copia" id="alerta-copia"><p><b>Hora de guardar uma cópia.</b> ' + esc(situacao) + "</p>" +
        '<button type="button" class="botao-principal" id="exportar-agora">Baixar minhas anotações</button></div>' : "") +
      indice +
      '<h3 id="anotacoes-notas">Notas (<span id="conta-notas">' + textoContaNotas(notas.length, todasAsNotas.length, buscandoNotas) + "</span>)</h3>" +
      (todasAsNotas.length ? '<form class="busca-notas" id="form-busca-notas" role="search" aria-label="Buscar nas minhas notas">' +
        '<label for="busca-notas" class="sr-only">Buscar nas minhas notas</label>' +
        '<input id="busca-notas" type="search" value="' + esc(estado.buscaNotas || "") + '" placeholder="Buscar nas notas" autocomplete="off" enterkeyhint="search"></form>' +
        '<div id="etiquetas-notas" class="etiquetas-notas">' + htmlEtiquetas(todasAsNotas) + "</div>" : "") +
      filtro +
      '<div id="lista-notas">' + htmlListaNotas(notas, itemNota, buscandoNotas) + "</div>" +
      secaoCadernos + secaoListas +
      '<h3 id="anotacoes-marcadores">Marcadores (' + marcadores.length + ")</h3>" +
      (marcadores.length ? '<ul class="lista-resultados">' + marcadores.map(function (m) { return item(m.chave, "<small>" + esc(dataCurta(m.criado)) + "</small>"); }).join("") + "</ul>"
        : '<p class="dica">Selecione um versículo e toque em “Marcar”.</p>') +
      '<h3 id="anotacoes-destaques">Destaques (' + destaques.length + ")</h3>" +
      (destaques.length ? '<ul class="lista-resultados">' + destaques.sort(function (a, b) { return a.chave.localeCompare(b.chave); }).map(function (d) {
        return item(d.chave, '<span class="bolinha cor-' + esc(d.cor) + '"></span>');
      }).join("") + "</ul>" : '<p class="dica">Selecione versículos e escolha uma cor.</p>') +
      '<h3 id="anotacoes-copia">Cópia de segurança</h3><p class="dica">Suas anotações (notas, cadernos, listas, marcadores, destaques, favoritas, últimas passagens e plano de leitura) ficam <b>só neste aparelho</b>. Guarde uma cópia ou passe para outro aparelho:</p>' +
      '<p class="dica" id="situacao-copia"' + (situacao ? "" : " hidden") + ">" + esc(situacao) + "</p>" +
      '<div class="linha-botoes"><button type="button" class="botao" id="exportar">Baixar minhas anotações</button>' +
      '<label class="botao" for="importar">Restaurar de um arquivo</label><input type="file" id="importar" accept=".json,application/json" class="sr-only"></div>' +
      '<div class="caixa-restaurar" id="restaurar" hidden></div>';
    abrirPainel("anotacoes", "Minhas anotações", html, function (corpo) {
      var seletor = corpo.querySelector("#filtro-caderno");
      if (seletor) seletor.addEventListener("change", function () { prefs.filtroCaderno = seletor.value; salvarPrefs(); painelAnotacoes(); });
      ligarCadernos(corpo.querySelector("#area-cadernos"), cadernos);
      var campoNotas = corpo.querySelector("#busca-notas");
      if (campoNotas) {
        var atualizarNotas = function () {
          estado.buscaNotas = campoNotas.value;
          var buscando = !!campoNotas.value.trim();
          var achadas = Busca.filtrarNotas(todasAsNotas, campoNotas.value, textosDaReferencia);
          limiteNota = buscando ? 300 : 140;
          corpo.querySelector("#lista-notas").innerHTML = htmlListaNotas(achadas, itemNota, buscando);
          corpo.querySelector("#conta-notas").textContent = textoContaNotas(achadas.length, todasAsNotas.length, buscando);
          corpo.querySelector("#etiquetas-notas").innerHTML = htmlEtiquetas(todasAsNotas);
        };
        campoNotas.addEventListener("input", atualizarNotas);
        corpo.querySelector("#form-busca-notas").addEventListener("submit", function (e) { e.preventDefault(); });
        corpo.querySelector("#etiquetas-notas").addEventListener("click", function (e) {
          var b = e.target.closest("[data-etiqueta]");
          if (!b) return;
          var tag = "#" + b.getAttribute("data-etiqueta");
          var partes = campoNotas.value.split(/\s+/).filter(Boolean);
          var norm = Texto.normalizar(tag);
          var i = partes.findIndex(function (p) { return Texto.normalizar(p) === norm; });
          if (i === -1) partes.push(tag); else partes.splice(i, 1);
          campoNotas.value = partes.join(" ");
          atualizarNotas();
        });
      }
      corpo.querySelector("#form-nova-lista").addEventListener("submit", function (e) {
        e.preventDefault();
        var id;
        try { id = Arm.criarLista(corpo.querySelector("#nome-nova-lista").value); } catch (erro) { aviso(erro.message, 5000); return; }
        aviso("Lista criada. Digite referências para adicionar versículos a ela.", 5000);
        painelLista(id, { foco: "#ref-lista" });
      });
      var exportar = function () {
        baixarCopia();
        aviso("Arquivo baixado. Guarde-o em local seguro (por exemplo, no computador ou num pendrive).", 6000);
        // Atualiza a situação da cópia sem redesenhar o painel (a rolagem fica onde está).
        var alerta = corpo.querySelector("#alerta-copia");
        if (alerta) alerta.remove();
        var linha = corpo.querySelector("#situacao-copia");
        linha.textContent = situacaoCopia(Arm.estadoCopia());
        linha.hidden = !linha.textContent;
      };
      corpo.querySelector("#exportar").addEventListener("click", exportar);
      if (corpo.querySelector("#exportar-agora")) corpo.querySelector("#exportar-agora").addEventListener("click", exportar);
      corpo.querySelector("#importar").addEventListener("change", function (e) {
        var arquivo = e.target.files[0];
        e.target.value = "";   // para que escolher o mesmo arquivo de novo também funcione
        if (!arquivo) return;
        var leitor = new FileReader();
        leitor.onload = function () { mostrarRestauracao(corpo, String(leitor.result)); };
        leitor.onerror = function () { aviso("Não foi possível ler o arquivo.", 6000); };
        leitor.readAsText(arquivo);
      });
    });
  }

  /** Criar, renomear e apagar cadernos no painel Anotações. */
  function ligarCadernos(area, cadernos) {
    var achar = function (id) { return cadernos.filter(function (c) { return c.id === id; })[0]; };
    area.addEventListener("submit", function (e) {
      e.preventDefault();
      var campo = e.target.querySelector("input");
      var idRenomear = e.target.getAttribute("data-form-renomear");
      try {
        if (idRenomear) {
          Arm.renomearCaderno(idRenomear, campo.value);
          aviso("Caderno renomeado.");
        } else {
          var novo = Arm.criarCaderno(campo.value);
          aviso("Caderno “" + Arm.listarCadernos().filter(function (c) { return c.id === novo; })[0].nome + "” criado.");
        }
      } catch (erro) { aviso(erro.message, 5000); return; }
      painelAnotacoes();
    });
    area.addEventListener("click", function (e) {
      if (e.target.closest("[data-cancelar-caderno]")) { painelAnotacoes(); return; }
      var renomear = e.target.closest("[data-renomear-caderno]");
      var apagar = e.target.closest("[data-apagar-caderno]");
      var confirmar = e.target.closest("[data-confirmar-apagar]");
      if (renomear) {
        var c = achar(renomear.getAttribute("data-renomear-caderno"));
        var linha = renomear.closest("li");
        linha.innerHTML = '<form class="novo-caderno" data-form-renomear="' + esc(c.id) + '"><input type="text" maxlength="' + TAMANHO_NOME_CADERNO + '" value="' + esc(c.nome) + '" aria-label="Novo nome do caderno">' +
          '<button type="submit" class="botao">Salvar</button><button type="button" class="link" data-cancelar-caderno>Cancelar</button></form>';
        var campo = linha.querySelector("input");
        campo.focus();
        campo.select();
      } else if (apagar) {
        var alvo = achar(apagar.getAttribute("data-apagar-caderno"));
        apagar.closest("li").innerHTML = '<p class="confirmar-caderno">Apagar o caderno “<b>' + esc(alvo.nome) + "</b>”? " +
          (!alvo.notas ? "Ele está vazio." : alvo.notas === 1 ? "A nota dele vai para “" + esc(NOME_GERAL) + "”; nada se perde."
            : "As " + alvo.notas + " notas dele vão para “" + esc(NOME_GERAL) + "”; nada se perde.") + "</p>" +
          '<button type="button" class="botao" data-confirmar-apagar="' + esc(alvo.id) + '">Confirmar: apagar</button>' +
          '<button type="button" class="link" data-cancelar-caderno>Cancelar</button>';
      } else if (confirmar) {
        var id = confirmar.getAttribute("data-confirmar-apagar");
        var nome = achar(id).nome;
        var levadas = Arm.apagarCaderno(id);
        if (prefs.filtroCaderno === id) prefs.filtroCaderno = "";
        if (prefs.cadernoAtual === id) prefs.cadernoAtual = GERAL;
        salvarPrefs();
        aviso("Caderno “" + nome + "” apagado." + (!levadas ? "" : levadas === 1 ? " A nota dele foi para “" + NOME_GERAL + "”." : " As " + levadas + " notas dele foram para “" + NOME_GERAL + "”."), 6000);
        painelAnotacoes();
        redesenharNoLugar();
      }
    });
  }

  // ---- Listas de versículos: escolher a lista, a lista aberta e a leitura em sequência
  function textoVersiculos(n) { return n === 1 ? "1 versículo" : n + " versículos"; }

  /** O que aconteceu ao adicionar versículos a uma lista, numa frase. */
  function mensagemAdicao(r, nome) {
    var partes = [];
    if (r.entram) partes.push((r.entram === 1 ? "1 versículo adicionado" : r.entram + " versículos adicionados") + " à lista “" + nome + "”.");
    if (r.repetidos) {
      partes.push(r.entram ? (r.repetidos === 1 ? "1 já estava nela." : r.repetidos + " já estavam nela.")
        : (r.repetidos === 1 ? "O versículo já estava" : "Os " + r.repetidos + " versículos já estavam") + " na lista “" + nome + "”.");
    }
    if (r.foraDoLimite) {
      partes.push("A lista chegou ao máximo de " + LIMITE_LISTA + " versículos: " + (r.foraDoLimite === 1 ? "1 ficou" : r.foraDoLimite + " ficaram") + " de fora.");
    }
    return partes.join(" ") || "Nada foi adicionado.";
  }

  /** Botão "+" de um resultado (busca, ocorrências do Strong): adiciona o versículo a uma lista. */
  function botaoParaLista(x) {
    return '<button type="button" class="botao-editar" data-por-na-lista="' + esc(Refs.chave(x.livro, x.cap, x.vers)) + '" title="Adicionar a uma lista"' +
      ' aria-label="Adicionar ' + esc(Refs.formatar(x, "curto")) + ' a uma lista">+</button>';
  }

  /** Botão para adicionar todos os versículos de um resultado a uma lista (os versículos ficam guardados
      em estado.conjuntos enquanto o painel estiver aberto). */
  function botaoTodosParaLista(lugares, descricao) {
    var token = "c" + (Object.keys(estado.conjuntos).length + 1);
    estado.conjuntos[token] = { chaves: lugares.map(function (x) { return Refs.chave(x.livro, x.cap, x.vers); }), descricao: descricao };
    return '<p class="linha-todos"><button type="button" class="botao" data-por-todos="' + token + '">' +
      (lugares.length === 1 ? "Adicionar o versículo a uma lista" : "Adicionar os " + lugares.length + " a uma lista") + "</button></p>";
  }

  /** Caixa "Adicionar à lista": escolhe uma lista, ou cria uma nova, para os versículos dados.
      "depois" (opcional) roda depois de adicionar. */
  function escolherLista(chaves, descricao, depois) {
    if (!chaves.length) return;
    var listas = Arm.listarListas();
    // A lista usada por último vem primeiro: um toque (ou Enter) basta para repetir.
    listas.sort(function (a, b) { return (b.id === prefs.listaAtual) - (a.id === prefs.listaAtual); });
    estado.escolha = { chaves: chaves, depois: depois || null, foco: document.activeElement };
    var caixa = el.escolherLista;
    caixa.innerHTML = '<h2 id="escolher-lista-titulo">Adicionar à lista</h2>' +
      '<p class="dica" id="escolher-lista-o-que">' + esc(descricao) + "</p>" +
      (listas.length ? '<div class="opcoes-lista">' + listas.map(function (l) {
        return '<button type="button" class="opcao-lista" data-escolher-lista="' + esc(l.id) + '"><b>' + esc(l.nome) + "</b><small>" + textoVersiculos(l.itens) + "</small></button>";
      }).join("") + "</div>" : '<p class="dica">Você ainda não tem listas. Dê um nome à primeira:</p>') +
      '<form class="novo-caderno" id="form-lista-escolha"><input type="text" id="nome-lista-escolha" maxlength="' + TAMANHO_NOME_CADERNO + '"' +
      ' placeholder="Nova lista" aria-label="Nome da nova lista">' +
      '<button type="submit" class="botao">Criar e adicionar</button></form>' +
      '<button type="button" class="fechar-caixa" data-fechar-escolha aria-label="Fechar">✕</button>';
    caixa.hidden = false;
    (caixa.querySelector(".opcao-lista") || caixa.querySelector("input")).focus({ preventScroll: true });
  }

  /** Fecha a caixa de escolha. Com "devolverFoco", o foco volta para onde estava antes de abrir. */
  function fecharEscolha(devolverFoco) {
    if (el.escolherLista.hidden) return;
    var foco = estado.escolha && estado.escolha.foco;
    el.escolherLista.hidden = true;
    el.escolherLista.innerHTML = "";
    estado.escolha = null;
    if (devolverFoco && foco && document.body.contains(foco) && typeof foco.focus === "function") foco.focus({ preventScroll: true });
  }

  /** Adiciona os versículos da caixa aberta à lista escolhida. */
  function porNaLista(id) {
    var escolha = estado.escolha;
    if (!escolha) return;
    var r;
    try { r = Arm.adicionarNaLista(id, escolha.chaves); } catch (erro) { aviso(erro.message, 5000); return; }
    var nome = Arm.obterLista(id).nome;
    prefs.listaAtual = id;
    salvarPrefs();
    fecharEscolha(true);
    if (escolha.depois) escolha.depois(r);
    atualizarRoteiro();
    if (estado.painel === "lista" && estado.listaAberta === id) painelLista(id, { manterRolagem: true });
    aviso(mensagemAdicao(r, nome), 6000, { rotulo: "Ver a lista", fazer: function () { painelLista(id); } });
  }

  /** Ordem bíblica: livro (na ordem do cânon), capítulo e versículo. */
  function compararChaves(a, b) {
    var x = Refs.deChave(a), y = Refs.deChave(b);
    var lx = Livros.porId(x.livro), ly = Livros.porId(y.livro);
    return ((lx ? lx.indice : 999) - (ly ? ly.indice : 999)) || x.cap - y.cap || x.vers - y.vers;
  }

  /** Quantos versículos tem o capítulo: pela versão atual ou, se ela não tiver o livro, por outra já carregada. */
  function versosNoCapitulo(livro, cap) {
    var candidatas = [versaoAtual()].concat(versoesComparadas()).concat(Object.keys(Biblia.versoes).map(function (k) { return Biblia.versoes[k]; }));
    for (var i = 0; i < candidatas.length; i++) {
      var dados = candidatas[i] && candidatas[i].livros[livro];
      if (dados && dados.caps[cap - 1]) return dados.caps[cap - 1].length;
    }
    return 0;
  }

  /** Chaves dos versículos de referências digitadas ("Rm 8.28-30; Sl 23"); capítulo sem versículo vira
      o capítulo inteiro. Devolve { chaves, erros }. */
  function chavesDasReferencias(texto) {
    var chaves = [], erros = [];
    Refs.analisarVarias(texto).forEach(function (r) {
      if (r.erro) { erros.push(r.erro); return; }
      var faixa = function (cap, ini, fim) {
        var n = versosNoCapitulo(r.livro, cap);
        var nomeCap = Refs.formatar({ livro: r.livro, cap: cap }, "curto");
        if (!n) { erros.push("Não encontrei " + nomeCap + " nas versões abertas."); return; }
        if (ini > n) { erros.push(nomeCap + " tem " + n + " versículos."); return; }
        for (var v = ini; v <= Math.min(fim, n) && chaves.length < LIMITE_LISTA; v++) chaves.push(Refs.chave(r.livro, cap, v));
      };
      var c;
      if (r.lista) r.lista.forEach(function (f) { faixa(r.cap, f[0], f[1]); });
      else if (r.vers !== undefined && r.capFim !== undefined) {
        for (c = r.cap; c <= r.capFim; c++) faixa(c, c === r.cap ? r.vers : 1, c === r.capFim ? r.versFim : Infinity);
      } else if (r.vers !== undefined) faixa(r.cap, r.vers, r.versFim || r.vers);
      else for (c = r.cap; c <= (r.capFim || r.cap); c++) faixa(c, 1, Infinity);
    });
    return { chaves: chaves, erros: erros };
  }

  /** O versículo que tem o texto: numa ponte ("18-19"), o 19 aponta para o 18, onde o texto está. */
  function versoComTexto(versao, livro, cap, v) {
    return textoVerso(versao, livro, cap, v) ? v : inicioDaPonte(versao, livro, cap, v) || v;
  }

  /** Texto da lista para copiar ou baixar: versículos seguidos do mesmo capítulo vão juntos, cada trecho
      com a sua referência, do jeito escolhido em Ajustes > Cópia de versículos. */
  function gruposDeChaves(itens) {
    var grupos = [];
    itens.forEach(function (chave) {
      var r = Refs.deChave(chave);
      var ultimo = grupos[grupos.length - 1];
      if (ultimo && ultimo.livro === r.livro && ultimo.cap === r.cap && r.vers === ultimo.versos[ultimo.versos.length - 1] + 1) ultimo.versos.push(r.vers);
      else grupos.push({ livro: r.livro, cap: r.cap, versos: [r.vers] });
    });
    return grupos;
  }

  /** "Jo 3.16-18; Rm 5.8": as referências de uma lista de chaves, versículos seguidos juntos. */
  function referenciasDeChaves(itens, estilo) {
    return gruposDeChaves(itens).map(function (g) {
      return Refs.formatar({ livro: g.livro, cap: g.cap, vers: g.versos[0], versFim: g.versos[g.versos.length - 1] }, estilo || "curto");
    }).join("; ");
  }

  function textoDaLista(itens, versao) {
    var grupos = gruposDeChaves(itens);
    return grupos.map(function (g) {
      var ref = Refs.formatar({ livro: g.livro, cap: g.cap, vers: g.versos[0], versFim: g.versos[g.versos.length - 1] }, "longo");
      var versos = g.versos.map(function (v) { return versoComTexto(versao, g.livro, g.cap, v); })
        .filter(function (v, i, todos) { return todos.indexOf(v) === i; });
      var trechos = itensCopia(versao, g.livro, g.cap, versos).filter(function (x) { return x.texto; });
      if (!trechos.length) return ref + " — não está na " + versao.sigla + ".";
      return Texto.montarCopia(trechos, ref + " (" + versao.sigla + ")", opcoesCopia());
    }).join("\n\n");
  }

  /** A lista em Markdown, com o texto completo dos versículos na versão dada: título, uma seção por trecho
      (versículos em citação, com o número em negrito) e o crédito da versão no fim. Serve para colar em
      editores, imprimir ou mandar ao grupo. */
  function markdownDaLista(nome, itens, versao) {
    var partes = ["# " + nome, "", "*" + APP.nome + " · " + APP.igreja + " · " + dataCurta(new Date().toISOString()) + " · texto: " + versao.sigla + "*", ""];
    gruposDeChaves(itens).forEach(function (g) {
      var ref = Refs.formatar({ livro: g.livro, cap: g.cap, vers: g.versos[0], versFim: g.versos[g.versos.length - 1] }, "longo");
      partes.push("## " + ref + " (" + versao.sigla + ")", "");
      var versos = g.versos.map(function (v) { return versoComTexto(versao, g.livro, g.cap, v); })
        .filter(function (v, i, todos) { return todos.indexOf(v) === i; });
      var trechos = itensCopia(versao, g.livro, g.cap, versos).filter(function (x) { return x.texto; });
      if (!trechos.length) partes.push("> *Não está na " + versao.sigla + ".*", "");
      else {
        trechos.forEach(function (x) { partes.push("> **" + (x.fim > x.inicio ? x.inicio + "-" + x.fim : x.inicio) + "** " + x.texto, ">"); });
        partes.pop();
        partes.push("");
      }
    });
    partes.push("---", "", "Texto bíblico: " + versao.nome + " (" + versao.sigla + "). " + (versao.licenca && versao.licenca.credito ? versao.licenca.credito : ""), "");
    return partes.join("\n");
  }

  function nomeArquivoLista(lista, extensao) {
    return "lista-" + (Texto.normalizar(lista.nome).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "versiculos") + "-" + hojeLocal() + extensao;
  }

  /** "Listas prontas para EBD e PG": cada uma com os grupos, de onde vieram os versículos e um botão para importar. */
  function htmlListasProntas() {
    var prontas = window.BibliaListasProntas || [];
    if (!prontas.length) return "";
    return '<h4 id="anotacoes-listas-prontas">Listas prontas para EBD e PG</h4>' +
      '<p class="dica">Os versículos vêm dos textos de prova da Confissão Batista de 1689 e do Breve Catecismo, que estão em “Estudo”. A Escritura é a autoridade; as confissões servem de apoio. Um toque cria a lista em “Minhas listas” (ou completa uma que já tenha o mesmo nome).</p>' +
      '<ul class="listas-prontas">' + prontas.map(function (l) {
        var total = l.grupos.reduce(function (n, g) { return n + g.versiculos.length; }, 0);
        return '<li class="lista-pronta" data-lista-pronta="' + esc(l.id) + '"><p><b>' + esc(l.nome) + "</b> <small>" + textoVersiculos(total) + "</small></p>" +
          '<p class="dica">' + esc(l.descricao) + "</p>" +
          "<details><summary>Ver os grupos e de onde vieram</summary>" + l.grupos.map(function (g) {
            return "<h4>" + esc(g.titulo) + '</h4><p class="fonte-grupo">Fonte: ' + esc(g.fontes.join("; ")) + '.</p><p class="refs-grupo">' + esc(referenciasDeChaves(g.versiculos)) + "</p>";
          }).join("") + "</details>" +
          '<button type="button" class="botao" data-importar-lista-pronta="' + esc(l.id) + '">Adicionar às minhas listas</button></li>';
      }).join("") + "</ul>";
  }

  /** Cria a lista (ou completa a de mesmo nome) com os versículos da lista pronta e abre o resultado. */
  function importarListaPronta(idPronta) {
    var pronta = (window.BibliaListasProntas || []).filter(function (l) { return l.id === idPronta; })[0];
    if (!pronta) return;
    var chaves = [];
    pronta.grupos.forEach(function (g) { g.versiculos.forEach(function (k) { if (chaves.indexOf(k) === -1) chaves.push(k); }); });
    var existente = Arm.listarListas().filter(function (l) { return l.nome.toLocaleLowerCase("pt-BR") === pronta.nome.toLocaleLowerCase("pt-BR"); })[0];
    var id, r;
    try {
      id = existente ? existente.id : Arm.criarLista(pronta.nome);
      r = Arm.adicionarNaLista(id, chaves);
    } catch (erro) { aviso(erro.message, 5000); return; }
    painelLista(id);
    aviso(mensagemAdicao(r, pronta.nome), 7000);
  }

  /** Baixa a lista como arquivo, com o texto dos versículos e o crédito da versão: .txt ou .md (Markdown). */
  function baixarLista(id, formato) {
    var lista = Arm.obterLista(id);
    var A = versaoAtual();
    var md = formato === "md";
    var nome = nomeArquivoLista(lista, md ? ".md" : ".txt");
    baixarArquivo(nome,
      md ? markdownDaLista(lista.nome, lista.itens, A) :
        "Lista de versículos: " + lista.nome + "\n" + APP.nome + " · " + APP.igreja + " · " + dataCurta(new Date().toISOString()) + "\n\n" +
        textoDaLista(lista.itens, A) + "\n\n" +
        "Texto bíblico: " + A.nome + " (" + A.sigla + "). " + (A.licenca && A.licenca.credito ? A.licenca.credito : "") + "\n",
      md ? "text/markdown;charset=utf-8" : "text/plain;charset=utf-8");
    aviso("Arquivo baixado: " + nome, 6000);
  }

  /** A lista aberta: os versículos com o texto, para ler em sequência, reordenar, copiar e baixar.
      opcoes: { manterRolagem, foco (seletor do elemento que recebe o foco) }. */
  function painelLista(id, opcoes) {
    opcoes = opcoes || {};
    var lista = Arm.obterLista(id);
    if (!lista) { aviso("Lista não encontrada."); painelAnotacoes(); return; }
    var rolagem = opcoes.manterRolagem && estado.painel === "lista" ? el.painelCorpo.scrollTop : 0;
    estado.listaAberta = id;
    if (prefs.listaAtual !== id) { prefs.listaAtual = id; salvarPrefs(); }
    var A = versaoAtual();
    var n = lista.itens.length;
    var itens = lista.itens.map(function (chave, i) {
      var r = Refs.deChave(chave);
      var ref = Refs.formatar(r, "curto");
      var t = textoExibido(A, r.livro, r.cap, versoComTexto(A, r.livro, r.cap, r.vers));
      var txt = t ? '<span class="txt" lang="' + esc(A.idioma) + '"' + atributoDir(A) + ">" + Texto.removerStrong(t).replace(/<f>[^<]*<\/f>/g, "") + "</span>"
        : '<span class="dica">(não está na ' + esc(A.sigla) + ")</span>";
      return '<li class="item-com-botao item-lista">' +
        '<button type="button" class="resultado" data-ir-lista="' + i + '" title="Ir a ' + esc(ref) + ' e ler a lista em sequência"><span class="ref">' + esc(ref) + "</span> " + txt + "</button>" +
        '<span class="controles-item">' +
        '<button type="button" class="botao-editar" data-mover-item="-1" data-chave="' + esc(chave) + '" title="Subir" aria-label="Subir ' + esc(ref) + '"' + (i === 0 ? " disabled" : "") + ">▲</button>" +
        '<button type="button" class="botao-editar" data-mover-item="1" data-chave="' + esc(chave) + '" title="Descer" aria-label="Descer ' + esc(ref) + '"' + (i === n - 1 ? " disabled" : "") + ">▼</button>" +
        '<button type="button" class="botao-editar" data-tirar-item="' + esc(chave) + '" title="Tirar da lista" aria-label="Tirar ' + esc(ref) + ' da lista">✕</button>' +
        "</span></li>";
    }).join("");
    abrirPainel("lista", "Lista: " + lista.nome,
      '<button type="button" class="link voltar" data-voltar-anotacoes>‹ Minhas anotações</button>' +
      '<p class="dica" id="resumo-lista">' + textoVersiculos(n) + (n ? " · texto na " + esc(A.sigla) : "") + (lista.criado ? " · criada em " + esc(dataCurta(lista.criado)) : "") + "</p>" +
      '<form class="novo-caderno" id="form-ref-lista"><label class="sr-only" for="ref-lista">Referências para adicionar à lista</label>' +
      '<input type="text" id="ref-lista" placeholder="Ex.: Rm 8.28-30" autocomplete="off" spellcheck="false" enterkeyhint="done">' +
      '<button type="submit" class="botao">Adicionar</button></form>' +
      (n ? '<div class="linha-botoes">' +
          '<button type="button" class="botao-principal" id="ler-lista">Ler em sequência</button>' +
          '<button type="button" class="botao" id="copiar-lista">Copiar tudo</button>' +
          '<button type="button" class="botao" id="baixar-lista" title="Arquivo .txt com o texto completo dos versículos">Baixar texto (.txt)</button>' +
          '<button type="button" class="botao" id="copiar-lista-md" title="Copia a lista em Markdown, com o texto completo, para colar num editor">Copiar em Markdown</button>' +
          '<button type="button" class="botao" id="baixar-lista-md" title="Arquivo .md com o texto completo dos versículos">Baixar (.md)</button>' +
          (n > 1 ? '<button type="button" class="botao" id="ordenar-lista">Ordem bíblica</button>' : "") +
        "</div>" +
        '<ol class="lista-resultados itens-lista" id="itens-lista">' + itens + "</ol>"
        : '<p class="dica">A lista está vazia. Digite referências acima, ou selecione versículos no texto e toque em “Lista”, ou use o <b>+</b> nos resultados da busca.</p>') +
      '<div class="gerir-lista" id="gerir-lista"><button type="button" class="link" id="renomear-lista">Renomear a lista</button>' +
      '<button type="button" class="link" id="apagar-lista">Apagar a lista</button></div>',
      function (corpo) {
        corpo.querySelector("#form-ref-lista").addEventListener("submit", function (e) {
          e.preventDefault();
          var campo = corpo.querySelector("#ref-lista");
          if (!campo.value.trim()) return;
          var achadas = chavesDasReferencias(campo.value);
          if (!achadas.chaves.length) { aviso(achadas.erros[0] || "Digite uma referência, por exemplo: Rm 8.28-30", 6000); return; }
          var r;
          try { r = Arm.adicionarNaLista(id, achadas.chaves); } catch (erro) { aviso(erro.message, 5000); return; }
          atualizarRoteiro();
          painelLista(id, { manterRolagem: true, foco: "#ref-lista" });
          aviso(mensagemAdicao(r, lista.nome) + (achadas.erros.length ? " " + achadas.erros[0] : ""), 7000);
        });
        var botao = function (sel, fazer) { var b = corpo.querySelector(sel); if (b) b.addEventListener("click", fazer); };
        botao("#ler-lista", function () { iniciarRoteiro(id, 0); });
        botao("#copiar-lista", function () {
          copiarTexto(textoDaLista(Arm.obterLista(id).itens, versaoAtual())).then(function () { aviso("Lista copiada: " + textoVersiculos(n) + "."); },
            function () { aviso("Não consegui copiar automaticamente. Use “Baixar texto”.", 6000); });
        });
        botao("#baixar-lista", function () { baixarLista(id, "txt"); });
        botao("#baixar-lista-md", function () { baixarLista(id, "md"); });
        botao("#copiar-lista-md", function () {
          var l = Arm.obterLista(id);
          copiarTexto(markdownDaLista(l.nome, l.itens, versaoAtual())).then(function () { aviso("Lista copiada em Markdown: " + textoVersiculos(n) + "."); },
            function () { aviso("Não consegui copiar automaticamente. Use “Baixar (.md)”.", 6000); });
        });
        botao("#ordenar-lista", function () {
          var mudou = Arm.ordenarLista(id, compararChaves);
          if (mudou) { atualizarRoteiro(); painelLista(id, { manterRolagem: true, foco: "#ordenar-lista" }); }
          aviso(mudou ? "Lista posta na ordem dos livros da Bíblia." : "A lista já estava na ordem bíblica.");
        });
        var lugar = corpo.querySelector("#itens-lista");
        if (lugar) lugar.addEventListener("click", function (e) {
          var ir = e.target.closest("[data-ir-lista]");
          var mover = e.target.closest("[data-mover-item]");
          var tirar = e.target.closest("[data-tirar-item]");
          if (ir) {
            iniciarRoteiro(id, +ir.getAttribute("data-ir-lista"));
          } else if (mover) {
            var chave = mover.getAttribute("data-chave"), passo = +mover.getAttribute("data-mover-item");
            if (!Arm.moverNaLista(id, chave, passo)) return;
            atualizarRoteiro();
            painelLista(id, { manterRolagem: true, foco: '[data-mover-item="' + passo + '"][data-chave="' + chave + '"]' });
          } else if (tirar) {
            var k = tirar.getAttribute("data-tirar-item");
            var pos = Arm.tirarDaLista(id, k);
            if (pos === -1) return;
            atualizarRoteiro();
            painelLista(id, { manterRolagem: true });
            aviso(Refs.formatar(Refs.deChave(k), "curto") + " saiu da lista.", 6000, { rotulo: "Desfazer", fazer: function () {
              try { Arm.adicionarNaLista(id, [k], pos); } catch (erro) { aviso(erro.message, 5000); return; }
              atualizarRoteiro();
              if (estado.painel === "lista" && estado.listaAberta === id) painelLista(id, { manterRolagem: true });
            } });
          }
        });
        var gerir = corpo.querySelector("#gerir-lista");
        gerir.addEventListener("click", function (e) {
          if (e.target.closest("#renomear-lista")) {
            gerir.innerHTML = '<form class="novo-caderno" id="form-renomear-lista"><input type="text" maxlength="' + TAMANHO_NOME_CADERNO + '" value="' + esc(lista.nome) + '" aria-label="Novo nome da lista">' +
              '<button type="submit" class="botao">Salvar</button><button type="button" class="link" data-cancelar-lista>Cancelar</button></form>';
            var campo = gerir.querySelector("input");
            campo.focus();
            campo.select();
          } else if (e.target.closest("#apagar-lista")) {
            gerir.innerHTML = '<p class="confirmar-caderno">Apagar a lista “<b>' + esc(lista.nome) + "</b>”" + (n ? " (" + textoVersiculos(n) + ")" : "") +
              "? Só a lista é apagada: os versículos continuam na Bíblia, e as suas notas e marcadores continuam onde estão.</p>" +
              '<button type="button" class="botao" id="confirmar-apagar-lista">Confirmar: apagar</button>' +
              '<button type="button" class="link" data-cancelar-lista>Cancelar</button>';
          } else if (e.target.closest("#confirmar-apagar-lista")) {
            Arm.apagarLista(id);
            if (prefs.listaAtual === id) prefs.listaAtual = "";
            salvarPrefs();
            atualizarRoteiro();
            painelAnotacoes();
            mostrarFicha("anotacoes-listas");
            aviso("Lista “" + lista.nome + "” apagada.");
          } else if (e.target.closest("[data-cancelar-lista]")) {
            painelLista(id, { manterRolagem: true });
          }
        });
        gerir.addEventListener("submit", function (e) {
          e.preventDefault();
          try { Arm.renomearLista(id, e.target.querySelector("input").value); } catch (erro) { aviso(erro.message, 5000); return; }
          atualizarRoteiro();
          painelLista(id, { manterRolagem: true });
          aviso("Lista renomeada.");
        });
      });
    el.painelCorpo.scrollTop = rolagem;   // outra lista (ou a mesma, sem "manterRolagem") começa do alto
    if (opcoes.foco) {
      var alvo = el.painelCorpo.querySelector(opcoes.foco);
      if (alvo && alvo.disabled) alvo = alvo.parentNode.querySelector("button:not([disabled])");
      if (alvo) alvo.focus({ preventScroll: true });
    }
  }

  /** Começa a ler a lista em sequência a partir da posição "indice" (0 = o primeiro versículo). */
  function iniciarRoteiro(id, indice) {
    prefs.roteiro = { lista: id, indice: indice || 0 };
    salvarPrefs();
    irNoRoteiro(0);
  }

  /** Vai ao versículo atual da sequência (passo 0), ao anterior (-1) ou ao seguinte (1). */
  function irNoRoteiro(passo) {
    var lista = atualizarRoteiro();
    if (!lista) return;
    var i = Math.min(Math.max(prefs.roteiro.indice + passo, 0), lista.itens.length - 1);
    if (i !== prefs.roteiro.indice) { prefs.roteiro.indice = i; salvarPrefs(); atualizarRoteiro(); }
    var r = Refs.deChave(lista.itens[i]);
    if (ehCelular()) fecharPainel();
    navegar(r.livro, r.cap, [r.vers]);
  }

  function sairDoRoteiro() {
    prefs.roteiro = null;
    salvarPrefs();
    atualizarRoteiro();
  }

  /** Mostra ou esconde a barra da leitura em sequência. Devolve a lista em leitura (ou null). */
  function atualizarRoteiro() {
    var r = prefs.roteiro;
    var lista = r && typeof r === "object" ? Arm.obterLista(r.lista) : null;
    if (r && (!lista || !lista.itens.length)) { prefs.roteiro = null; salvarPrefs(); lista = null; }
    el.roteiro.hidden = !lista;
    if (!lista) return null;
    var i = Math.min(Math.max(Math.floor(+r.indice) || 0, 0), lista.itens.length - 1);
    if (i !== r.indice) { r.indice = i; salvarPrefs(); }
    var ref = Refs.formatar(Refs.deChave(lista.itens[i]), "curto");
    el.roteiroLista.innerHTML = '<span class="roteiro-titulo">' + esc(lista.nome) + '</span> <span class="roteiro-pos">' + esc(ref) + " · " + (i + 1) + " de " + lista.itens.length + "</span>";
    el.roteiroLista.title = "Abrir a lista “" + lista.nome + "”";
    el.roteiroLista.removeAttribute("aria-label");   // com o texto na tela, o próprio texto é o nome do botão
    el.roteiroAnterior.disabled = i === 0;
    el.roteiroSeguinte.disabled = i === lista.itens.length - 1;
    return lista;
  }

  // ---- Cópia de segurança das anotações: situação, lembrete e restauração
  function baixarCopia(complemento) {
    baixarArquivo("biblia-irvp-anotacoes-" + (complemento ? complemento + "-" : "") + hojeLocal() + ".json", Arm.exportar());
  }

  function textoMudancas(n) { return n === 1 ? "1 mudança" : n + " mudanças"; }

  /** Uma frase sobre a última cópia e as mudanças feitas depois dela ("" se ainda não há nada anotado). */
  function situacaoCopia(c) {
    if (!c.ultima) {
      if (!c.itens) return "";
      return "Você ainda não baixou nenhuma cópia" + (c.alteracoes ? " (" + textoMudancas(c.alteracoes) + " até agora)." : ".");
    }
    return "Última cópia de segurança: " + dataCurta(c.ultima) + ". " +
      (c.alteracoes ? "Depois dela: " + textoMudancas(c.alteracoes) + "." : "Nada mudou desde então.");
  }

  /** "2 notas, 1 marcador e 3 destaques" (só o que não for zero). */
  function listaItens(c) {
    var partes = [];
    if (c.notas) partes.push(c.notas + (c.notas === 1 ? " nota" : " notas"));
    if (c.cadernos) partes.push(c.cadernos + (c.cadernos === 1 ? " caderno" : " cadernos"));
    if (c.listas) partes.push(c.listas + (c.listas === 1 ? " lista" : " listas") + (c.versiculos ? " (" + textoVersiculos(c.versiculos) + ")" : ""));
    else if (c.versiculos) partes.push(textoVersiculos(c.versiculos) + " em listas");
    if (c.marcadores) partes.push(c.marcadores + (c.marcadores === 1 ? " marcador" : " marcadores"));
    if (c.destaques) partes.push(c.destaques + (c.destaques === 1 ? " destaque" : " destaques"));
    if (c.favoritas) partes.push(c.favoritas + (c.favoritas === 1 ? " passagem favorita" : " passagens favoritas"));
    if (c.lidos) partes.push(c.lidos + (c.lidos === 1 ? " leitura de plano marcada" : " leituras de plano marcadas"));
    if (!partes.length) return "nenhuma anotação";
    return partes.length === 1 ? partes[0] : partes.slice(0, -1).join(", ") + " e " + partes[partes.length - 1];
  }
  function semItens(c) { return !c.notas && !c.cadernos && !c.listas && !c.versiculos && !c.marcadores && !c.destaques && !c.favoritas && !c.lidos; }

  /** Antes de restaurar: mostra o que tem no arquivo e o que vai mudar, e deixa escolher juntar ou substituir. */
  function mostrarRestauracao(corpo, texto) {
    var caixa = corpo.querySelector("#restaurar");
    var r;
    try { r = Arm.resumoCopia(texto); } catch (erro) { aviso("Não foi possível restaurar: " + erro.message, 6000); return; }
    var perde = !semItens(r.saem);
    caixa.innerHTML =
      "<h4>Restaurar cópia de segurança</h4>" +
      "<p><b>No arquivo" + (r.exportado ? " (de " + esc(dataCurta(r.exportado)) + ")" : "") + ":</b> " + listaItens(r.arquivo) + ".<br>" +
      "<b>Neste aparelho agora:</b> " + listaItens(r.aqui) + ".</p>" +
      '<p id="restaurar-juntar-info"><b>Juntar:</b> ' + (semItens(r.entram) ? "o arquivo não traz nada novo." : "entram " + listaItens(r.entram) + ".") +
      (r.trocadas ? " Nota que está nos dois lugares com textos diferentes fica com o texto mais recente (" + r.trocadas + (r.trocadas === 1 ? " caso" : " casos") + ")." : "") +
      " Nada deste aparelho é apagado.</p>" +
      '<p id="restaurar-substituir-info"><b>Substituir:</b> fica só o que está no arquivo. ' +
      (perde ? "Somem deste aparelho: " + listaItens(r.saem) + ". Antes, o app baixa uma cópia do que existe aqui, por segurança."
        : "Nada deste aparelho se perde.") + "</p>" +
      '<div class="linha-botoes">' +
      '<button type="button" class="botao-principal" id="restaurar-juntar">Juntar com o que já está aqui</button>' +
      '<button type="button" class="botao" id="restaurar-substituir">Substituir pelo arquivo</button>' +
      '<button type="button" class="botao" id="restaurar-cancelar">Cancelar</button></div>' +
      '<p class="dica" id="restaurar-confirmar" hidden></p>';
    caixa.hidden = false;
    caixa.scrollIntoView({ block: "nearest" });
    var concluir = function (mensagem) {
      aviso(mensagem, 8000);
      painelAnotacoes();
      redesenharNoLugar();
      atualizarRoteiro();   // a lista em leitura pode ter mudado ou sumido
      atualizarEstrela();
    };
    caixa.querySelector("#restaurar-juntar").addEventListener("click", function () {
      var c;
      try { c = Arm.importar(texto); } catch (erro) { aviso("Não foi possível restaurar: " + erro.message, 6000); return; }
      concluir(semItens(c) ? "O arquivo não trouxe nada novo." : "Restaurado: entraram " + listaItens(c) + ".");
    });
    var confirmando = false;
    caixa.querySelector("#restaurar-substituir").addEventListener("click", function (ev) {
      if (perde && !confirmando) {
        confirmando = true;
        ev.currentTarget.textContent = "Confirmar: substituir";
        var pedido = caixa.querySelector("#restaurar-confirmar");
        pedido.textContent = "Tem certeza? Toque em “Confirmar: substituir” para trocar tudo pelo conteúdo do arquivo.";
        pedido.hidden = false;
        return;
      }
      var c;
      try {
        Arm.resumoCopia(texto);                        // confere o arquivo antes de baixar a cópia de segurança
        if (perde) baixarCopia("antes-de-substituir");
        c = Arm.importar(texto, { modo: "substituir" });
      } catch (erro) { aviso("Não foi possível restaurar: " + erro.message, 6000); return; }
      concluir("Substituído: agora são " + listaItens(c) + "." + (perde ? " A cópia do que havia antes foi baixada." : ""));
    });
    caixa.querySelector("#restaurar-cancelar").addEventListener("click", function () {
      caixa.hidden = true;
      caixa.innerHTML = "";
    });
  }

  /** Ao abrir o app: lembra de guardar uma cópia, se for a hora (no máximo uma vez a cada 7 dias). */
  function lembrarCopia() {
    if (!prefs.lembreteCopia) return;
    var c = Arm.estadoCopia();
    if (!c.lembrar) return;
    // Não cobre outro aviso (como a dica do Strong): tenta de novo na próxima vez que o app abrir.
    if (el.aviso.classList.contains("visivel")) return;
    Arm.registrarLembrete();
    aviso("Lembrete: " + textoMudancas(c.alteracoes) + " nas suas anotações " +
      (c.ultima ? "desde a última cópia de segurança (" + dataCurta(c.ultima) + ")." : "e nenhuma cópia de segurança ainda."),
      15000, { rotulo: "Guardar cópia", fazer: painelAnotacoes });
  }

  // ---- Ajustes
  /** Explica de onde vem o vermelho de cada versão (dados do catálogo, campo "vermelho"). */
  function dicaVermelho() {
    var siglas = function (tipo) {
      return Biblia.catalogo.filter(function (v) { return v.vermelho === tipo; }).map(function (v) { return v.sigla; });
    };
    var proprio = siglas("proprio"), aproximado = siglas("aproximado");
    var partes = [];
    if (proprio.length) partes.push("Na " + esc(proprio.join(", ")) + ", a marcação vem do próprio texto de origem.");
    if (aproximado.length) {
      partes.push("Na " + esc(aproximado.join(", ")) + ", é aproximada, copiada da " + esc(proprio[0] || "KJV") +
        ": onde a regra ficou em dúvida (fala misturada com narração, por exemplo), o versículo fica sem vermelho.");
    }
    partes.push("O grego e o hebraico não têm essa marcação.");
    return partes.join(" ");
  }

  function painelAjustes() {
    var cartaoTema = function (t) {
      var amostra = t.id === "auto" ? '<span class="tema-amostra" aria-hidden="true"><b>Aa</b></span>'
        : '<span class="tema-amostra" aria-hidden="true" style="background:' + t.fundo + ";color:" + t.texto + '"><b>Aa</b><i style="background:' +
          t.texto + ';opacity:.35"></i><em style="background:' + t.destaque + '"></em></span>';
      return '<label class="tema-cartao' + (t.id === "auto" ? " auto" : "") + '"><input type="radio" name="tema" value="' + t.id + '"' +
        (prefs.tema === t.id ? " checked" : "") + ">" + amostra + '<span class="tema-nome">' + esc(t.nome) + "<small>" + esc(t.nota) + "</small></span></label>";
    };
    var escolhaTema = function () {
      var grupos = [], html = "";
      TEMAS.forEach(function (t) { if (grupos.indexOf(t.grupo) === -1) grupos.push(t.grupo); });
      grupos.forEach(function (g) {
        if (g) html += '<p class="temas-grupo">' + esc(g) + "</p>";
        html += '<div class="temas">' + TEMAS.filter(function (t) { return t.grupo === g; }).map(cartaoTema).join("") + "</div>";
      });
      return html;
    };
    var radio = function (nome, valor, rotulo, marcado) {
      return '<label class="opcao"><input type="radio" name="' + nome + '" value="' + valor + '"' + (marcado ? " checked" : "") + "> " + rotulo + "</label>";
    };
    var disposicao = function (valor, rotulo) { return radio("disposicao", valor, rotulo, (valor === "paragrafos") === !!prefs.paragrafos); };
    var caixa = function (id, marcado, rotulo) {
      return '<label class="opcao"><input type="checkbox" id="' + id + '"' + (marcado ? " checked" : "") + "> " + rotulo + "</label>";
    };
    var html =
      "<h3>Aparência</h3><fieldset class=\"escolha-tema\"><legend>Tema de cores</legend>" + escolhaTema() + "</fieldset>" +
      '<div class="letra-ajuste" role="group" aria-label="Tamanho da letra"><span>Tamanho da letra:</span>' +
      '<button type="button" data-letra="-1" aria-label="Letra menor">A−</button>' +
      '<button type="button" data-letra="1" aria-label="Letra maior">A+</button>' +
      '<span class="letra-nome" id="letra-nome"></span></div>' +
      '<p class="amostra">No princípio era o Verbo, e o Verbo estava com Deus.</p>' +
      "<h3>Texto</h3>" +
      '<fieldset><legend>Disposição do texto</legend>' + disposicao("versos", "Um versículo por linha") +
      disposicao("paragrafos", "Em parágrafos (texto corrido)") + "</fieldset>" +
      '<p class="dica" id="dica-paragrafos"></p>' +
      '<label class="opcao"><input type="checkbox" id="opt-notas"' + (prefs.notasRodape ? " checked" : "") + "> Mostrar marcas das notas de rodapé</label>" +
      '<label class="opcao"><input type="checkbox" id="opt-vermelho"' + (prefs.letrasVermelhas ? " checked" : "") + "> Palavras de Jesus em vermelho</label>" +
      '<p class="dica" id="dica-vermelho">' + dicaVermelho() + "</p>" +
      '<label class="opcao"><input type="checkbox" id="opt-cantilacao"' + (prefs.cantilacao ? " checked" : "") + "> Hebraico: mostrar os sinais de cantilação (acentos de leitura)</label>" +
      "<h3>Palavras originais (Strong)</h3>" +
      caixa("opt-strong", prefs.strong, "Modo estudo: cada palavra abre o Dicionário da Bíblia (grego ou hebraico). Desligado = Leitura simples") +
      caixa("opt-strong-numeros", prefs.strongNumeros, "Mostrar os números de Strong ao lado das palavras (tecla S)") +
      '<p class="dica">Vale nas versões que trazem os números: ' + esc(Biblia.catalogo.filter(function (v) { return v.strong; }).map(function (v) { return v.sigla; }).join(", ")) +
      ". Com as palavras clicáveis, toque no <b>número do versículo</b> para selecioná-lo. Na Bíblia Livre e nas outras versões, selecione um versículo e toque em <b>“Original”</b> para ver o grego ou o hebraico.</p>" +
      "<h3>Cópia de versículos</h3>" +
      '<p class="dica">Vale para o botão “Copiar” da barra que aparece ao tocar nos versículos.</p>' +
      caixa("copia-numeros", prefs.copiaNumeros, "Com os números dos versículos") +
      '<fieldset><legend>Disposição</legend>' + radio("copia-disposicao", "linhas", "Um versículo por linha", !prefs.copiaParagrafo) +
      radio("copia-disposicao", "paragrafo", "Em parágrafo (texto corrido)", !!prefs.copiaParagrafo) + "</fieldset>" +
      '<fieldset><legend>Referência</legend>' + radio("copia-ref", "depois", "Depois do texto", !prefs.copiaRefAntes) +
      radio("copia-ref", "antes", "Antes do texto", !!prefs.copiaRefAntes) + "</fieldset>" +
      caixa("copia-aspas", prefs.copiaAspas, "Texto entre aspas") +
      '<p class="dica">Como fica a cópia (versículos 1 e 2 deste capítulo):</p><pre class="amostra-copia" id="amostra-copia"></pre>' +
      "<h3>Anotações</h3>" +
      caixa("opt-lembrete", prefs.lembreteCopia, "Lembrar de guardar uma cópia de segurança das anotações") +
      '<p class="dica">O lembrete aparece ao abrir o app, no máximo uma vez por semana, quando há ' + window.BibliaArmazenamento.LEMBRETE.mudancas +
      " mudanças ou mais desde a última cópia e ela tem " + window.BibliaArmazenamento.LEMBRETE.dias +
      " dias ou mais. A situação da cópia aparece sempre em Anotações.</p>" +
      "<h3>Instalar no aparelho</h3>" +
      (estado.instalar ? '<button type="button" class="botao-principal" id="instalar">Instalar o app</button>'
        : '<p class="dica">No celular, abra o menu do navegador e escolha “Adicionar à tela inicial” ou “Instalar app”. Depois de instalado, funciona sem internet.</p>') +
      '<p class="dica" id="estado-offline"></p>' +
      '<button type="button" class="botao" id="guardar-todas" hidden>Guardar todas as versões para usar sem internet</button>' +
      '<div id="guardar-comentarios" hidden><h3>Comentários sem internet</h3>' +
      '<p class="dica">Os comentários são grandes e <b>nada é baixado sozinho</b>: guarde só o que o senhor quiser ler sem internet (use Wi-Fi). ' +
      "Quando o app for atualizado com dados novos, o aparelho pode pedir para guardar de novo.</p>" +
      Biblia.comentarios.map(function (c) {
        return '<div class="guardar-com" data-com="' + esc(c.id) + '"><p><b>' + esc(c.nome_curto) + "</b> <small>(" + tamanhoLegivel(c.tamanho_bytes) + ')</small> ' +
          '<span class="estado-com" role="status"></span></p>' +
          '<progress class="progresso-com" max="1" value="0" hidden aria-label="Progresso de ' + esc(c.nome_curto) + '"></progress>' +
          '<div class="linha-botoes"><button type="button" class="botao" data-guardar-com="' + esc(c.id) + '">Guardar ' + esc(c.nome_curto) + " (" + tamanhoLegivel(c.tamanho_bytes) + ")</button>" +
          '<button type="button" class="botao" data-remover-com="' + esc(c.id) + '" hidden>Remover do aparelho</button></div></div>';
      }).join("") + "</div>";
    abrirPainel("ajustes", "Ajustes", html, function (corpo) {
      corpo.querySelectorAll('input[name="tema"]').forEach(function (r) {
        r.addEventListener("change", function () { prefs.tema = r.value; salvarPrefs(); aplicarAparencia(); });
      });
      var dica = corpo.querySelector("#dica-paragrafos");
      var mostrarDica = function () {
        var A = versaoAtual();
        dica.textContent = versaoComparada() ? "Na comparação de versões, o texto fica sempre um versículo por linha."
          : prefs.paragrafos && A && A.paragrafos_origem ? A.sigla + ": " + A.paragrafos_origem : "";
        dica.hidden = !dica.textContent;
      };
      mostrarDica();
      corpo.querySelectorAll('input[name="disposicao"]').forEach(function (r) {
        r.addEventListener("change", function () { alternarParagrafos(r.value === "paragrafos"); mostrarDica(); });
      });
      atualizarBotoesLetra();
      corpo.querySelector("#opt-notas").addEventListener("change", function (e) { prefs.notasRodape = e.target.checked; salvarPrefs(); aplicarAparencia(); });
      corpo.querySelector("#opt-vermelho").addEventListener("change", function (e) { prefs.letrasVermelhas = e.target.checked; salvarPrefs(); aplicarAparencia(); });
      corpo.querySelector("#opt-cantilacao").addEventListener("change", function (e) { prefs.cantilacao = e.target.checked; salvarPrefs(); redesenharNoLugar(); });
      corpo.querySelector("#opt-strong").addEventListener("change", function (e) { prefs.strong = e.target.checked; salvarPrefs(); redesenharNoLugar(); });
      corpo.querySelector("#opt-strong-numeros").addEventListener("change", function (e) { prefs.strongNumeros = e.target.checked; salvarPrefs(); redesenharNoLugar(); });
      corpo.querySelector("#opt-lembrete").addEventListener("change", function (e) { prefs.lembreteCopia = e.target.checked; salvarPrefs(); });
      // Cópia de versículos: cada mudança vale na hora e atualiza o exemplo.
      var amostra = corpo.querySelector("#amostra-copia");
      var mostrarAmostra = function () {
        var A = versaoAtual();
        var dados = A && A.livros[estado.livro];
        var total = dados ? (dados.caps[estado.cap - 1] || []).length : 0;
        var versos = total >= 2 ? [1, 2] : total ? [1] : [];
        amostra.hidden = !versos.length;
        if (!versos.length) return;
        amostra.textContent = Texto.montarCopia(itensCopia(A, estado.livro, estado.cap, versos),
          Refs.formatar({ livro: estado.livro, cap: estado.cap, vers: 1, versFim: versos[versos.length - 1] }, "longo") + " (" + A.sigla + ")",
          opcoesCopia());
      };
      var mudarCopia = function (campo, valor) { prefs[campo] = valor; salvarPrefs(); mostrarAmostra(); };
      corpo.querySelector("#copia-numeros").addEventListener("change", function (e) { mudarCopia("copiaNumeros", e.target.checked); });
      corpo.querySelector("#copia-aspas").addEventListener("change", function (e) { mudarCopia("copiaAspas", e.target.checked); });
      corpo.querySelectorAll('input[name="copia-disposicao"]').forEach(function (r) {
        r.addEventListener("change", function () { mudarCopia("copiaParagrafo", r.value === "paragrafo"); });
      });
      corpo.querySelectorAll('input[name="copia-ref"]').forEach(function (r) {
        r.addEventListener("change", function () { mudarCopia("copiaRefAntes", r.value === "antes"); });
      });
      mostrarAmostra();
      var botaoInstalar = corpo.querySelector("#instalar");
      if (botaoInstalar) botaoInstalar.addEventListener("click", function () {
        estado.instalar.prompt();
        estado.instalar.userChoice.finally(function () { estado.instalar = null; painelAjustes(); });
      });
      var info = corpo.querySelector("#estado-offline");
      if (location.protocol === "file:") info.textContent = "Aberto direto do arquivo: para funcionar sem internet como app, ele precisa estar publicado num endereço da internet.";
      else if (navigator.serviceWorker && navigator.serviceWorker.controller) {
        info.textContent = "✓ Pronto para funcionar sem internet neste aparelho. A Bíblia principal já está guardada; as outras ficam guardadas quando são abertas pela primeira vez.";
        var guardar = corpo.querySelector("#guardar-todas");
        guardar.hidden = false;
        guardar.addEventListener("click", function () { guardarTodasAsVersoes(guardar); });
        if (window.caches && Biblia.comentarios.length) {
          corpo.querySelector("#guardar-comentarios").hidden = false;
          corpo.querySelectorAll(".guardar-com").forEach(function (caixaCom) { prepararGuardarComentario(caixaCom); });
        }
      }
    });
  }

  /** 38.900.000 -> "37 MB". */
  function tamanhoLegivel(bytes) {
    if (!bytes) return "tamanho desconhecido";
    return bytes >= 1048576 ? Math.round(bytes / 1048576) + " MB" : Math.max(1, Math.round(bytes / 1024)) + " KB";
  }

  /** Todos os arquivos (partes por livro) de um comentário. */
  function arquivosDoComentario(c) {
    var lista = [];
    Object.keys(c.livros || {}).forEach(function (livro) { c.livros[livro].forEach(function (p) { lista.push(p.arquivo); }); });
    Object.keys(c.livros_pt || {}).forEach(function (livro) { c.livros_pt[livro].forEach(function (p) { lista.push(p.arquivo); }); });
    return lista;
  }

  /** Os depósitos de dados do app (onde o service worker guarda o que não vem na instalação). */
  function depositosDeDados() {
    return window.caches.keys().then(function (nomes) {
      return Promise.all(nomes.filter(function (n) { return n.indexOf("biblia-irvp-dados-") === 0; }).map(function (n) { return window.caches.open(n); }));
    });
  }

  /** Quantos dos arquivos já estão guardados no aparelho. */
  function contarGuardados(arquivos) {
    return depositosDeDados().then(function (depositos) {
      return Promise.all(arquivos.map(function (a) {
        var url = new URL(a, location.href).href;
        return Promise.all(depositos.map(function (d) { return d.match(url); })).then(function (r) { return r.some(Boolean); });
      }));
    }).then(function (r) { return r.filter(Boolean).length; });
  }

  /** Escolha explícita, em Ajustes: guardar (com progresso e opção de parar) ou remover um comentário. Nada é baixado sozinho. */
  function prepararGuardarComentario(caixaCom) {
    var id = caixaCom.getAttribute("data-com");
    var ficha = Biblia.comentarios.filter(function (c) { return c.id === id; })[0];
    var arquivos = arquivosDoComentario(ficha);
    var estadoEl = caixaCom.querySelector(".estado-com"), barra = caixaCom.querySelector(".progresso-com");
    var botaoGuardar = caixaCom.querySelector("[data-guardar-com]"), botaoRemover = caixaCom.querySelector("[data-remover-com]");
    var parar = false, baixando = false;
    var mostrar = function () {
      return contarGuardados(arquivos).then(function (n) {
        var completo = n === arquivos.length;
        estadoEl.textContent = completo ? "✓ Guardado neste aparelho" : n ? "Guardado em parte (" + n + " de " + arquivos.length + " arquivos)" : "Não guardado";
        caixaCom.setAttribute("data-guardado", completo ? "sim" : n ? "parte" : "nao");
        botaoGuardar.hidden = completo;
        botaoGuardar.disabled = false;
        botaoGuardar.textContent = n ? "Guardar o que falta" : "Guardar " + ficha.nome_curto + " (" + tamanhoLegivel(ficha.tamanho_bytes) + ")";
        botaoRemover.hidden = n === 0;
        barra.hidden = true;
      });
    };
    botaoGuardar.addEventListener("click", function () {
      if (baixando) { parar = true; botaoGuardar.disabled = true; return; }
      baixando = true; parar = false;
      botaoRemover.hidden = true;
      botaoGuardar.textContent = "Parar";
      barra.hidden = false;
      var feitos = 0, proximo = 0, falhou = false;
      barra.max = arquivos.length; barra.value = 0;
      estadoEl.textContent = "Guardando… 0 de " + arquivos.length;
      var trabalhador = function () {
        if (parar || falhou || proximo >= arquivos.length) return Promise.resolve();
        var arquivo = arquivos[proximo++];
        return fetch(arquivo).then(function (r) {
          if (!r.ok) throw new Error(arquivo);
          return r.arrayBuffer();     // lê até o fim, para o service worker guardar a cópia inteira
        }).then(function () {
          feitos++;
          barra.value = feitos;
          estadoEl.textContent = "Guardando… " + feitos + " de " + arquivos.length + " (" + Math.round(100 * feitos / arquivos.length) + "%)";
        }, function () { falhou = true; }).then(trabalhador);
      };
      Promise.all([trabalhador(), trabalhador(), trabalhador()]).then(function () {
        baixando = false;
        return mostrar().then(function () {
          if (falhou) estadoEl.textContent += ". Não deu para guardar tudo agora (sem internet?). Toque para tentar de novo";
          else if (parar) estadoEl.textContent += ". Parado";
        });
      });
    });
    botaoRemover.addEventListener("click", function () {
      botaoRemover.disabled = true;
      depositosDeDados().then(function (depositos) {
        return Promise.all(arquivos.map(function (a) {
          var url = new URL(a, location.href).href;
          return Promise.all(depositos.map(function (d) { return d.delete(url); }));
        }));
      }).then(function () { botaoRemover.disabled = false; return mostrar(); });
    });
    mostrar();
  }

  /** Baixa todas as versões uma a uma; o service worker guarda cada uma no aparelho. */
  function guardarTodasAsVersoes(botao) {
    var arquivos = Biblia.catalogo.map(function (v) { return v.arquivo; })
      .concat(Biblia.dicionarios.map(function (d) { return d.arquivo; }))
      .concat(Biblia.obras.map(function (o) { return o.arquivo; }))
      .concat(["data/easton-pt.js", "data/easton-en.js", "data/torrey.js", "data/nave.js"])
      .concat(Biblia.arquivoIndiceProvas() ? [Biblia.arquivoIndiceProvas()] : [])
      .concat(Biblia.fichaReferencias() ? Object.keys(Biblia.fichaReferencias().arquivos).map(function (l) { return Biblia.fichaReferencias().arquivos[l]; }) : [])
      .concat(Biblia.catalogo.reduce(function (lista, v) {
        return v.morfologia ? lista.concat(Object.keys(v.morfologia.arquivos).map(function (l) { return v.morfologia.arquivos[l]; })) : lista;
      }, []));
    var feitos = 0;
    botao.disabled = true;
    arquivos.reduce(function (anterior, arquivo) {
      return anterior.then(function () {
        return fetch(arquivo).then(function (r) {
          if (!r.ok) throw new Error(arquivo);
          feitos++;
          botao.textContent = "Guardando… " + feitos + " de " + arquivos.length;
        });
      });
    }, Promise.resolve()).then(function () {
      botao.textContent = "✓ Todas as " + Biblia.catalogo.length + " versões e os dicionários estão guardados neste aparelho";
    }, function () {
      botao.textContent = "Não deu para guardar agora (sem internet?). Toque para tentar de novo";
      botao.disabled = false;
    });
  }

  // ---- Sobre e licenças
  /** Painel "Sobre e licenças". "alvo" (opcional): id da ficha a mostrar, como "licenca-blivre". */
  function painelSobre(alvo) {
    var fichaDicionario = function (d) {
      return '<article class="licenca" id="licenca-lexico-' + esc(d.id) + '"><h4>' + esc(d.nome) + "</h4><p>" + esc(d.descricao) + "</p>" +
        "<p><b>Licença:</b> " + esc(d.licenca.nome) + "</p><p><b>Crédito:</b> " + esc(d.licenca.credito) + "</p>" +
        "<p><b>Fonte do texto digital:</b> " + (d.fonte_url ? '<a href="' + esc(d.fonte_url) + '" target="_blank" rel="noopener">' + esc(d.fonte) + "</a>" : esc(d.fonte)) + "</p></article>";
    };
    var versoes = Biblia.catalogo.map(function (v) {
      return '<article class="licenca" id="licenca-' + esc(v.id) + '"><h4>' + esc(v.nome) + " (" + esc(v.sigla) + ")</h4>" +
        "<p>" + esc(v.descricao) + "</p>" +
        "<p><b>Licença:</b> " + (v.licenca.url ? '<a href="' + esc(v.licenca.url) + '" target="_blank" rel="noopener">' + esc(v.licenca.nome) + "</a>" : esc(v.licenca.nome)) + "</p>" +
        "<p><b>Crédito:</b> " + esc(v.licenca.credito) + "</p>" +
        "<p><b>Fonte do texto digital:</b> " + (v.fonte_url ? '<a href="' + esc(v.fonte_url) + '" target="_blank" rel="noopener">' + esc(v.fonte) + "</a>" : esc(v.fonte)) + "</p>" +
        (v.paragrafos_origem ? "<p><b>Parágrafos:</b> " + esc(v.paragrafos_origem) + "</p>" : "") +
        (v.strong ? "<p><b>Números de Strong:</b> " + esc(v.strong_credito || "sim") + "</p>" : "") +
        (v.morfologia ? "<p><b>Morfologia:</b> " + esc(v.morfologia.credito) + "</p>" : "") +
        (v.versificacao_credito ? "<p><b>Numeração dos versículos:</b> " + esc(v.versificacao_credito) + "</p>" : "") +
        (v.vermelho_origem ? "<p><b>Palavras de Jesus em vermelho:</b> " + esc(v.vermelho_origem) + "</p>" : "") +
        "<p class=\"dica\">O conteúdo do texto não foi alterado: ele só foi convertido para o formato deste aplicativo.</p></article>";
    }).join("");
    // Índice no alto: leva direto a cada parte e à ficha (licença e crédito) de cada obra.
    var irPara = function (id, rotulo) { return '<button type="button" class="link" data-ir-ficha="' + esc(id) + '">' + esc(rotulo) + "</button>"; };
    var partes = [["sobre-privacidade", "Privacidade"], ["sobre-versoes", "Versões bíblicas"]];
    if (Biblia.dicionarios.length) partes.push(["sobre-dicionarios", "Dicionários de Strong"]);
    var fichaRefs = Biblia.fichaReferencias();
    if (fichaRefs) partes.push(["sobre-referencias", "Referências cruzadas"]);
    if (Biblia.obras.length) partes.push(["sobre-obras", "Obras de estudo"]);
    partes.push(["sobre-easton", "Dicionário bíblico (Easton)"], ["sobre-topicos", "Tópicos de Torrey"]);
    if (Biblia.comentarios.length) partes.push(["sobre-comentarios", "Comentários"]);
    partes.push(["sobre-atalhos", "Atalhos de teclado"], ["sobre-app", "Este aplicativo"]);
    var indice = '<nav class="indice-sobre" aria-label="Nesta página"><p><b>Nesta página:</b> ' +
      partes.map(function (p) { return irPara(p[0], p[1]); }).join(" · ") + "</p>" +
      "<p><b>Licença e crédito de cada obra:</b> " +
      Biblia.catalogo.map(function (v) { return irPara("licenca-" + v.id, v.sigla); })
        .concat(Biblia.dicionarios.map(function (d) { return irPara("licenca-lexico-" + d.id, "Strong " + d.id); }))
        .concat(fichaRefs ? [irPara("licenca-referencias", "Referências")] : [])
        .concat(Biblia.obras.map(function (o) { return irPara("licenca-obra-" + o.id, o.nome_curto + (o.original ? " (tradução)" : o.traducao ? " (original)" : "")); }))
        .concat([irPara("licenca-easton", "Easton (dicionário)")])
        .concat(Biblia.comentarios.map(function (c) { return irPara("licenca-com-" + c.id, "Comentário: " + c.nome_curto); }))
        .join(" · ") + "</p></nav>";
    abrirPainel("sobre", "Sobre e licenças",
      '<p class="sobre-app"><img src="img/emblema-192.png" alt="" width="56" height="56"><span><b>' + esc(APP.nome) + "</b><br>" + esc(APP.igreja) + "<br><small>Versão " + esc(APP.versao) + " (em desenvolvimento)</small></span></p>" +
      "<p>Aplicativo gratuito de leitura e estudo da Bíblia: leitura por capítulo, busca, comparação de versões, referências cruzadas, comentários (Calvino, Matthew Henry e Gill), confissões e catecismos com os versículos de prova, notas pessoais, listas de versículos, marcadores e destaques.</p>" +
      indice +
      '<h3 id="sobre-privacidade">Sua privacidade</h3><p>As anotações, listas, marcadores e destaques ficam <b>somente neste aparelho</b>. O aplicativo não coleta dados pessoais e não usa contas.</p>' +
      '<h3 id="sobre-versoes">Versões bíblicas</h3><p>Usamos somente textos em domínio público ou com licença aberta, escolhidos pela IRVP segundo a tradição reformada: traduções literais, com os 66 livros do cânon protestante, e os textos originais em hebraico e grego.</p>' + versoes +
      (Biblia.dicionarios.length ? '<h3 id="sobre-dicionarios">Dicionário da Bíblia (grego e hebraico, de Strong)</h3><p>Abertos ao tocar numa palavra das versões que têm os números de Strong. Em inglês, como foram escritos.</p>' +
        Biblia.dicionarios.map(fichaDicionario).join("") : "") +
      (fichaRefs ? '<h3 id="sobre-referencias">Referências cruzadas</h3><p>Selecione um versículo e toque em <b>Referências</b> (ou aperte <kbd>R</kbd>).</p>' +
        '<article class="licenca" id="licenca-referencias"><h4>' + esc(fichaRefs.nome) + "</h4><p>" + esc(fichaRefs.descricao) + "</p>" +
        '<p><b>Licença:</b> <a href="' + esc(fichaRefs.licenca.url) + '" target="_blank" rel="noopener">' + esc(fichaRefs.licenca.nome) + "</a></p>" +
        "<p><b>Crédito:</b> " + esc(fichaRefs.licenca.credito) + "</p>" +
        '<p><b>Fonte:</b> <a href="' + esc(fichaRefs.fonte_url) + '" target="_blank" rel="noopener">' + esc(fichaRefs.fonte) + "</a></p></article>" : "") +
      (Biblia.obras.length ? '<h3 id="sobre-obras">Obras de estudo</h3><p>No botão <b>Estudo</b>, no alto da tela. As confissões e catecismos têm tradução própria da IRVP (2026), em revisão, e o original em inglês, como foi publicado; as outras obras estão só em inglês.</p>' +
        Biblia.obras.map(function (o) {
          return '<article class="licenca" id="licenca-obra-' + esc(o.id) + '"><h4>' + esc(o.nome) + (o.original ? " (em português)" : o.traducao ? " (original em inglês)" : "") + "</h4><p>" + esc(o.descricao) + "</p>" +
            "<p><b>Licença:</b> " + esc(o.licenca.nome) + "</p><p><b>Crédito:</b> " + esc(o.licenca.credito) + "</p>" +
            '<p><b>Fonte:</b> <a href="' + esc(o.fonte_url) + '" target="_blank" rel="noopener">' + esc(o.fonte) + "</a></p></article>";
        }).join("") : "") +
      '<h3 id="sobre-topicos">Tópicos de Torrey</h3><p>No botão <b>Estudo</b>. Tradução própria da IRVP (2026), em revisão, do <i>New Topical Textbook</i>, de R. A. Torrey.</p>' +
      '<p><b>Licença:</b> domínio público. <b>Texto digital:</b> módulo SWORD "Torrey", da CrossWire Bible Society.</p>' +
      '<p>Os <b>Tópicos de Nave</b> (<i>Nave\'s Topical Bible</i>, de O. J. Nave) seguem as mesmas condições: tradução própria da IRVP em revisão, original em domínio público, módulo SWORD "Nave".</p>' +
      '<h3 id="sobre-easton">Dicionário bíblico (Easton)</h3><p>No botão <b>Estudo</b>, no fim da lista. Verbetes sobre pessoas, lugares, costumes e ensinos da Bíblia, em português, com o original em inglês a um toque de distância. Alguns verbetes têm um aviso da IRVP onde Easton, que era presbiteriano, diverge da Confissão Batista de 1689.</p>' +
        '<article class="licenca" id="licenca-easton"><h4>Dicionário Bíblico de Easton (em português)</h4><p>Tradução própria da IRVP (2026), em revisão, do <i>Illustrated Bible Dictionary</i> de M. G. Easton (3ª edição, Thomas Nelson, 1897).</p>' +
        "<p><b>Licença:</b> domínio público.</p><p><b>Crédito:</b> Easton, 1897. Texto digital: módulo SWORD \"Easton\", da CrossWire Bible Society (texto do CCEL).</p>" +
        '<p><b>Fonte:</b> <a href="' + esc(FONTE_EASTON) + '" target="_blank" rel="noopener">CrossWire Bible Society, módulo Easton</a></p></article>' +
      (Biblia.comentarios.length ? '<h3 id="sobre-comentarios">Comentários</h3><p>Selecione um versículo e toque em <b>Comentário</b> (ou aperte <kbd>C</kbd>). Em inglês, como foram publicados.</p>' +
        Biblia.comentarios.map(function (c) {
          return '<article class="licenca" id="licenca-com-' + esc(c.id) + '"><h4>' + esc(c.nome) + "</h4><p>" + esc(c.descricao) + "</p>" +
            "<p><b>Licença:</b> " + esc(c.licenca.nome) + "</p><p><b>Crédito:</b> " + esc(c.licenca.credito) + "</p>" +
            '<p><b>Fonte:</b> <a href="' + esc(c.fonte_url) + '" target="_blank" rel="noopener">' + esc(c.fonte) + "</a></p></article>";
        }).join("") : "") +
      '<h3 id="sobre-atalhos">Atalhos de teclado</h3><ul><li><kbd>←</kbd> <kbd>→</kbd> capítulo anterior e seguinte</li><li><kbd>/</kbd> buscar</li><li><kbd>G</kbd> ir para uma passagem</li>' +
      "<li><kbd>A</kbd> adicionar os versículos selecionados a uma lista</li><li><kbd>R</kbd> referências cruzadas do versículo selecionado</li><li><kbd>C</kbd> comentário sobre o versículo selecionado</li><li><kbd>P</kbd> texto em parágrafos ou um versículo por linha</li><li><kbd>S</kbd> mostrar ou ocultar os números de Strong</li><li><kbd>Esc</kbd> fechar painel</li></ul>" +
      '<h3 id="sobre-app">Este aplicativo</h3><p>Feito para a ' + esc(APP.igreja) + ". Não usa bibliotecas, fontes de letra nem imagens de terceiros: o emblema é a marca oficial da IRVP, e as letras são as do próprio aparelho. " +
      "Os créditos das obras usadas estão nas fichas acima.</p>",
      function () { if (alvo) mostrarFicha(alvo); });
  }

  /** Rola o painel até uma parte ou ficha e, se for ficha de obra, realça por um instante. */
  function mostrarFicha(id) {
    var ficha = document.getElementById(id);
    if (!ficha || !el.painelCorpo.contains(ficha)) return;
    ficha.scrollIntoView({ block: "start" });
    if (!ficha.classList.contains("licenca")) return;
    el.painelCorpo.querySelectorAll(".licenca.realce").forEach(function (f) { f.classList.remove("realce"); });
    ficha.classList.add("realce");
    setTimeout(function () { ficha.classList.remove("realce"); }, 2500);
  }

  // ------------------------------------------------------------------ eventos
  function ligarEventos() {
    window.addEventListener("hashchange", aoMudarEndereco);
    window.addEventListener("popstate", aoVoltar);

    el.formIr.addEventListener("submit", function (e) { e.preventDefault(); irPara(el.campoIr.value); });
    el.capAnterior.addEventListener("click", function () { var c = capituloVizinho(-1); if (c) navegar(c.livro, c.cap); });
    document.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest("[data-letra]");
      if (b) mudarLetra(+b.getAttribute("data-letra"));
    });
    el.capSeguinte.addEventListener("click", function () { var c = capituloVizinho(1); if (c) navegar(c.livro, c.cap); });

    el.selVersao.addEventListener("change", function () {
      prefs.versao = el.selVersao.value;
      limparComparadas();
      sincronizarSeletores();
      // no celular, a barra de versões se recolhe depois da escolha (sobra tela para o texto)
      if (ehCelular() && el.alternarVersoes.getAttribute("aria-expanded") === "true") alternarVersoes();
      salvarPrefs();
      carregarNecessarias().then(function () {
        // Versão só com AT (hebraico) ou só com NT (grego): vai para um livro que ela tem.
        var A = versaoAtual();
        if (A && !A.livros[estado.livro]) {
          var primeiro = Livros.LIVROS.filter(function (l) { return A.livros[l.id]; })[0];
          if (primeiro) {
            aviso(Livros.porId(estado.livro).nome + " não está na versão " + A.sigla + ". Abrindo " + primeiro.nome + ".", 5000);
            navegar(primeiro.id, 1);
            return;
          }
        }
        desenhar();
      }, function (e) { aviso(e.message); });
    });
    el.favoritar.addEventListener("click", alternarFavoritaAtual);
    el.alternarVersoes.addEventListener("click", alternarVersoes);
    el.painelCorpo.addEventListener("change", function (e) {
      var caixa = e.target.closest && e.target.closest("[data-plano-lido]");
      if (!caixa) return;
      var p = caixa.getAttribute("data-plano-lido").split(".");
      Arm.marcarLeitura(prefs.planoAtual, +p[0], +p[1], caixa.checked);
      var foco = caixa.getAttribute("data-plano-lido");
      painelLeitura();
      var de_novo = el.painelCorpo.querySelector('[data-plano-lido="' + foco + '"]');
      if (de_novo) de_novo.focus({ preventScroll: true });
    });
    // Comparar: até 3 versões ao lado da que está em leitura (4 colunas). Os seletores seguem a ordem das colunas.
    [el.selComparar, el.selComparar2, el.selComparar3].forEach(function (sel) {
      sel.addEventListener("change", function () {
        var escolhidas = [el.selComparar.value, el.selComparar2.value, el.selComparar3.value];
        prefs.comparar = escolhidas[0];
        prefs.maisComparar = escolhidas.slice(1);
        limparComparadas();
        sincronizarSeletores();
        salvarPrefs();
        carregarNecessarias().then(desenhar, function (e) { aviso(e.message); });
      });
    });

    document.addEventListener("click", function (e) {
      var alvo = e.target;
      // Caixa "Adicionar à lista": tocar fora dela fecha (e o toque segue valendo para o que foi tocado).
      if (!el.escolherLista.hidden && !alvo.closest("#escolher-lista")) fecharEscolha(false);
      if (cliqueEaston(alvo, e)) return;
      if (cliqueTopicos(alvo, e)) return;
      var opcaoLista = alvo.closest("[data-escolher-lista]");
      if (opcaoLista) { porNaLista(opcaoLista.getAttribute("data-escolher-lista")); return; }
      if (alvo.closest("[data-fechar-escolha]")) { fecharEscolha(true); return; }
      var paraLista = alvo.closest("[data-por-na-lista]");
      if (paraLista) {
        var chaveLista = paraLista.getAttribute("data-por-na-lista");
        escolherLista([chaveLista], Refs.formatar(Refs.deChave(chaveLista), "curto"));
        return;
      }
      var todosParaLista = alvo.closest("[data-por-todos]");
      if (todosParaLista) {
        var conjunto = estado.conjuntos[todosParaLista.getAttribute("data-por-todos")];
        if (conjunto) escolherLista(conjunto.chaves, conjunto.descricao);
        return;
      }
      var importarPronta = alvo.closest("[data-importar-lista-pronta]");
      if (importarPronta) { importarListaPronta(importarPronta.getAttribute("data-importar-lista-pronta")); return; }
      var abrirLista = alvo.closest("[data-abrir-lista]");
      if (abrirLista) { painelLista(abrirLista.getAttribute("data-abrir-lista")); return; }
      if (alvo.closest("[data-voltar-anotacoes]")) { painelAnotacoes(); mostrarFicha("anotacoes-listas"); return; }
      if (estado.painel === "leitura" && cliqueLeitura(alvo)) return;
      var botaoPainel = alvo.closest("[data-painel]");
      if (botaoPainel) { abrirPainelPorNome(botaoPainel.getAttribute("data-painel")); return; }
      var editarNota = alvo.closest("[data-editar-nota]");
      if (editarNota) { abrirNota(editarNota.getAttribute("data-editar-nota"), editarNota.getAttribute("data-caderno")); return; }
      var creditoVersao = alvo.closest("[data-sobre-versao]");
      if (creditoVersao) { painelSobre("licenca-" + creditoVersao.getAttribute("data-sobre-versao")); return; }
      var irFicha = alvo.closest("[data-ir-ficha]");
      if (irFicha) { mostrarFicha(irFicha.getAttribute("data-ir-ficha")); return; }

      var irCom = alvo.closest("[data-comentario-ir]");
      if (irCom) {
        var pc = irCom.getAttribute("data-comentario-ir").split(".");
        if (irCom.getAttribute("data-comentario-de")) estado.obraComentario = irCom.getAttribute("data-comentario-de");
        if (irCom.getAttribute("data-comentario-lingua")) estado.comentarioLingua = irCom.getAttribute("data-comentario-lingua");
        painelComentario(pc[0], +pc[1], +pc[2]);
        return;
      }
      var ir = alvo.closest("[data-ir]");
      if (ir) {
        var p = ir.getAttribute("data-ir").split(".");
        var versaoDoResultado = ir.getAttribute("data-versao-busca");
        if (versaoDoResultado && versaoDoResultado !== prefs.versao && Biblia.infoVersao(versaoDoResultado)) {
          // resultado de outra versão: passa a ler nela (a comparação, se igual, sai)
          prefs.versao = versaoDoResultado;
          limparComparadas();
          salvarPrefs();
          sincronizarSeletores();
        }
        var deBusca = !!alvo.closest(".resultado-busca");
        if (deBusca) estado.expressaoBusca = estado.expressaoBuscaPendente || null;
        if (ehCelular() || ir.classList.contains("num")) fecharPainel();
        var faixa = p[2] ? p[2].split("-").map(Number) : [];
        var alvoIr = [];
        for (var vi = faixa[0]; faixa.length && vi <= (faixa[1] || faixa[0]) && alvoIr.length < 200; vi++) alvoIr.push(vi);
        navegar(p[0], +p[1], alvoIr, deBusca);
        return;
      }
      var botaoLivro = alvo.closest("[data-livro]");
      if (botaoLivro) { painelLivros(botaoLivro.getAttribute("data-livro")); return; }
      if (alvo.closest("[data-voltar-livros]")) { painelLivros(); return; }

      var acao = alvo.closest("[data-acao]");
      if (acao) { acaoSelecao(acao.getAttribute("data-acao"), acao.getAttribute("data-cor")); return; }

      // Strong dentro dos painéis: referência a outro verbete, palavra do texto original,
      // versículo vizinho no original e o "Voltar".
      var refVerbete = alvo.closest("[data-verbete]");
      if (refVerbete) {
        var atual = estado.verbete;
        if (atual && estado.painel === "verbete") {
          estado.voltarPainel = function () { abrirVerbete(atual.codigo, atual.contexto); };
        } else if (estado.painel === "busca") {
          estado.voltarPainel = painelBusca;
        } else if (estado.painel !== "original") {
          estado.voltarPainel = null;
        }
        abrirVerbete(refVerbete.getAttribute("data-verbete"), atual && atual.contexto ? { versao: atual.contexto.versao } : null);
        return;
      }
      var palavraOriginal = estado.painel === "original" && alvo.closest("#painel-corpo [data-s]");
      if (palavraOriginal && estado.original) {
        var o = estado.original;
        var palavraNo = palavraOriginal.classList.contains("sn") ? palavraOriginal.previousElementSibling : palavraOriginal;
        var textoPalavra = palavraNo && palavraNo.classList.contains("il-bloco") ? palavraNo.querySelector(".il-orig").textContent : (palavraNo ? palavraNo.textContent : "");
        // No celular (sem mouse), o primeiro toque só destaca a correspondente; o segundo abre o dicionário.
        var temTraducao = !!el.painelCorpo.querySelector(".verso-traducao");
        if (temTraducao && !(window.matchMedia && window.matchMedia("(hover: hover)").matches) && !palavraNo.classList.contains("par")) {
          destacarPares(palavraNo, "par");
          return;
        }
        var daTraducao = !!palavraOriginal.closest(".verso-traducao");
        estado.voltarPainel = function () { abrirOriginal(o.livro, o.cap, o.vers); };
        var contextoO = {
          versao: daTraducao ? versaoAtual() : o.versao, livro: o.livro, cap: o.cap, vers: o.vers,
          palavra: textoPalavra, codigos: palavraOriginal.getAttribute("data-s").split(" ")
        };
        var posicaoO = daTraducao ? null : posicaoDaPalavra(palavraNo, o.versao);
        if (posicaoO) { contextoO.unidade = posicaoO.unidade; contextoO.tv = posicaoO.unidade === "t" ? o.vers : 0; contextoO.ordinal = posicaoO.ordinal; }
        abrirVerbete(palavraOriginal.getAttribute("data-s").split(" ")[0], contextoO);
        return;
      }
      var prova = alvo.closest(".prova");
      if (prova && estado.painel === "estudo") { alternarProvas(prova); return; }
      var proxCom = alvo.closest("[data-comentario-proximo]");
      if (proxCom && estado.comentario) {
        var pp = proxCom.getAttribute("data-comentario-proximo").split(",");
        mostrarFaixaComentario(estado.comentario.ficha, estado.comentario.livro, +pp[0], +pp[1], pp.slice(2).join(","));
        return;
      }
      var modoOriginal = alvo.closest("[data-original-modo]");
      if (modoOriginal && estado.original) {
        prefs.interlinear = modoOriginal.getAttribute("data-original-modo") === "interlinear";
        salvarPrefs();
        abrirOriginal(estado.original.livro, estado.original.cap, estado.original.vers);
        return;
      }
      var obraCom = alvo.closest("[data-comentario-obra]");
      if (obraCom && estado.comentarioAlvo) {
        var ca = estado.comentarioAlvo;
        estado.obraComentario = obraCom.getAttribute("data-comentario-obra");
        painelComentario(ca.livro, ca.cap, ca.vers);
        return;
      }
      var linguaCom = alvo.closest("[data-comentario-lingua]");
      if (linguaCom && estado.comentario && estado.painel === "comentario") {
        var el2 = estado.comentario;
        estado.comentarioLingua = linguaCom.getAttribute("data-comentario-lingua");
        mostrarFaixaComentario(el2.ficha, el2.livro, el2.i, el2.k, el2.semProprio, true);
        return;
      }
      var passoCom = alvo.closest("[data-comentario-passo]");
      if (passoCom && estado.comentario) {
        var ec = estado.comentario;
        mostrarFaixaComentario(ec.ficha, ec.livro, ec.i, ec.k + (+passoCom.getAttribute("data-comentario-passo")));
        return;
      }
      var botaoModoObra = alvo.closest("[data-modo-obra]");
      if (botaoModoObra && estado.secaoObra) {
        estado.modoObra = botaoModoObra.getAttribute("data-modo-obra");
        abrirSecao(estado.secaoObra.obra, estado.secaoObra.secao);
        return;
      }
      var botaoSecao = alvo.closest("[data-secao]");
      if (botaoSecao) {
        var ps = botaoSecao.getAttribute("data-secao").split("|");
        var modoDoPonto = botaoSecao.getAttribute("data-modo-obra-ir");     // resultado da busca: abre no idioma em que achou
        if (modoDoPonto) estado.modoObra = modoDoPonto;
        abrirSecao(ps[0], ps[1], botaoSecao.getAttribute("data-prova"));
        return;
      }
      var botaoObra = alvo.closest("[data-obra]");
      if (botaoObra) { abrirObra(botaoObra.getAttribute("data-obra")); return; }
      if (alvo.closest("[data-voltar-estudo]")) { painelEstudo(); return; }
      var refVizinho = alvo.closest("[data-referencias]");
      if (refVizinho) {
        var rv = refVizinho.getAttribute("data-referencias").split(".");
        painelReferencias(rv[0], +rv[1], +rv[2]);
        return;
      }
      var maisRefs = alvo.closest("[data-mais-referencias]");
      if (maisRefs && estado.referencias) {
        var er = estado.referencias;
        painelReferencias(er.livro, er.cap, er.vers, +maisRefs.getAttribute("data-mais-referencias"));
        return;
      }
      var sobreFicha = alvo.closest("[data-sobre-ficha]");
      if (sobreFicha) { painelSobre(sobreFicha.getAttribute("data-sobre-ficha")); return; }
      var vizinho = alvo.closest("[data-original]");
      if (vizinho) {
        var pv = vizinho.getAttribute("data-original").split(".");
        abrirOriginal(pv[0], +pv[1], +pv[2]);
        return;
      }
      if (alvo.closest("[data-voltar-painel]") && estado.voltarPainel) {
        var voltar = estado.voltarPainel;
        estado.voltarPainel = null;
        voltar();
        return;
      }

      if (!alvo.closest("#nota-rodape") && !el.nota.hidden && alvo.tagName !== "F") fecharNotaRodape();
    });

    el.leitura.addEventListener("click", function (e) {
      var alvo = e.target;
      if (alvo.tagName === "F") { e.stopPropagation(); mostrarNotaRodape(alvo); return; }
      var nota = alvo.closest("[data-nota]");
      if (nota) { abrirNota(nota.getAttribute("data-nota")); return; }
      if (alvo.closest("a, button")) return;
      if (window.getSelection && String(window.getSelection()).length > 0) return;   // usuário selecionando texto
      // Palavra com número de Strong: abre o dicionário (o número do versículo continua selecionando).
      var palavra = alvo.closest("[data-s]");
      if (palavra) { abrirVerbeteDaLeitura(palavra); return; }
      var verso = alvo.closest("[data-v]");
      if (verso) alternarSelecao(+verso.getAttribute("data-v"));
    });

    // Com mouse: passar sobre uma palavra com Strong destaca a correspondente no mesmo versículo.
    document.addEventListener("mouseover", function (e) {
      var w = e.target.closest && e.target.closest(".w[data-s]");
      if (w !== estado.parSobMouse) { estado.parSobMouse = w; destacarPares(w, "par-mouse"); }
    });
    el.fecharPainel.addEventListener("click", fecharPainel);
    el.fecharNota.addEventListener("click", fecharNotaRodape);

    // Caixa "Adicionar à lista": criar uma lista nova e já pôr os versículos nela.
    el.escolherLista.addEventListener("submit", function (e) {
      e.preventDefault();
      var id;
      try { id = Arm.criarLista(el.escolherLista.querySelector("#nome-lista-escolha").value); } catch (erro) { aviso(erro.message, 5000); return; }
      porNaLista(id);
    });
    // Leitura de uma lista em sequência
    el.roteiroAnterior.addEventListener("click", function () { irNoRoteiro(-1); });
    el.roteiroSeguinte.addEventListener("click", function () { irNoRoteiro(1); });
    el.roteiroLista.addEventListener("click", function () { if (prefs.roteiro) painelLista(prefs.roteiro.lista); });
    el.roteiroSair.addEventListener("click", function () { sairDoRoteiro(); aviso("Leitura em sequência encerrada. A lista continua em Anotações."); });

    ligarProjecao();
    document.addEventListener("keydown", function (e) {
      if (projecao) { if (teclaProjecao(e)) return; }
      // Teclado: versículo (número) e palavra com Strong são botões; Enter e Espaço fazem o que o toque faz.
      var foco = document.activeElement;
      if (foco && foco.matches && foco.matches(".n[role=button], .w[data-s][role=button], .sn[data-s][role=button]") && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); foco.click(); return; }
        if (foco.matches(".n") && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
          var numeros = [].slice.call(el.leitura.querySelectorAll(".n[role=button]"));
          var vizinho = numeros[numeros.indexOf(foco) + (e.key === "ArrowDown" ? 1 : -1)];
          if (vizinho) { e.preventDefault(); vizinho.focus(); }
          return;
        }
      }
      var campo = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement && document.activeElement.tagName);
      if (e.key === "Escape") {
        if (!el.escolherLista.hidden) fecharEscolha(true);
        else if (!el.nota.hidden) fecharNotaRodape();
        else if (!el.painel.hidden) fecharPainel();
        else if (estado.selecao.length) limparSelecao();
        return;
      }
      if (campo || e.ctrlKey || e.metaKey || e.altKey || !el.escolherLista.hidden) return;
      if (e.key === "ArrowLeft") { var a = capituloVizinho(-1); if (a) navegar(a.livro, a.cap); }
      else if (e.key === "ArrowRight") { var s = capituloVizinho(1); if (s) navegar(s.livro, s.cap); }
      else if (e.key === "/") { e.preventDefault(); painelBusca(); }
      else if (e.key === "g" || e.key === "G") { e.preventDefault(); el.campoIr.focus(); el.campoIr.select(); }
      else if (e.key === "r" || e.key === "R") {
        if (estado.selecao.length) acaoSelecao("referencias");
        else aviso("Selecione um versículo e aperte R para ver as referências cruzadas.");
      }
      else if (e.key === "f" || e.key === "F") {
        if (estado.selecao.length) acaoSelecao("confissoes");
        else aviso("Selecione um versículo e aperte F para ver onde as confissões o usam como prova.");
      }
      else if (e.key === "c" || e.key === "C") {
        if (estado.selecao.length) acaoSelecao("comentario");
        else aviso("Selecione um versículo e aperte C para ver o comentário.");
      }
      else if (e.key === "t" || e.key === "T") {
        if (estado.selecao.length) acaoSelecao("projetar");
        else aviso("Selecione um versículo e aperte T para projetar a passagem no telão.");
      }
      else if (e.key === "a" || e.key === "A") {
        if (estado.selecao.length) acaoSelecao("lista");
        else aviso("Selecione um ou mais versículos e aperte A para adicioná-los a uma lista.");
      }
      else if (e.key === "p" || e.key === "P") {
        alternarParagrafos(!prefs.paragrafos);
        aviso(versaoComparada() ? "Na comparação de versões, o texto fica sempre um versículo por linha."
          : prefs.paragrafos ? "Texto em parágrafos" : "Um versículo por linha");
        if (estado.painel === "ajustes") painelAjustes();
      } else if (e.key === "s" || e.key === "S") {
        prefs.strongNumeros = !prefs.strongNumeros;
        salvarPrefs();
        redesenharNoLugar();
        var A = versaoAtual(), B = versoesComparadas().filter(function (x) { return x.strong; })[0];
        aviso(!(A && A.strong) && !B ? "A " + (A ? A.sigla : "versão") + " não tem números de Strong. Use KJV, RV1909, TR ou WLC."
          : prefs.strongNumeros ? "Números de Strong visíveis" : "Números de Strong ocultos");
        if (estado.painel === "ajustes") painelAjustes();
      }
    });

    window.addEventListener("beforeinstallprompt", function (e) { e.preventDefault(); estado.instalar = e; });
  }

  function registrarServiceWorker() {
    if (!("serviceWorker" in navigator) || !/^https?:$/.test(location.protocol)) return;
    navigator.serviceWorker.register("sw.js").catch(function () { /* sem modo offline: o app funciona online */ });
  }

  // ------------------------------------------------------------------ início
  function iniciar() {
    el = {
      leitura: $("#leitura"), tituloCap: $("#titulo-cap"), capAnterior: $("#cap-anterior"), capSeguinte: $("#cap-seguinte"),
      selVersao: $("#sel-versao"), alternarVersoes: $("#alternar-versoes"), selComparar: $("#sel-comparar"), selComparar2: $("#sel-comparar2"), selComparar3: $("#sel-comparar3"), favoritar: $("#favoritar"), formIr: $("#form-ir"), campoIr: $("#campo-ir"),
      painel: $("#painel"), painelTitulo: $("#painel-titulo"), painelCorpo: $("#painel-corpo"), fecharPainel: $("#fechar-painel"),
      barraSelecao: $("#barra-selecao"), selInfo: $("#sel-info"), aviso: $("#aviso"), credito: $("#credito"),
      nota: $("#nota-rodape"), notaTexto: $("#nota-rodape-texto"), fecharNota: $("#fechar-nota"),
      escolherLista: $("#escolher-lista"), roteiro: $("#roteiro"), roteiroAnterior: $("#roteiro-anterior"),
      roteiroSeguinte: $("#roteiro-seguinte"), roteiroLista: $("#roteiro-lista"), roteiroSair: $("#roteiro-sair")
    };
    $("#nome-app").textContent = APP.nome;
    // A altura da barra de leitura muda (celular, fonte): o cabeçalho da comparação
    // e a rolagem até o versículo usam essa medida para não ficarem escondidos.
    var barra = $(".barra-leitura");
    if (barra && window.ResizeObserver) {
      new ResizeObserver(function () {
        document.documentElement.style.setProperty("--altura-barra", barra.offsetHeight + "px");
      }).observe(barra);
    }
    aplicarAparencia();
    if (!Biblia.catalogo.length) {
      el.leitura.innerHTML = '<p class="aviso-fixo">Nenhuma versão bíblica encontrada. Rode ferramentas/gerar_dados.py.</p>';
      return;
    }
    // Links podem escolher as versões: index.html?versao=blivre&comparar=kjv#/JHN/3/16
    var parametros = new URLSearchParams(location.search);
    if (parametros.has("versao") && Biblia.infoVersao(parametros.get("versao"))) prefs.versao = parametros.get("versao");
    if (parametros.has("comparar")) {   // ?comparar=kjv ou ?comparar=kjv,arc1911a,rv1909 (até 3)
      var pedidas = parametros.get("comparar").split(",").filter(function (id) { return Biblia.infoVersao(id); });
      prefs.comparar = pedidas[0] || "";
      prefs.maisComparar = pedidas.slice(1);
    }
    if (!Biblia.infoVersao(prefs.versao)) prefs.versao = Biblia.catalogo[0].id;
    prefs.maisComparar = (Array.isArray(prefs.maisComparar) ? prefs.maisComparar : []).filter(function (id) { return Biblia.infoVersao(id); });
    if (prefs.comparar && !Biblia.infoVersao(prefs.comparar)) prefs.comparar = "";
    limparComparadas();
    montarSeletoresVersao();
    ligarEventos();
    atualizarRoteiro();   // a leitura em sequência continua de onde parou
    carregarNecessarias().then(function () {
      aoMudarEndereco();
      // Com o texto já na tela (e depois de outras dicas, como a do Strong), lembra da cópia de segurança, se for a hora.
      setTimeout(lembrarCopia, 2500);
    }, function (erro) {
      el.leitura.innerHTML = '<p class="aviso-fixo">' + esc(erro.message) + "</p>";
    });
    registrarServiceWorker();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar);
  else iniciar();
})();
