/* Anotações, marcadores, destaques e preferências do usuário.
   Tudo fica SÓ neste aparelho (localStorage do navegador): nada é enviado à internet.
   As chaves dos versículos ("JHN.3.16") valem para todas as versões. */
(function (raiz, fabrica) {
  var modulo = fabrica();
  if (typeof module === "object" && module.exports) module.exports = modulo;
  else raiz.BibliaArmazenamento = modulo;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var PREFIXO = "irvp-biblia:";
  var CORES = ["amarelo", "verde", "azul", "rosa"];
  // Chave de um versículo: código do livro (3 letras ou algarismos, como GEN ou 1SA), capítulo e versículo.
  var CHAVE = /^[0-9A-Z]{3}\.\d{1,3}\.\d{1,3}$/;
  // Lembrete de cópia de segurança: com tantas mudanças sem cópia, lembra no máximo a cada tantos dias.
  var LEMBRETE = { mudancas: 10, dias: 7 };
  var DIA_MS = 86400000;
  // Cadernos de anotações: as notas de sempre ficam em "Notas gerais"; os outros cadernos têm nome dado pelo usuário.
  var GERAL = "geral";
  var NOME_GERAL = "Notas gerais";
  var ID_CADERNO = /^c[0-9a-z]{4,24}$/;
  var TAMANHO_NOME = 40;
  // Listas de versículos: coleções com nome (para um sermão, um estudo…), na ordem escolhida pelo usuário.
  var ID_LISTA = /^l[0-9a-z]{4,24}$/;
  var LIMITE_LISTA = 1000;   // versículos por lista

  var ID_PLANO = /^[a-z0-9]{3,20}$/;
  var DATA_ISO = /^\d{4}-\d{2}-\d{2}$/;
  var LEITURA_PLANO = /^\d{1,3}\.\d$/;
  var PASSAGEM = /^[0-9A-Z]{3}\/\d{1,3}(?:\/[0-9,\-.]{1,40})?$/;   // "JHN/3" ou "JHN/3/16-18" (o endereço do app)
  var LIMITE_RECENTES = 20;
  var LIMITE_FAVORITAS = 200;

  /** Nome de caderno ou de lista limpo: sem caracteres de controle, espaços simples, no máximo 40 letras. */
  function limparNome(nome) {
    return typeof nome === "string" ? nome.replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim().slice(0, TAMANHO_NOME).trim() : "";
  }
  function mesmoNome(a, b) { return a.toLocaleLowerCase("pt-BR") === b.toLocaleLowerCase("pt-BR"); }

  /** Cria o armazenamento. "meio" é um objeto com getItem/setItem (padrão: localStorage). */
  function criar(meio) {
    var memoria = {};
    var base = meio || (function () {
      try {
        var teste = PREFIXO + "teste";
        window.localStorage.setItem(teste, "1");
        window.localStorage.removeItem(teste);
        return window.localStorage;
      } catch (e) {
        // Navegador sem armazenamento (modo privado restrito): guarda só enquanto a página estiver aberta.
        return {
          getItem: function (k) { return Object.prototype.hasOwnProperty.call(memoria, k) ? memoria[k] : null; },
          setItem: function (k, v) { memoria[k] = String(v); },
          removeItem: function (k) { delete memoria[k]; }
        };
      }
    })();

    function ler(nome, padrao) {
      try {
        var bruto = base.getItem(PREFIXO + nome);
        return bruto ? JSON.parse(bruto) : padrao;
      } catch (e) {
        return padrao;
      }
    }

    function gravar(nome, valor) {
      base.setItem(PREFIXO + nome, JSON.stringify(valor));
    }

    // Leitura rápida para desenhar a tela (perguntada uma vez por versículo): guarda o último valor lido
    // e só lê de novo quando o texto guardado muda. O objeto devolvido é só para leitura.
    var cache = {};
    function lerRapido(nome, padrao) {
      var bruto;
      try { bruto = base.getItem(PREFIXO + nome); } catch (e) { return padrao; }
      if (!bruto) return padrao;
      var guardado = cache[nome];
      if (guardado && guardado.bruto === bruto) return guardado.valor;
      try {
        var valor = JSON.parse(bruto);
        cache[nome] = { bruto: bruto, valor: valor };
        return valor;
      } catch (e) {
        return padrao;
      }
    }

    function agora() { return new Date().toISOString(); }

    // ---- Controle da cópia de segurança ----
    // "copia": { ultima: data da última cópia baixada, alteracoes: mudanças desde então,
    //            lembrado: data do último lembrete }.
    function contarTudo() {
      var total = Object.keys(ler("notas", {})).length + ler("marcadores", []).length + Object.keys(ler("destaques", {})).length;
      var todas = ler("notas-cadernos", {});
      ler("cadernos", []).forEach(function (c) { total += 1 + Object.keys(todas[c.id] || {}).length; });
      ler("listas", []).forEach(function (l) { total += 1 + (l.itens || []).length; });
      total += ler("favoritas", []).length;
      var planos = ler("planos", {});
      Object.keys(planos).forEach(function (id) { total += 1 + ((planos[id] && planos[id].lidos) || []).length; });
      return total;
    }
    function lerControle() {
      var c = ler("copia", null);
      if (!c || typeof c !== "object") c = {};
      return {
        ultima: typeof c.ultima === "string" ? c.ultima : null,
        alteracoes: typeof c.alteracoes === "number" && c.alteracoes > 0 ? Math.floor(c.alteracoes) : 0,
        lembrado: typeof c.lembrado === "string" ? c.lembrado : null
      };
    }
    function gravarControle(mudar) {
      var c = lerControle();
      mudar(c);
      gravar("copia", c);
    }
    function contarAlteracao() { gravarControle(function (c) { c.alteracoes++; }); }
    // Quem já tinha anotações antes do lembrete existir (versão 0.3.1 ou anterior): tudo conta como ainda sem cópia.
    try {
      if (ler("copia", null) === null) gravar("copia", { ultima: null, alteracoes: contarTudo(), lembrado: null });
    } catch (e) { /* armazenamento cheio ou bloqueado: o lembrete só fica sem a contagem antiga */ }

    // ---- Cadernos de anotações ----
    // "notas": as notas de "Notas gerais" (o caderno de sempre, que não se apaga);
    // "cadernos": [{ id, nome, criado }] dos outros cadernos; "notas-cadernos": { id: { chave: nota } }.
    function cadernoExiste(id) {
      return id === GERAL || ler("cadernos", []).some(function (c) { return c.id === id; });
    }
    function nomeEmUso(nome, menosId) {
      return mesmoNome(nome, NOME_GERAL) || ler("cadernos", []).some(function (c) { return c.id !== menosId && mesmoNome(c.nome, nome); });
    }
    function listarCadernos() {
      var todas = lerRapido("notas-cadernos", {});
      return [{ id: GERAL, nome: NOME_GERAL, fixo: true, notas: Object.keys(lerRapido("notas", {})).length }].concat(
        lerRapido("cadernos", []).map(function (c) {
          return { id: c.id, nome: c.nome, criado: c.criado, fixo: false, notas: Object.keys(todas[c.id] || {}).length };
        }));
    }
    function criarCaderno(nome) {
      nome = limparNome(nome);
      if (!nome) throw new Error("Escreva um nome para o caderno.");
      if (nomeEmUso(nome)) throw new Error("Já existe um caderno com esse nome.");
      var lista = ler("cadernos", []);
      var id;
      do { id = "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
      while (lista.some(function (c) { return c.id === id; }));
      lista.push({ id: id, nome: nome, criado: agora() });
      gravar("cadernos", lista);
      contarAlteracao();
      return id;
    }
    function renomearCaderno(id, nome) {
      if (id === GERAL) throw new Error("O caderno “" + NOME_GERAL + "” não muda de nome.");
      var lista = ler("cadernos", []);
      var caderno = lista.filter(function (c) { return c.id === id; })[0];
      if (!caderno) throw new Error("Caderno não encontrado.");
      nome = limparNome(nome);
      if (!nome) throw new Error("Escreva um nome para o caderno.");
      if (nomeEmUso(nome, id)) throw new Error("Já existe um caderno com esse nome.");
      if (caderno.nome === nome) return;
      caderno.nome = nome;
      gravar("cadernos", lista);
      contarAlteracao();
    }
    /** Apaga um caderno sem perder nada: as notas dele vão para "Notas gerais" (no mesmo versículo,
        o texto é juntado, com o nome do caderno no meio). Devolve quantas notas foram levadas. */
    function apagarCaderno(id) {
      if (id === GERAL) throw new Error("O caderno “" + NOME_GERAL + "” não pode ser apagado.");
      var lista = ler("cadernos", []);
      var caderno = lista.filter(function (c) { return c.id === id; })[0];
      if (!caderno) return 0;
      var todas = ler("notas-cadernos", {});
      var notas = todas[id] || {};
      var geral = ler("notas", {});
      var levadas = 0;
      Object.keys(notas).forEach(function (k) {
        var n = notas[k];
        if (!geral[k]) geral[k] = { texto: n.texto, atualizada: n.atualizada || agora() };
        else if (geral[k].texto !== n.texto) geral[k] = { texto: geral[k].texto + "\n\n— " + caderno.nome + " —\n" + n.texto, atualizada: agora() };
        levadas++;
      });
      gravar("notas", geral);
      delete todas[id];
      gravar("notas-cadernos", todas);
      gravar("cadernos", lista.filter(function (c) { return c.id !== id; }));
      contarAlteracao();
      return levadas;
    }

    // ---- Notas pessoais (sem caderno: "Notas gerais") ----
    function notasDe(caderno) {
      return caderno && caderno !== GERAL ? (ler("notas-cadernos", {})[caderno] || {}) : ler("notas", {});
    }
    function obterNota(chave, caderno) {
      var notas = caderno && caderno !== GERAL ? (lerRapido("notas-cadernos", {})[caderno] || {}) : lerRapido("notas", {});
      return notas[chave] ? notas[chave].texto : "";
    }
    function salvarNota(chave, texto, caderno) {
      caderno = caderno || GERAL;
      if (!cadernoExiste(caderno)) throw new Error("Caderno não encontrado.");
      var notas = notasDe(caderno);
      var antes = notas[chave] ? notas[chave].texto : "";
      texto = String(texto || "").trim();
      if (texto) notas[chave] = { texto: texto, atualizada: agora() };
      else delete notas[chave];
      if (caderno === GERAL) gravar("notas", notas);
      else {
        var todas = ler("notas-cadernos", {});
        if (Object.keys(notas).length) todas[caderno] = notas;
        else delete todas[caderno];
        gravar("notas-cadernos", todas);
      }
      if (texto !== antes) contarAlteracao();
    }
    /** Notas de um caderno ou, sem caderno, de todos; cada nota traz o id do seu caderno. */
    function listarNotas(caderno) {
      var lista = [];
      var juntarDe = function (id, notas) {
        Object.keys(notas).forEach(function (k) {
          lista.push({ chave: k, texto: notas[k].texto, atualizada: notas[k].atualizada, caderno: id });
        });
      };
      if (caderno) { juntarDe(caderno, notasDe(caderno)); return lista; }
      juntarDe(GERAL, ler("notas", {}));
      var todas = ler("notas-cadernos", {});
      ler("cadernos", []).forEach(function (c) { juntarDe(c.id, todas[c.id] || {}); });
      return lista;
    }
    /** Em que cadernos este versículo tem nota (para o ícone ✎ e o editor de notas). */
    function cadernosComNota(chave) {
      var ids = lerRapido("notas", {})[chave] ? [GERAL] : [];
      var todas = lerRapido("notas-cadernos", {});
      lerRapido("cadernos", []).forEach(function (c) { if (todas[c.id] && todas[c.id][chave]) ids.push(c.id); });
      return ids;
    }
    function temNota(chave) { return cadernosComNota(chave).length > 0; }

    // ---- Marcadores ----
    function temMarcador(chave) {
      return lerRapido("marcadores", []).some(function (m) { return m.chave === chave; });
    }
    function alternarMarcador(chave) {
      var lista = ler("marcadores", []);
      var existe = lista.some(function (m) { return m.chave === chave; });
      if (existe) lista = lista.filter(function (m) { return m.chave !== chave; });
      else lista.unshift({ chave: chave, criado: agora() });
      gravar("marcadores", lista);
      contarAlteracao();
      return !existe;
    }
    function listarMarcadores() { return ler("marcadores", []); }

    // ---- Destaques (cores) ----
    function obterDestaque(chave) { return lerRapido("destaques", {})[chave] || null; }
    function definirDestaque(chave, cor) {
      var destaques = ler("destaques", {});
      var antes = destaques[chave] || null;
      if (cor && CORES.indexOf(cor) !== -1) destaques[chave] = cor;
      else delete destaques[chave];
      gravar("destaques", destaques);
      if ((destaques[chave] || null) !== antes) contarAlteracao();
    }
    function listarDestaques() {
      var d = ler("destaques", {});
      return Object.keys(d).map(function (k) { return { chave: k, cor: d[k] }; });
    }

    // ---- Listas de versículos ----
    // "listas": [{ id, nome, criado, itens: ["JHN.3.16", ...] }]: cada lista guarda as chaves dos
    // versículos na ordem escolhida, sem repetir. Mudar uma lista conta como uma mudança (cópia de segurança).
    function acharLista(listas, id) {
      var lista = listas.filter(function (l) { return l.id === id; })[0];
      if (!lista) throw new Error("Lista não encontrada.");
      return lista;
    }
    function nomeDeListaEmUso(listas, nome, menosId) {
      return listas.some(function (l) { return l.id !== menosId && mesmoNome(l.nome, nome); });
    }
    /** As listas, com o número de versículos de cada uma (para o painel e a escolha da lista). */
    function listarListas() {
      return lerRapido("listas", []).map(function (l) { return { id: l.id, nome: l.nome, criado: l.criado, itens: l.itens.length }; });
    }
    /** Uma lista com os seus versículos (cópia: mudar o objeto devolvido não muda a lista). */
    function obterLista(id) {
      var lista = ler("listas", []).filter(function (l) { return l.id === id; })[0];
      return lista ? { id: lista.id, nome: lista.nome, criado: lista.criado, itens: lista.itens.slice() } : null;
    }
    function criarLista(nome) {
      nome = limparNome(nome);
      if (!nome) throw new Error("Escreva um nome para a lista.");
      var listas = ler("listas", []);
      if (nomeDeListaEmUso(listas, nome)) throw new Error("Já existe uma lista com esse nome.");
      var id;
      do { id = "l" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
      while (listas.some(function (l) { return l.id === id; }));
      listas.push({ id: id, nome: nome, criado: agora(), itens: [] });
      gravar("listas", listas);
      contarAlteracao();
      return id;
    }
    function renomearLista(id, nome) {
      var listas = ler("listas", []);
      var lista = acharLista(listas, id);
      nome = limparNome(nome);
      if (!nome) throw new Error("Escreva um nome para a lista.");
      if (nomeDeListaEmUso(listas, nome, id)) throw new Error("Já existe uma lista com esse nome.");
      if (lista.nome === nome) return;
      lista.nome = nome;
      gravar("listas", listas);
      contarAlteracao();
    }
    /** Apaga só a lista: os versículos, as notas e os marcadores continuam onde estão. */
    function apagarLista(id) {
      var listas = ler("listas", []);
      var resto = listas.filter(function (l) { return l.id !== id; });
      if (resto.length === listas.length) return false;
      gravar("listas", resto);
      contarAlteracao();
      return true;
    }
    /** Põe versículos na lista, no fim ou na posição dada, sem repetir e até o limite de versículos.
        Devolve { entram, repetidos, foraDoLimite }. */
    function adicionarNaLista(id, chaves, posicao) {
      var listas = ler("listas", []);
      var lista = acharLista(listas, id);
      var r = { entram: 0, repetidos: 0, foraDoLimite: 0 };
      var novos = [];
      (chaves || []).forEach(function (k) {
        if (typeof k !== "string" || !CHAVE.test(k)) return;
        if (lista.itens.indexOf(k) !== -1 || novos.indexOf(k) !== -1) { r.repetidos++; return; }
        if (lista.itens.length + novos.length >= LIMITE_LISTA) { r.foraDoLimite++; return; }
        novos.push(k);
      });
      if (!novos.length) return r;
      var onde = typeof posicao === "number" && posicao >= 0 && posicao <= lista.itens.length ? Math.floor(posicao) : lista.itens.length;
      Array.prototype.splice.apply(lista.itens, [onde, 0].concat(novos));
      r.entram = novos.length;
      gravar("listas", listas);
      contarAlteracao();
      return r;
    }
    /** Tira um versículo da lista. Devolve a posição em que ele estava (-1 se não estava), para desfazer. */
    function tirarDaLista(id, chave) {
      var listas = ler("listas", []);
      var lista = acharLista(listas, id);
      var i = lista.itens.indexOf(chave);
      if (i === -1) return -1;
      lista.itens.splice(i, 1);
      gravar("listas", listas);
      contarAlteracao();
      return i;
    }
    /** Sobe (passo negativo) ou desce (passo positivo) um versículo uma posição. Devolve se mudou. */
    function moverNaLista(id, chave, passo) {
      var listas = ler("listas", []);
      var lista = acharLista(listas, id);
      var i = lista.itens.indexOf(chave);
      var j = i + (passo < 0 ? -1 : 1);
      if (i === -1 || j < 0 || j >= lista.itens.length) return false;
      lista.itens[i] = lista.itens[j];
      lista.itens[j] = chave;
      gravar("listas", listas);
      contarAlteracao();
      return true;
    }
    /** Põe a lista na ordem da função de comparação (por exemplo, a ordem dos livros da Bíblia). Devolve se mudou. */
    function ordenarLista(id, comparar) {
      var listas = ler("listas", []);
      var lista = acharLista(listas, id);
      var antes = lista.itens.join(" ");
      lista.itens.sort(comparar);
      if (lista.itens.join(" ") === antes) return false;
      gravar("listas", listas);
      contarAlteracao();
      return true;
    }

    // ---- Preferências e posição de leitura ----
    function obterPreferencias(padrao) {
      var p = ler("preferencias", {});
      var r = {};
      Object.keys(padrao || {}).forEach(function (k) { r[k] = padrao[k]; });
      Object.keys(p).forEach(function (k) { r[k] = p[k]; });
      return r;
    }
    function salvarPreferencias(prefs) { gravar("preferencias", prefs); }

    // ---- Planos de leitura ----
    // "planos": { id: { inicio: "2026-12-19", lidos: ["1.0", "1.1", ...] } }; "dia.posição" de cada leitura lida.
    function limparPlano(p) {
      if (!p || typeof p !== "object" || !DATA_ISO.test(p.inicio || "")) return null;
      var vistos = {}, lidos = [];
      (Array.isArray(p.lidos) ? p.lidos : []).forEach(function (k) {
        if (typeof k === "string" && LEITURA_PLANO.test(k) && !vistos[k]) { vistos[k] = true; lidos.push(k); }
      });
      return { inicio: p.inicio, lidos: lidos };
    }
    function limparPlanos(planos) {
      var r = {};
      Object.keys(planos && typeof planos === "object" ? planos : {}).forEach(function (id) {
        var p = ID_PLANO.test(id) ? limparPlano(planos[id]) : null;
        if (p) r[id] = p;
      });
      return r;
    }
    function obterPlanos() { return limparPlanos(lerRapido("planos", {})); }
    function obterPlano(id) { return obterPlanos()[id] || null; }
    /** Começa (ou recomeça, apagando o que foi marcado) um plano na data de início (AAAA-MM-DD). */
    function iniciarPlano(id, inicio) {
      if (!ID_PLANO.test(id) || !DATA_ISO.test(inicio || "")) throw new Error("Plano ou data inválidos.");
      var planos = obterPlanos();
      planos[id] = { inicio: inicio, lidos: [] };
      gravar("planos", planos);
      contarAlteracao();
    }
    function apagarPlano(id) {
      var planos = obterPlanos();
      if (!planos[id]) return;
      delete planos[id];
      gravar("planos", planos);
      contarAlteracao();
    }
    /** Marca ou desmarca a leitura `posicao` (0, 1...) do `dia`. */
    function marcarLeitura(id, dia, posicao, lido) {
      var planos = obterPlanos();
      if (!planos[id]) return;
      var chave = dia + "." + posicao;
      if (!LEITURA_PLANO.test(chave)) return;
      var lidos = planos[id].lidos.filter(function (k) { return k !== chave; });
      if (lido) lidos.push(chave);
      planos[id].lidos = lidos;
      gravar("planos", planos);
      contarAlteracao();
    }
    /** Marca ou desmarca de uma vez as `quantas` leituras de um dia. */
    function marcarDia(id, dia, quantas, lido) {
      var planos = obterPlanos();
      if (!planos[id]) return;
      var prefixo = dia + ".";
      var lidos = planos[id].lidos.filter(function (k) { return k.indexOf(prefixo) !== 0; });
      if (lido) for (var i = 0; i < quantas; i++) lidos.push(prefixo + i);
      planos[id].lidos = lidos;
      gravar("planos", planos);
      contarAlteracao();
    }

    // ---- Últimas passagens e favoritas ----
    // Uma passagem é o endereço do app sem o "#/": "JHN/3" ou "JHN/3/16-18".
    function limparPassagens(lista, limite, comData) {
      var vistos = {}, r = [];
      (Array.isArray(lista) ? lista : []).forEach(function (x) {
        if (!x || typeof x.ref !== "string" || !PASSAGEM.test(x.ref) || vistos[x.ref] || r.length >= limite) return;
        vistos[x.ref] = true;
        r.push({ ref: x.ref, em: typeof x.em === "string" && !isNaN(Date.parse(x.em)) ? x.em : "" });
      });
      return r;
    }
    function listarRecentes() { return limparPassagens(lerRapido("recentes", []), LIMITE_RECENTES); }
    /** Anota a passagem aberta agora (a mais nova primeiro); abrir o mesmo capítulo de novo só a sobe. */
    function registrarRecente(ref) {
      if (!PASSAGEM.test(ref || "")) return;
      var capitulo = ref.split("/").slice(0, 2).join("/");
      var lista = listarRecentes().filter(function (x) { return x.ref.split("/").slice(0, 2).join("/") !== capitulo; });
      lista.unshift({ ref: ref, em: agora() });
      gravar("recentes", lista.slice(0, LIMITE_RECENTES));
    }
    function limparRecentes() { gravar("recentes", []); }
    function listarFavoritas() { return limparPassagens(lerRapido("favoritas", []), LIMITE_FAVORITAS); }
    function ehFavorita(ref) { return listarFavoritas().some(function (x) { return x.ref === ref; }); }
    /** Liga ou desliga a estrela da passagem; devolve true se ela ficou favorita. */
    function alternarFavorita(ref) {
      if (!PASSAGEM.test(ref || "")) return false;
      var lista = listarFavoritas();
      var existe = lista.some(function (x) { return x.ref === ref; });
      if (existe) lista = lista.filter(function (x) { return x.ref !== ref; });
      else {
        if (lista.length >= LIMITE_FAVORITAS) throw new Error("O limite de " + LIMITE_FAVORITAS + " favoritas foi atingido.");
        lista.unshift({ ref: ref, em: agora() });
      }
      gravar("favoritas", lista);
      contarAlteracao();
      return !existe;
    }

    // ---- Cópia de segurança ----
    // Formato 2 (desde a versão 0.4.0): "notas" são as de "Notas gerais" e "cadernos" traz os outros
    // cadernos com as notas de cada um; desde a 0.5.0, "listas" traz as listas de versículos (arquivos
    // sem "listas" valem como sem nenhuma lista). Arquivos do formato 1 (sem cadernos) continuam valendo.
    function notasParaGravar(notas) {
      var r = {};
      Object.keys(notas).forEach(function (k) { r[k] = { texto: notas[k].texto, atualizada: notas[k].atualizada || agora() }; });
      return r;
    }
    function atuais() {
      var todas = ler("notas-cadernos", {});
      return {
        notas: ler("notas", {}),
        cadernos: ler("cadernos", []).map(function (c) { return { id: c.id, nome: c.nome, criado: c.criado, notas: todas[c.id] || {} }; }),
        listas: ler("listas", []).map(function (l) { return { id: l.id, nome: l.nome, criado: l.criado, itens: l.itens.slice() }; }),
        marcadores: ler("marcadores", []),
        destaques: ler("destaques", {}),
        planos: obterPlanos(),
        recentes: listarRecentes(),
        favoritas: listarFavoritas()
      };
    }
    function gravarTudo(d) {
      var todas = {};
      gravar("notas", notasParaGravar(d.notas));
      gravar("cadernos", d.cadernos.map(function (c) {
        if (Object.keys(c.notas).length) todas[c.id] = notasParaGravar(c.notas);
        return { id: c.id, nome: c.nome, criado: c.criado || agora() };
      }));
      gravar("notas-cadernos", todas);
      gravar("listas", d.listas.map(function (l) { return { id: l.id, nome: l.nome, criado: l.criado || agora(), itens: l.itens.slice() }; }));
      gravar("marcadores", d.marcadores.map(function (m) { return { chave: m.chave, criado: m.criado || agora() }; }));
      gravar("destaques", d.destaques);
      gravar("planos", d.planos);
      gravar("recentes", d.recentes);
      gravar("favoritas", d.favoritas);
    }

    /** Monta o arquivo de cópia de segurança e anota que a cópia foi feita agora. */
    function exportar() {
      var momento = agora();
      var d = atuais();
      var texto = JSON.stringify({
        app: "Bíblia de Estudo IRVP",
        formato: 2,
        exportado: momento,
        notas: d.notas,
        cadernos: d.cadernos,
        listas: d.listas,
        marcadores: d.marcadores,
        destaques: d.destaques,
        planos: d.planos,
        recentes: d.recentes,
        favoritas: d.favoritas
      }, null, 2);
      gravarControle(function (c) { c.ultima = momento; c.alteracoes = 0; });
      return texto;
    }

    function limparNotas(notas) {
      var limpo = {};
      notas = notas && typeof notas === "object" ? notas : {};
      Object.keys(notas).forEach(function (k) {
        var n = notas[k];
        if (!CHAVE.test(k) || !n || typeof n.texto !== "string" || !n.texto.trim()) return;
        limpo[k] = { texto: n.texto.trim(), atualizada: typeof n.atualizada === "string" ? n.atualizada : "" };
      });
      return limpo;
    }

    /** Junta duas listas de notas, sem apagar nada. Nota que está nas duas com textos diferentes
        fica com o texto mais recente. */
    function juntarNotas(aqui, outras) {
      var notas = {}, entram = 0, trocadas = 0;
      Object.keys(aqui).forEach(function (k) { notas[k] = aqui[k]; });
      Object.keys(outras).forEach(function (k) {
        var nova = outras[k], atual = notas[k];
        if (atual && (nova.texto === atual.texto || !(nova.atualizada > (atual.atualizada || "")))) return;
        if (atual) trocadas++;
        notas[k] = { texto: nova.texto, atualizada: nova.atualizada || agora() };
        entram++;
      });
      return { notas: notas, entram: entram, trocadas: trocadas };
    }
    /** O caderno (ou a lista) correspondente: o de mesmo id ou, se não houver, o de mesmo nome. */
    function correspondente(lista, item) {
      return lista.filter(function (c) { return c.id === item.id; })[0] ||
        lista.filter(function (c) { return mesmoNome(c.nome, item.nome); })[0] || null;
    }
    /** Junta os versículos de duas listas: os que faltam entram no fim, na ordem em que vêm, até o limite. */
    function juntarItens(aqui, outros) {
      var itens = aqui.slice(), entram = 0;
      outros.forEach(function (k) {
        if (itens.indexOf(k) !== -1 || itens.length >= LIMITE_LISTA) return;
        itens.push(k);
        entram++;
      });
      return { itens: itens, entram: entram };
    }

    /** Lê e confere um arquivo de cópia de segurança. Itens com chave de versículo, cor, caderno ou
        lista estranhos ficam de fora. */
    function lerArquivo(json) {
      var dados;
      try { dados = typeof json === "string" ? JSON.parse(json) : json; } catch (e) { dados = null; }
      if (!dados || typeof dados !== "object" || (dados.formato !== 1 && dados.formato !== 2)) throw new Error("Arquivo de cópia de segurança não reconhecido.");
      var limpo = { exportado: null, notas: limparNotas(dados.notas), cadernos: [], listas: [], marcadores: [], destaques: {},
        planos: limparPlanos(dados.planos), recentes: limparPassagens(dados.recentes, LIMITE_RECENTES), favoritas: limparPassagens(dados.favoritas, LIMITE_FAVORITAS) };
      if (typeof dados.exportado === "string" && !isNaN(Date.parse(dados.exportado))) limpo.exportado = dados.exportado;
      (dados.formato === 2 && Array.isArray(dados.cadernos) ? dados.cadernos : []).forEach(function (c) {
        if (!c || typeof c.id !== "string" || !ID_CADERNO.test(c.id)) return;
        var nome = limparNome(c.nome);
        if (!nome || mesmoNome(nome, NOME_GERAL)) return;
        var notas = limparNotas(c.notas);
        var igual = correspondente(limpo.cadernos, { id: c.id, nome: nome });
        if (igual) { igual.notas = juntarNotas(igual.notas, notas).notas; return; }   // repetido no arquivo: junta
        limpo.cadernos.push({ id: c.id, nome: nome, criado: typeof c.criado === "string" ? c.criado : "", notas: notas });
      });
      (dados.formato === 2 && Array.isArray(dados.listas) ? dados.listas : []).forEach(function (l) {
        if (!l || typeof l.id !== "string" || !ID_LISTA.test(l.id)) return;
        var nome = limparNome(l.nome);
        if (!nome) return;
        var itens = juntarItens([], (Array.isArray(l.itens) ? l.itens : []).filter(function (k) { return typeof k === "string" && CHAVE.test(k); })).itens;
        var igual = correspondente(limpo.listas, { id: l.id, nome: nome });
        if (igual) { igual.itens = juntarItens(igual.itens, itens).itens; return; }   // repetida no arquivo: junta
        limpo.listas.push({ id: l.id, nome: nome, criado: typeof l.criado === "string" ? l.criado : "", itens: itens });
      });
      (Array.isArray(dados.marcadores) ? dados.marcadores : []).forEach(function (m) {
        if (!m || typeof m.chave !== "string" || !CHAVE.test(m.chave)) return;
        if (limpo.marcadores.some(function (x) { return x.chave === m.chave; })) return;
        limpo.marcadores.push({ chave: m.chave, criado: typeof m.criado === "string" ? m.criado : "" });
      });
      var destaques = dados.destaques && typeof dados.destaques === "object" ? dados.destaques : {};
      Object.keys(destaques).forEach(function (k) {
        if (CHAVE.test(k) && CORES.indexOf(destaques[k]) !== -1) limpo.destaques[k] = destaques[k];
      });
      return limpo;
    }

    /** Quantos itens há: notas (de todos os cadernos), cadernos, listas, versículos nas listas, marcadores e destaques. */
    function contar(d) {
      var notas = Object.keys(d.notas).length, versiculos = 0;
      d.cadernos.forEach(function (c) { notas += Object.keys(c.notas).length; });
      d.listas.forEach(function (l) { versiculos += l.itens.length; });
      var r = { notas: notas, cadernos: d.cadernos.length, listas: d.listas.length, versiculos: versiculos,
        marcadores: d.marcadores.length, destaques: Object.keys(d.destaques).length };
      return comNovos(r, d.favoritas.length, lidosDe(d.planos));
    }
    function lidosDe(planos) {
      return Object.keys(planos).reduce(function (s, id) { return s + planos[id].lidos.length; }, 0);
    }
    /** Favoritas e leituras de plano marcadas só entram na contagem quando há alguma (a contagem antiga não muda). */
    function comNovos(r, favoritas, lidos) {
      if (favoritas) r.favoritas = favoritas;
      if (lidos) r.lidos = lidos;
      return r;
    }
    function contagemVazia() { return { notas: 0, cadernos: 0, listas: 0, versiculos: 0, marcadores: 0, destaques: 0 }; }

    /** Junta o arquivo com o que existe, sem apagar nada. Caderno (ou lista) do arquivo que já existe aqui
        (mesmo id ou mesmo nome) recebe as notas (ou os versículos) dele; os outros são criados. Destaque
        com outra cor fica com a cor do arquivo. Na contagem, "listas" são as listas novas e "versiculos",
        os versículos que entram nas listas (novas ou não). */
    function juntar(aqui, arquivo) {
      var contagem = contagemVazia();
      var trocadas = 0;
      var geral = juntarNotas(aqui.notas, arquivo.notas);
      contagem.notas += geral.entram;
      trocadas += geral.trocadas;
      var cadernos = aqui.cadernos.map(function (c) { return { id: c.id, nome: c.nome, criado: c.criado, notas: c.notas }; });
      arquivo.cadernos.forEach(function (c) {
        var destino = correspondente(cadernos, c);
        if (!destino) {
          destino = { id: c.id, nome: c.nome, criado: c.criado || agora(), notas: {} };
          cadernos.push(destino);
          contagem.cadernos++;
        }
        var j = juntarNotas(destino.notas, c.notas);
        destino.notas = j.notas;
        contagem.notas += j.entram;
        trocadas += j.trocadas;
      });
      var listas = aqui.listas.map(function (l) { return { id: l.id, nome: l.nome, criado: l.criado, itens: l.itens.slice() }; });
      arquivo.listas.forEach(function (l) {
        var destino = correspondente(listas, l);
        if (!destino) {
          destino = { id: l.id, nome: l.nome, criado: l.criado || agora(), itens: [] };
          listas.push(destino);
          contagem.listas++;
        }
        var j = juntarItens(destino.itens, l.itens);
        destino.itens = j.itens;
        contagem.versiculos += j.entram;
      });
      var marcadores = aqui.marcadores.slice();
      arquivo.marcadores.forEach(function (m) {
        if (marcadores.some(function (x) { return x.chave === m.chave; })) return;
        marcadores.push({ chave: m.chave, criado: m.criado || agora() });
        contagem.marcadores++;
      });
      var destaques = {};
      Object.keys(aqui.destaques).forEach(function (k) { destaques[k] = aqui.destaques[k]; });
      Object.keys(arquivo.destaques).forEach(function (k) {
        if (destaques[k] === arquivo.destaques[k]) return;
        destaques[k] = arquivo.destaques[k];
        contagem.destaques++;
      });
      // planos: junta as leituras marcadas (o início do plano daqui é mantido); favoritas: junta; recentes: as 20 mais novas
      var planos = {}, lidosNovos = 0, favoritasNovas = 0;
      Object.keys(aqui.planos).forEach(function (id) { planos[id] = { inicio: aqui.planos[id].inicio, lidos: aqui.planos[id].lidos.slice() }; });
      Object.keys(arquivo.planos).forEach(function (id) {
        var destino = planos[id] || (planos[id] = { inicio: arquivo.planos[id].inicio, lidos: [] });
        arquivo.planos[id].lidos.forEach(function (k) {
          if (destino.lidos.indexOf(k) === -1) { destino.lidos.push(k); lidosNovos++; }
        });
      });
      var favoritas = aqui.favoritas.slice();
      arquivo.favoritas.forEach(function (f) {
        if (favoritas.some(function (x) { return x.ref === f.ref; })) return;
        favoritas.push(f);
        favoritasNovas++;
      });
      var recentes = aqui.recentes.concat(arquivo.recentes.filter(function (r) {
        return !aqui.recentes.some(function (x) { return x.ref === r.ref; });
      })).sort(function (a, b) { return a.em < b.em ? 1 : a.em > b.em ? -1 : 0; }).slice(0, LIMITE_RECENTES);
      comNovos(contagem, favoritasNovas, lidosNovos);
      return { dados: { notas: geral.notas, cadernos: cadernos, listas: listas, marcadores: marcadores, destaques: destaques,
        planos: planos, recentes: recentes, favoritas: favoritas.slice(0, LIMITE_FAVORITAS) }, contagem: contagem, trocadas: trocadas };
    }

    /** O que cada escolha mudaria, sem mudar nada ainda: o que tem no arquivo, o que existe aqui,
        o que entra ao juntar e o que deste aparelho some ao substituir. */
    function resumoCopia(json) {
      var arquivo = lerArquivo(json);
      var aqui = atuais();
      var j = juntar(aqui, arquivo);
      var saem = contagemVazia();
      var notasQueSaem = function (minhas, doArquivo) {
        Object.keys(minhas).forEach(function (k) { if (!doArquivo[k] || doArquivo[k].texto !== minhas[k].texto) saem.notas++; });
      };
      notasQueSaem(aqui.notas, arquivo.notas);
      aqui.cadernos.forEach(function (c) {
        var igual = correspondente(arquivo.cadernos, c);
        if (!igual) saem.cadernos++;
        notasQueSaem(c.notas, igual ? igual.notas : {});
      });
      aqui.listas.forEach(function (l) {
        var igual = correspondente(arquivo.listas, l);
        if (!igual) saem.listas++;
        l.itens.forEach(function (k) { if (!igual || igual.itens.indexOf(k) === -1) saem.versiculos++; });
      });
      aqui.marcadores.forEach(function (m) {
        if (!arquivo.marcadores.some(function (x) { return x.chave === m.chave; })) saem.marcadores++;
      });
      Object.keys(aqui.destaques).forEach(function (k) {
        if (arquivo.destaques[k] !== aqui.destaques[k]) saem.destaques++;
      });
      var favoritasSaem = aqui.favoritas.filter(function (f) { return !arquivo.favoritas.some(function (x) { return x.ref === f.ref; }); }).length;
      var lidosSaem = 0;
      Object.keys(aqui.planos).forEach(function (id) {
        var outro = arquivo.planos[id];
        aqui.planos[id].lidos.forEach(function (k) { if (!outro || outro.lidos.indexOf(k) === -1) lidosSaem++; });
      });
      comNovos(saem, favoritasSaem, lidosSaem);
      return { exportado: arquivo.exportado, arquivo: contar(arquivo), aqui: contar(aqui), entram: j.contagem, trocadas: j.trocadas, saem: saem };
    }

    /** Restaura uma cópia de segurança.
        modo "juntar" (padrão): acrescenta ao que existe, sem apagar nada; devolve quantos itens entraram.
        modo "substituir": troca tudo pelo conteúdo do arquivo; devolve quantos itens ficaram. */
    function importar(json, opcoes) {
      var arquivo = lerArquivo(json);
      if (opcoes && opcoes.modo === "substituir") {
        gravarTudo(arquivo);
        // O que ficou aqui é igual ao arquivo, e o arquivo já é uma cópia de segurança.
        gravarControle(function (c) { c.ultima = arquivo.exportado || agora(); c.alteracoes = 0; });
        return contar(arquivo);
      }
      // Ao juntar, o que entra veio do arquivo (já tem cópia): a contagem de mudanças sem cópia não muda.
      var j = juntar(atuais(), arquivo);
      gravarTudo(j.dados);
      return j.contagem;
    }

    /** Situação da cópia de segurança, para o painel de anotações e o lembrete. */
    function estadoCopia(agoraMs) {
      var c = lerControle();
      var t = typeof agoraMs === "number" ? agoraMs : Date.now();
      var dias = function (iso) { var ms = Date.parse(iso || ""); return isNaN(ms) ? Infinity : (t - ms) / DIA_MS; };
      var itens = contarTudo();
      var atrasada = itens > 0 && c.alteracoes >= LEMBRETE.mudancas && dias(c.ultima) >= LEMBRETE.dias;
      return {
        ultima: c.ultima, alteracoes: c.alteracoes, lembrado: c.lembrado, itens: itens,
        atrasada: atrasada,                                       // vale guardar uma cópia (aviso no painel)
        lembrar: atrasada && dias(c.lembrado) >= LEMBRETE.dias    // pode lembrar ao abrir o app
      };
    }
    function registrarLembrete() { gravarControle(function (c) { c.lembrado = agora(); }); }

    return {
      obterNota: obterNota, salvarNota: salvarNota, listarNotas: listarNotas,
      cadernosComNota: cadernosComNota, temNota: temNota,
      listarCadernos: listarCadernos, criarCaderno: criarCaderno, renomearCaderno: renomearCaderno, apagarCaderno: apagarCaderno,
      listarListas: listarListas, obterLista: obterLista, criarLista: criarLista, renomearLista: renomearLista, apagarLista: apagarLista,
      adicionarNaLista: adicionarNaLista, tirarDaLista: tirarDaLista, moverNaLista: moverNaLista, ordenarLista: ordenarLista,
      obterPlanos: obterPlanos, obterPlano: obterPlano, iniciarPlano: iniciarPlano, apagarPlano: apagarPlano,
      marcarLeitura: marcarLeitura, marcarDia: marcarDia,
      listarRecentes: listarRecentes, registrarRecente: registrarRecente, limparRecentes: limparRecentes,
      listarFavoritas: listarFavoritas, ehFavorita: ehFavorita, alternarFavorita: alternarFavorita,
      temMarcador: temMarcador, alternarMarcador: alternarMarcador, listarMarcadores: listarMarcadores,
      obterDestaque: obterDestaque, definirDestaque: definirDestaque, listarDestaques: listarDestaques,
      obterPreferencias: obterPreferencias, salvarPreferencias: salvarPreferencias,
      exportar: exportar, importar: importar, resumoCopia: resumoCopia,
      estadoCopia: estadoCopia, registrarLembrete: registrarLembrete
    };
  }

  return { criar: criar, CORES: CORES, LEMBRETE: LEMBRETE, GERAL: GERAL, NOME_GERAL: NOME_GERAL, TAMANHO_NOME: TAMANHO_NOME, LIMITE_LISTA: LIMITE_LISTA, LIMITE_RECENTES: LIMITE_RECENTES };
});
