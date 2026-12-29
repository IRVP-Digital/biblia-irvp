/* Service worker: guarda o app e as Bíblias no aparelho para funcionar sem internet.

   Dois "depósitos" (caches):
   - VERSAO: o app em si (telas, código, catálogo e a Bíblia principal), baixado na
     instalação. Ao mudar qualquer arquivo da lista ARQUIVOS, aumente VERSAO e, junto,
     APP.versao em js/app.js (os testes conferem).
   - VERSAO_DADOS: as outras versões bíblicas, guardadas quando são abertas pela primeira
     vez (ou pelo botão "Guardar todas as versões", em Ajustes). Não são baixadas de novo
     a cada atualização do app. Esta linha é atualizada sozinha por
     ferramentas/gerar_dados.py quando os dados mudam; não edite à mão.
   - VERSAO_EASTON: o Dicionário bíblico (data/easton-pt.js e easton-en.js, 2 MB ou mais), guardado quando
     é aberto pela primeira vez, em depósito próprio: reimportar o dicionário não apaga as outras versões
     guardadas. Atualizada por ferramentas/gerar_easton.py; não edite à mão.

   A lista ARQUIVOS é conferida pelos testes (tests/test_app.py). */
var VERSAO = "biblia-irvp-v0.22.22";
var VERSAO_DADOS = "biblia-irvp-dados-c8212b209d";
var VERSAO_EASTON = "biblia-irvp-easton-78a3554545";
var ARQUIVOS = [
  "./",
  "index.html",
  "manifest.webmanifest",
  "css/app.css",
  "js/texto.js",
  "js/livros.js",
  "js/referencias.js",
  "js/busca.js",
  "js/planos-dados.js",
  "js/planos.js",
  "js/morfologia.js",
  "js/cartao.js",
  "js/listas-prontas.js",
  "js/easton.js",
  "js/armazenamento.js",
  "js/nucleo.js",
  "js/app.js",
  "data/catalogo.js",
  "data/blivre.js",
  "data/estudos-irvp.js",
  "data/glosas-forma.js",
  "data/notas-strong.js",
  "img/emblema-32.png",
  "img/emblema-192.png",
  "img/emblema-512.png"
];
var ESCOPO = new URL("./", self.location).pathname;

self.addEventListener("install", function (evento) {
  evento.waitUntil(
    caches.open(VERSAO).then(function (cache) { return cache.addAll(ARQUIVOS); }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (evento) {
  evento.waitUntil(
    caches.keys().then(function (nomes) {
      return Promise.all(nomes.filter(function (n) { return n !== VERSAO && n !== VERSAO_DADOS && n !== VERSAO_EASTON; })
        .map(function (n) { return caches.delete(n); }));
    }).then(function () { return self.clients.claim(); })
  );
});

/** Dicionário bíblico (Easton): tem depósito próprio. */
function ehEaston(url) {
  var caminho = url.pathname.indexOf(ESCOPO) === 0 ? url.pathname.slice(ESCOPO.length) : url.pathname;
  return caminho === "data/easton-pt.js" || caminho === "data/easton-en.js";
}

/** Versão bíblica que não vem na instalação (vai para o depósito de dados). */
function ehDadoSobDemanda(url) {
  var caminho = url.pathname.indexOf(ESCOPO) === 0 ? url.pathname.slice(ESCOPO.length) : url.pathname;
  return caminho.indexOf("data/") === 0 && ARQUIVOS.indexOf(caminho) === -1 && !ehEaston(url);
}

/* Primeiro o que está guardado (rápido e sem internet); se não houver, busca na rede. */
self.addEventListener("fetch", function (evento) {
  var pedido = evento.request;
  var url = new URL(pedido.url);
  if (pedido.method !== "GET" || url.origin !== self.location.origin) return;
  evento.respondWith(
    caches.match(pedido, { ignoreSearch: true }).then(function (guardado) {
      if (guardado) return guardado;
      return fetch(pedido).then(function (resposta) {
        if (resposta && resposta.ok && resposta.type === "basic") {
          var copia = resposta.clone();
          caches.open(ehEaston(url) ? VERSAO_EASTON : ehDadoSobDemanda(url) ? VERSAO_DADOS : VERSAO).then(function (cache) { cache.put(pedido, copia); });
        }
        return resposta;
      }).catch(function () {
        if (pedido.mode === "navigate") return caches.match("index.html");
        return Response.error();
      });
    })
  );
});
