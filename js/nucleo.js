/* Registro das versões bíblicas e dos dicionários carregados.
   Os arquivos data/*.js chamam Biblia.registrarVersao(...), Biblia.registrarCatalogo(...),
   Biblia.registrarLexico(...), Biblia.registrarReferencias(...) (referências cruzadas, um arquivo por livro)
   Biblia.registrarComentario(...) (comentários, um ou mais arquivos por livro) e Biblia.registrarIndiceProvas(...). Eles são carregados por <script>, o que permite abrir o
   app com dois cliques no index.html (sem servidor) e também como site/app instalado. */
(function (raiz) {
  "use strict";

  var versoes = {};
  var lexicos = {};
  var catalogo = [];
  var dicionarios = [];   // fichas dos dicionários de Strong (vêm do data/catalogo.js)
  var referencias = {};   // referências cruzadas já carregadas: {"JHN": {"3.16": "ROM.5.8|..."}}
  var morfologia = {};    // morfologia do hebraico já carregada: {"GEN": {c, v, t}}
  var fichaReferencias = null;   // licença, crédito e arquivos das referências (vem do data/catalogo.js)
  var obras = [];         // fichas das obras de estudo (confissões, catecismos...), do data/catalogo.js
  var obrasCarregadas = {};
  var comentarios = [];   // fichas dos comentários bíblicos (Calvino), do data/catalogo.js
  var comentariosCarregados = {};   // "calvino|JHN|1" -> [[início "c.v", fim "c.v", html], ...]
  var fichaIndiceProvas = null;
  var indiceProvas = null;   // {obras, rotulos, cap}, ver ferramentas/obras_estudo.py
  var notasStrong = null;   // notas IRVP dos verbetes-chave (ver ferramentas/gerar_notas_strong.py)
  var glosasForma = null;   // glosas por forma da palavra (ver ferramentas/gerar_glosas_forma.py)
  var estudosIrvp = null;   // índice dos estudos do site (ver ferramentas/gerar_estudos_irvp.py)
  var easton = null;        // Dicionário bíblico (Easton) em português (ver ferramentas/gerar_easton.py)
  var topicos = {};         // Tópicos de Torrey e de Nave (ver ferramentas/gerar_torrey.py e gerar_nave.py)
  var eastonEn = null;      // original em inglês dos verbetes traduzidos
  var esperando = {};

  function avisarEspera(chave, dados) {
    (esperando[chave] || []).forEach(function (fn) { fn.ok(dados); });
    delete esperando[chave];
  }

  /** Carrega um arquivo de dados por <script> (uma vez só); a Promise espera o registro. */
  function carregarArquivo(chave, arquivo, nome) {
    return new Promise(function (ok, falha) {
      var jaPedido = !!esperando[chave];
      (esperando[chave] = esperando[chave] || []).push({ ok: ok, falha: falha });
      if (jaPedido) return;
      var s = document.createElement("script");
      s.src = arquivo;
      s.async = true;
      s.onerror = function () {
        (esperando[chave] || []).forEach(function (fn) { fn.falha(new Error("Não foi possível carregar " + nome)); });
        delete esperando[chave];
        s.remove();
      };
      document.head.appendChild(s);
    });
  }

  var Biblia = {
    versoes: versoes,
    lexicos: lexicos,
    catalogo: catalogo,
    dicionarios: dicionarios,

    registrarCatalogo: function (lista) {
      catalogo.length = 0;
      lista.forEach(function (v) { catalogo.push(v); });
    },

    registrarDicionarios: function (lista) {
      dicionarios.length = 0;
      lista.forEach(function (d) { dicionarios.push(d); });
    },

    registrarVersao: function (dados) {
      versoes[dados.id] = dados;
      avisarEspera(dados.id, dados);
    },

    registrarFichaReferencias: function (ficha) { fichaReferencias = ficha; },

    obras: obras,

    registrarObras: function (lista) {
      obras.length = 0;
      lista.forEach(function (o) { obras.push(o); });
    },

    registrarObra: function (dados) {
      obrasCarregadas[dados.id] = dados;
      avisarEspera("obra:" + dados.id, dados);
    },

    /** Carrega uma obra de estudo (uma vez só). Devolve uma Promise com {id, nome, partes: [{id, titulo, secoes}]}. */
    carregarObra: function (id) {
      if (obrasCarregadas[id]) return Promise.resolve(obrasCarregadas[id]);
      var ficha = obras.filter(function (o) { return o.id === id; })[0];
      if (!ficha) return Promise.reject(new Error("Obra não encontrada: " + id));
      return carregarArquivo("obra:" + id, ficha.arquivo, ficha.nome);
    },

    registrarFichaIndiceProvas: function (ficha) { fichaIndiceProvas = ficha; },

    /** Arquivo do índice inverso (para "guardar tudo para usar sem internet"), ou null. */
    arquivoIndiceProvas: function () { return fichaIndiceProvas ? fichaIndiceProvas.arquivo : null; },

    /** Índice inverso dos versículos de prova (data/indice-provas.js), carregado só quando alguém pede "Confissões". */
    registrarIndiceProvas: function (dados) {
      indiceProvas = dados;
      avisarEspera("indice-provas", dados);
    },

    carregarIndiceProvas: function () {
      if (indiceProvas) return Promise.resolve(indiceProvas);
      return carregarArquivo("indice-provas", (fichaIndiceProvas && fichaIndiceProvas.arquivo) || "data/indice-provas.js", "o índice das confissões");
    },

    /** Índice dos estudos do Acervo da Palavra (data/estudos-irvp.js, vem na instalação): { gerado, base, estudos: [{t, d, u, p}] }. */
    registrarEstudosIrvp: function (dados) {
      estudosIrvp = dados;
      avisarEspera("estudos-irvp", dados);
    },

    carregarEstudosIrvp: function () {
      if (estudosIrvp) return Promise.resolve(estudosIrvp);
      return carregarArquivo("estudos-irvp", "data/estudos-irvp.js", "o índice dos estudos da IRVP");
    },

    /** Glosas em português por forma da palavra (data/glosas-forma.js, vem na instalação): { grego: {forma: glosa}, hebraico: {...} }. */
    registrarGlosasForma: function (dados) {
      glosasForma = dados;
      avisarEspera("glosas-forma", dados);
    },

    /** Dicionário bíblico (Easton): data/easton-pt.js e, só em "Ver original", data/easton-en.js. Carregados sob demanda. */
    registrarEaston: function (dados) {
      easton = dados;
      avisarEspera("easton", dados);
    },

    registrarEastonEn: function (dados) {
      eastonEn = dados;
      avisarEspera("easton-en", dados);
    },

    carregarEaston: function () {
      if (easton) return Promise.resolve(easton);
      return carregarArquivo("easton", "data/easton-pt.js", "o dicionário bíblico");
    },

    carregarEastonEn: function () {
      if (eastonEn) return Promise.resolve(eastonEn);
      return carregarArquivo("easton-en", "data/easton-en.js", "o original do dicionário bíblico");
    },

    /** Tópicos de Torrey: data/torrey.js, carregado sob demanda. */
    registrarTopicos: function (dados) {
      topicos[dados.id] = dados;
      avisarEspera("topicos:" + dados.id, dados);
    },

    carregarTopicos: function (id) {
      if (topicos[id]) return Promise.resolve(topicos[id]);
      return carregarArquivo("topicos:" + id, "data/" + id + ".js", "os tópicos");
    },

    registrarNotasStrong: function (dados) {
      notasStrong = dados;
      avisarEspera("notas-strong", dados);
    },

    carregarNotasStrong: function () {
      if (notasStrong) return Promise.resolve(notasStrong);
      return carregarArquivo("notas-strong", "data/notas-strong.js", "as notas da IRVP");
    },

    carregarGlosasForma: function () {
      if (glosasForma) return Promise.resolve(glosasForma);
      return carregarArquivo("glosas-forma", "data/glosas-forma.js", "as glosas do palavra por palavra");
    },

    comentarios: comentarios,

    registrarComentarios: function (lista) {
      comentarios.length = 0;
      lista.forEach(function (c) { comentarios.push(c); });
    },

    /** Chamado por data/com-<id>-<LIVRO>[-n].js: uma parte (um ou mais capítulos) do comentário de um livro. */
    registrarComentario: function (id, livro, de, faixas) {
      var chave = id + "|" + livro + "|" + de;
      comentariosCarregados[chave] = faixas;
      avisarEspera("com:" + chave, faixas);
    },

    /** Partes (arquivos) do comentário de um livro: [{de, ate, arquivo}], ou [] se não houver comentário do livro. */
    partesComentario: function (id, livro) {
      var ficha = comentarios.filter(function (c) { return c.id === id; })[0];
      return (ficha && ficha.livros && ficha.livros[livro]) || [];
    },

    /** Partes da tradução portuguesa do comentário de um livro (mesmas partes e capítulos do inglês), ou [] se não houver. */
    partesComentarioPt: function (id, livro) {
      var ficha = comentarios.filter(function (c) { return c.id === id; })[0];
      return (ficha && ficha.livros_pt && ficha.livros_pt[livro]) || [];
    },

    /** Carrega a parte i da tradução portuguesa (os dados se registram como "<id>-pt"). Mesma forma do inglês. */
    carregarParteComentarioPt: function (id, livro, i) {
      var parte = Biblia.partesComentarioPt(id, livro)[i];
      if (!parte) return Promise.resolve([]);
      var chave = id + "-pt|" + livro + "|" + parte.de;
      if (comentariosCarregados[chave]) return Promise.resolve(comentariosCarregados[chave]);
      return carregarArquivo("com:" + chave, parte.arquivo, "o comentário em português");
    },

    /** Carrega a parte i do comentário de um livro. Devolve uma Promise com [[início, fim, html], ...]. */
    carregarParteComentario: function (id, livro, i) {
      var parte = Biblia.partesComentario(id, livro)[i];
      if (!parte) return Promise.resolve([]);
      var chave = id + "|" + livro + "|" + parte.de;
      if (comentariosCarregados[chave]) return Promise.resolve(comentariosCarregados[chave]);
      return carregarArquivo("com:" + chave, parte.arquivo, "o comentário");
    },

    /** Ficha das referências cruzadas (ou null se o catálogo não as tiver). */
    fichaReferencias: function () { return fichaReferencias; },

    registrarReferencias: function (livro, dados) {
      referencias[livro] = dados;
      avisarEspera("ref:" + livro, dados);
    },

    /** Carrega as referências cruzadas de um livro. Devolve uma Promise com {"cap.vers": "REF|REF|..."}. */
    carregarReferencias: function (livro) {
      if (referencias[livro]) return Promise.resolve(referencias[livro]);
      var arquivo = fichaReferencias && fichaReferencias.arquivos && fichaReferencias.arquivos[livro];
      if (!arquivo) return Promise.resolve({});
      return carregarArquivo("ref:" + livro, arquivo, "as referências cruzadas");
    },

    /** Morfologia do hebraico (OSHB): um arquivo por livro, ver ferramentas/morfologia_oshb.py. */
    registrarMorfologia: function (livro, dados) {
      morfologia[livro] = dados;
      avisarEspera("morf:" + livro, dados);
    },

    /** Carrega a morfologia de um livro (para a versão `versaoId`). Promise com {c, v, t}, ou null se não houver. */
    carregarMorfologia: function (versaoId, livro) {
      if (morfologia[livro]) return Promise.resolve(morfologia[livro]);
      var info = Biblia.infoVersao(versaoId);
      var arquivo = info && info.morfologia && info.morfologia.arquivos && info.morfologia.arquivos[livro];
      if (!arquivo) return Promise.resolve(null);
      return carregarArquivo("morf:" + livro, arquivo, "a morfologia");
    },

    registrarLexico: function (dados) {
      lexicos[dados.id] = dados;
      avisarEspera("lexico:" + dados.id, dados);
    },

    infoVersao: function (id) {
      for (var i = 0; i < catalogo.length; i++) if (catalogo[i].id === id) return catalogo[i];
      return null;
    },

    /** Carrega uma versão (uma vez só). Devolve uma Promise com os dados. */
    carregarVersao: function (id) {
      if (versoes[id]) return Promise.resolve(versoes[id]);
      var info = Biblia.infoVersao(id);
      if (!info) return Promise.reject(new Error("Versão desconhecida: " + id));
      return carregarArquivo(id, info.arquivo, info.sigla);
    },

    /** Carrega um dicionário de Strong ("grego" ou "hebraico"). Devolve uma Promise com os dados. */
    carregarLexico: function (id) {
      if (lexicos[id]) return Promise.resolve(lexicos[id]);
      var ficha = dicionarios.filter(function (d) { return d.id === id; })[0];
      if (!ficha) return Promise.reject(new Error("Dicionário não encontrado: " + id + ". Rode ferramentas/gerar_dados.py."));
      return carregarArquivo("lexico:" + id, ficha.arquivo, "o dicionário " + id);
    }
  };

  raiz.Biblia = Biblia;
})(typeof self !== "undefined" ? self : this);
