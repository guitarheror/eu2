function aplicarFiltros(preferencias, estilo) {
  if (!preferencias.ativo || !document.body) return;
  const atributoOculto = "data-feed-enxuto-oculto";
  const estilosOriginais = new Map();
  const anuncios = new Set(["patrocinado", "patrocinada", "sponsored", "patrocinio", "publicidad"]);
  const sugestoes = new Set([
    "sugestao para voce", "sugerido para voce", "sugestoes para voce", "publicacao sugerida",
    "suggested for you", "suggested post", "sugerencia para ti", "sugerido para ti"
  ]);
  const marcas = 'span, button, [role="button"], [aria-label]';
  if (!["instagram.com", "www.instagram.com"].includes(location.hostname)) {
    alert("Abra o Instagram Web antes de clicar no favorito Feed Enxuto.");
    return;
  }
  const identificador = Symbol.for("feed-enxuto:desativar");
  window[identificador]?.();
  const folha = document.createElement("style");
  folha.textContent = estilo;
  document.head.append(folha);
  const controlador = new AbortController();
  const evento = { signal: controlador.signal };
  let quadroAgendado = false;
  let aviso;

  function normalizar(valor) {
    return (valor ?? "").normalize("NFD").replace(/\p{Diacritic}/gu, "").trim().toLowerCase();
  }

  function ehReel(caminho) {
    return /^\/reels?(?:\/|$)/.test(caminho);
  }

  function ehExplorar(caminho) {
    return /^\/explore(?:\/|$)/.test(caminho);
  }

  function rotaBloqueada(caminho) {
    return preferencias.ativo && (
      (preferencias.reels && ehReel(caminho)) ||
      (preferencias.explorar && ehExplorar(caminho))
    );
  }

  function temMarca(cabecalho, rotulos) {
    if (!cabecalho) return false;
    return Array.from(cabecalho.querySelectorAll(marcas)).some((elemento) =>
      rotulos.has(normalizar(elemento.getAttribute("aria-label"))) ||
      (elemento.childElementCount === 0 && rotulos.has(normalizar(elemento.textContent)))
    );
  }

  function ehPublicacaoReel(publicacao) {
    return Array.from(publicacao.querySelectorAll("a[href]")).some((link) => {
      const caminho = link.pathname;
      if (link.origin !== location.origin || !/^\/reels?\/[^/]+\/?$/.test(caminho)) return false;
      return link.closest("header, [role='banner']") || link.querySelector("time") ||
        link.contains(publicacao.querySelector("video"));
    });
  }

  function atualizarAviso(bloqueada, principal) {
    if (!bloqueada || !document.body) {
      aviso?.remove();
      return;
    }
    if (!aviso) {
      aviso = document.createElement("aside");
      aviso.id = "feed-enxuto-aviso";
      const mensagem = document.createElement("div");
      mensagem.textContent = "Esta seção está bloqueada pelo Feed Enxuto.";
      const voltar = document.createElement("a");
      voltar.textContent = "Voltar ao feed";
      aviso.append(mensagem, voltar);
    }
    const voltar = aviso.querySelector("a");
    const destino = preferencias.seguindo ? "/?variant=following" : "/";
    if (voltar.getAttribute("href") !== destino) voltar.setAttribute("href", destino);
    aviso.toggleAttribute("data-tela-inteira", !principal);
    if (principal && aviso.previousElementSibling !== principal) principal.after(aviso);
    if (!principal && aviso.parentElement !== document.body) document.body.append(aviso);
  }

  function atualizar() {
    quadroAgendado = false;
    if (controlador.signal.aborted) return;
    const { ativo, anuncios: filtrarAnuncios, reels, explorar, seguindo } = preferencias;
    const caminho = location.pathname;
    const bloqueada = rotaBloqueada(caminho);
    const principal = document.querySelector('main, [role="main"]');
    const ocultos = new Set();
    if (bloqueada && principal) ocultos.add(principal);
    if (reels || explorar) {
      for (const link of document.querySelectorAll(
        ':is(nav, [role="navigation"], header, [role="banner"]) a[href]'
      )) {
        if (link.origin === location.origin && rotaBloqueada(link.pathname)) ocultos.add(link);
      }
    }

    if (ativo && caminho === "/" && principal) {
      for (const publicacao of principal.querySelectorAll('article, [role="article"]')) {
        const cabecalho = publicacao.querySelector('header, [role="banner"]') ?? publicacao.firstElementChild;
        if ((filtrarAnuncios && temMarca(cabecalho, anuncios)) ||
            (seguindo && temMarca(cabecalho, sugestoes)) ||
            (reels && ehPublicacaoReel(publicacao))) {
          ocultos.add(publicacao);
        }
      }
    }

    for (const elemento of estilosOriginais.keys()) {
      if (!ocultos.has(elemento)) restaurar(elemento);
    }
    for (const elemento of ocultos) {
      if (!estilosOriginais.has(elemento)) {
        estilosOriginais.set(elemento, [
          elemento.style.getPropertyValue("display"), elemento.style.getPropertyPriority("display")
        ]);
      }
      elemento.toggleAttribute(atributoOculto, true);
      elemento.style.setProperty("display", "none", "important");
      silenciarReproducao(elemento);
    }
    if (bloqueada && !principal && document.body) silenciarReproducao(document.body);
    atualizarAviso(bloqueada, principal);
  }

  function restaurar(elemento) {
    const [valor, prioridade] = estilosOriginais.get(elemento);
    elemento.style.setProperty("display", valor, prioridade);
    elemento.removeAttribute(atributoOculto);
    estilosOriginais.delete(elemento);
  }

  function silenciarReproducao(elemento) {
    for (const video of elemento.querySelectorAll("video")) {
      if (!video.paused) video.pause();
    }
  }

  function agendarAtualizacao() {
    if (quadroAgendado || !document.documentElement) return;
    quadroAgendado = true;
    requestAnimationFrame(atualizar);
  }

  const observador = new MutationObserver(agendarAtualizacao);
  observador.observe(document, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: ["aria-label", "href"]
  });
  window.addEventListener("pageshow", agendarAtualizacao, evento);
  window.addEventListener("popstate", agendarAtualizacao, evento);
  window.navigation?.addEventListener("currententrychange", agendarAtualizacao, evento);
  document.addEventListener("play", (event) => {
    const video = event.target;
    if (video.tagName !== "VIDEO") return;
    if (rotaBloqueada(location.pathname) || video.closest(`[${atributoOculto}]`)) video.pause();
  }, { ...evento, capture: true });

  const botao = document.createElement("button");
  botao.id = "feed-enxuto-status";
  botao.type = "button";
  botao.textContent = "Feed Enxuto ativo · Desativar";
  document.body.append(botao);
  window[identificador] = () => {
    controlador.abort();
    observador.disconnect();
    folha.remove();
    botao.remove();
    aviso?.remove();
    for (const elemento of estilosOriginais.keys()) restaurar(elemento);
    delete window[identificador];
  };
  botao.addEventListener("click", window[identificador], evento);
  atualizar();
}
