const formulario = document.getElementById("preferencias");
const favorito = document.getElementById("favorito");
const abrir = document.getElementById("abrir");
const endereco = document.getElementById("endereco");
const copiar = document.getElementById("copiar");
const estado = document.getElementById("estado");
const chave = "feed-enxuto:preferencias";
const opcoes = ["reels", "anuncios", "seguindo", "explorar"];
let estiloInstagram;

function atualizarFavorito() {
  const configuracao = { ativo: true };
  for (const nome of opcoes) configuracao[nome] = formulario.elements[nome].checked;
  abrir.href = configuracao.seguindo ? "https://www.instagram.com/?variant=following" : "https://www.instagram.com/";
  if (estiloInstagram === undefined) return;
  const codigo = `(${aplicarFiltros.toString()})(${JSON.stringify(configuracao)},${JSON.stringify(estiloInstagram)})`;
  endereco.value = `javascript:${encodeURIComponent(codigo)}`;
  favorito.href = endereco.value;
  copiar.disabled = false;
  try {
    localStorage.setItem(chave, JSON.stringify(configuracao));
  } catch {
    // O favorito continua disponível se o navegador impedir a gravação local.
  }
}

try {
  const valores = JSON.parse(localStorage.getItem(chave) ?? "{}");
  for (const nome of opcoes) {
    if (typeof valores?.[nome] === "boolean") formulario.elements[nome].checked = valores[nome];
  }
} catch {
  // Mantém as opções padrão quando o armazenamento não está disponível.
}

formulario.addEventListener("change", () => {
  atualizarFavorito();
  if (estiloInstagram !== undefined) estado.textContent = "Favorito atualizado. Salve-o novamente para usar os novos filtros.";
});

favorito.addEventListener("click", (evento) => {
  evento.preventDefault();
  estado.textContent = "Arraste o botão até a barra de favoritos. Depois, clique no favorito dentro do Instagram.";
});

copiar.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(endereco.value);
    estado.textContent = "Endereço copiado.";
  } catch {
    endereco.focus();
    endereco.select();
    estado.textContent = "Endereço selecionado. Use o comando de copiar do navegador.";
  }
});

atualizarFavorito();
fetch("./instagram.css").then((resposta) => {
  if (!resposta.ok) throw new Error("Estilos indisponíveis");
  return resposta.text();
}).then((estilo) => {
  estiloInstagram = estilo;
  atualizarFavorito();
}).catch(() => {
  estado.textContent = "O favorito não carregou. Recarregue esta página para tentar novamente.";
});
