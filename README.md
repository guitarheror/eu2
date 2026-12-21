# Claro — feed pessoal do Instagram (v0.1 experimental)

**Leia antes:** não é associado à Meta. O frontend estático não acessa diretamente o Instagram. O backend usa a biblioteca não oficial instagrapi 3.2.26. O Instagram pode bloquear sessões, exigir verificação ou mudar respostas; a integração pode deixar de funcionar. Não há garantia de que anúncios/recomendações sem metadados reconhecíveis sejam identificados. Não use se não aceitar o risco para sua conta.

## Arquivos

- `docs/`: site completo para o GitHub Pages; HTML, CSS, JS e manifesto.
- `backend/`: API Flask para Render e script local que cria uma sessão.
- `render.yaml`: configuração opcional Blueprint do Render.
- `tests/`: testes com respostas simuladas (não são publicações exibidas pelo site).
- `.gitignore`: proteção contra inclusão acidental de arquivos de sessão.

## 1. Publicar o site (GitHub Pages)

1. Descompacte o ZIP em uma pasta.
2. Crie um repositório no GitHub, por exemplo `claro-feed`. Envie os arquivos e pastas da raiz extraída (não o ZIP). Inclua `.gitignore` e `docs/.nojekyll`. **Não publique nenhuma credencial.**
3. No repositório, abra Settings → Pages. Em Build and deployment, escolha Deploy from a branch, branch `main`, pasta `/docs`, e salve.
4. O endereço será semelhante a `https://SEU-USUARIO.github.io/claro-feed/`. A origem, que será usada no Render, é só `https://SEU-USUARIO.github.io`, sem o nome do repositório e sem barra final.

## 2. Criar uma sessão do Instagram em seu próprio computador

Use Python 3.12. Execute no Windows PowerShell dentro da pasta extraída:

```powershell
cd backend
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe setup_session.py
```

Linux/macOS:

```bash
cd backend
python3.12 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python setup_session.py
```

Digite o usuário, senha e, se estiver habilitado, o código atual do autenticador 2FA. A senha não é incluída no arquivo gerado. O arquivo `backend/ig.secret.json` contém credenciais de sessão equivalentes a um acesso à conta. Não o envie ao GitHub, não compartilhe em chat, não use em máquina de terceiros. O script encerra se a conexão falhar; se receber desafio de segurança, abra o Instagram oficial e verifique a conta. Não faça tentativas repetidas. Não desative a autenticação de dois fatores. A mudança de IP entre o PC e o Render pode invalidar a sessão; não existe solução garantida.

Atenção: o acesso de uma sessão pessoal por um serviço externo depende da segurança desse serviço. O Render pode tecnicamente ter acesso ao segredo armazenado; se isso for inaceitável, execute o backend apenas em sua máquina e use localhost, em vez de publicar a integração. Em caso de suspeita, revogue a sessão nas configurações de segurança do Instagram.

## 3. Hospedar o backend no Render

Opção manual (mais fácil de verificar):

1. Crie uma conta em https://render.com/ e selecione New → Web Service.
2. Conecte o mesmo repositório GitHub. O backend tem código público, mas suas variáveis privadas não devem estar no repositório.
3. Escolha:
   - Runtime: Python
   - Root Directory: `backend`
   - Build Command: `pip install -r requirements.txt`
   - Start Command: `gunicorn --workers 1 --threads 2 --timeout 120 --bind 0.0.0.0:$PORT app:app`
   - Instance Type: Free (se disponível para sua conta; não selecione plano pago sem desejar).
   - Health Check Path: `/health`
4. Em Environment, adicione:

| Nome | Valor |
|---|---|
| PYTHON_VERSION | 3.12.10 |
| ALLOWED_ORIGIN | `https://SEU-USUARIO.github.io` (somente origem, exatamente) |
| APP_TOKEN | chave aleatória exclusiva, com pelo menos 32 caracteres |
| IG_SETTINGS_JSON | conteúdo integral de `ig.secret.json` (uma linha JSON, segredo privado) |
| ENABLE_WRITES | `false` inicialmente |

Para gerar uma chave aleatória no computador, execute `py -3.12 -c "import secrets; print(secrets.token_urlsafe(48))"` no Windows (ou `python3.12` no Linux/macOS). Guarde-a em um gerenciador de senhas. Não use a senha do Instagram como chave.

5. Deploy. Abra o endereço HTTPS do serviço com `/health` no final. Deve responder JSON com `"status":"ok","configured":true`. Esse teste **não** comprova que o Instagram aceitou a sessão.
6. Abra seu GitHub Pages → Conexão. Informe o endereço `https://SEU-SERVICO.onrender.com` e a chave APP_TOKEN. Clique Conectar. A chave fica na memória da aba: ao fechar/recarregar, será necessário informá-la de novo. O servidor não fornece o segredo do Instagram ao frontend.

Opcional: use o Blueprint `render.yaml`, que solicita as variáveis privadas. O serviço Free pode dormir após 15 minutos ociosos e demorar ~1 minuto na próxima abertura. O uso de memória e o número de seguidos afetam a latência. As condições do plano podem mudar. Consulte https://render.com/docs/free e https://render.com/docs/configure-environment-variables.

## 4. Usar no iPhone

Abra o endereço do GitHub Pages no Safari. Toque Compartilhar → Adicionar à Tela de Início. O site é responsivo e pode ser aberto sem extensões. Não armazena dados pessoais offline. A chave de acesso é solicitada novamente quando a página é recarregada.

## 5. Funcionalidades e limites reais

- Feed **autenticado experimental**: até duas páginas da timeline recente, filtradas pela lista real de contas seguidas, ordenadas por data, sem carregamento infinito. Não é uma sincronização exaustiva de todos os posts. As recomendações/anúncios com marcadores conhecidos são removidos; a API não possui contrato estável para detectar toda promoção ou recomendação. Vídeos de feed com produto explicitamente identificado são aceitos; Reels e vídeos de tipo incerto são excluídos.
- Stories: carrega a bandeja de perfis seguidos, com carrossel manual de mídias; não marca automaticamente como visto no Instagram, não oferece resposta, reações, stickers interativos ou postagem de stories.
- Perfil: pesquisa por **nome exato**, bio e até 18 publicações recentes antes dos filtros de formato. Abrir intencionalmente um perfil oculto ainda funciona.
- Filtros: preferências locais por navegador; não alteram seguidores nem sincronizam entre dispositivos. A lista de seguidos é atualizada com cache de 15 minutos.
- Imagens, vídeos e carrosséis: URLs temporárias de mídia fornecidas pelo Instagram, que podem expirar ou ser recusadas. Links abrem o app/site oficial como alternativa, onde as regras do Claro não se aplicam.
- Comentários: até 30 recentes; Direct: até 20 conversas e 30 mensagens de cada, texto, sem receber notificações em tempo real. Outros formatos são marcados como não suportados.
- Curtir/descurtir, comentar e enviar texto no Direct: **implementados experimentalmente**, desativados por padrão. Se aceita o risco adicional de ações de escrita via API não oficial, altere ENABLE_WRITES para `true` no Render e faça redeploy. O Claro não fará ações automaticamente. Comentários/mensagens pedem confirmação.
- Não inclui criação de publicações, arquivos/anexos no Direct, chamadas, notificações, stories interativos, busca sugerida, edição de perfil, seguir/deixar de seguir ou as demais funções avançadas do Instagram. Para essas funções, use o Instagram oficial.
- O site não contém conteúdo fictício de demonstração. Sem um backend e uma sessão válidos ele mostra a tela de conexão, não seu feed.
- O backend não é uma solução multiusuário nem auditada para produção. CORS restrito à origem, chave Bearer, respostas sem cache e nenhuma senha armazenada pelo site reduzem exposição, mas não eliminam riscos. Em caso de perda da APP_TOKEN, troque-a no Render e revogue sessões suspeitas. Não coloque outro site não confiável na mesma origem.

## 6. Testar sem publicar

Dentro de `backend`, após instalar dependências, testes de lógica/API:

```powershell
.\.venv\Scripts\python.exe -m unittest discover -s ../tests -v
```

Para executar a API localmente, configure temporariamente as variáveis no PowerShell (não compartilhe a tela nem o histórico):

```powershell
$env:ALLOWED_ORIGIN="http://localhost:8080"
$env:APP_TOKEN= & .\.venv\Scripts\python.exe -c "import secrets; print(secrets.token_urlsafe(48))"
$env:IG_SETTINGS_JSON=Get-Content ig.secret.json -Raw
$env:ENABLE_WRITES="false"
.\.venv\Scripts\python.exe -m flask --app app run --port 8000
```

Em outro terminal, a partir da raiz do projeto: `py -3.12 -m http.server 8080 --directory docs`. Abra `http://localhost:8080` e use como URL do servidor `http://localhost:8000`. Recupere a APP_TOKEN da variável de ambiente do primeiro terminal sem publicá-la. O servidor Flask de desenvolvimento é só para teste local.

## Diagnóstico

- 401: confira APP_TOKEN. 403: confira ALLOWED_ORIGIN, permissões de escrita e sessão.
- Render iniciando: aguarde até um minuto e faça uma nova tentativa manual.
- 503, desafio, sessão expirada ou bloqueio: pare de usar a integração, verifique o app oficial e, apenas se a conta estiver normal, crie outra sessão e substitua IG_SETTINGS_JSON. Não tente contornar restrições do Instagram.
- 502 ou formato alterado: a integração provavelmente requer revisão de código/biblioteca. Não é garantida uma correção imediata.
- Feed vazio: confirme a lista de seguidos e os filtros. A timeline limitada pode não trazer fotos de amigos nesse momento. Nenhum conteúdo é inventado.

## Referências
- https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site
- https://render.com/docs/free
- https://render.com/docs/configure-environment-variables
- https://pypi.org/project/instagrapi/3.2.26/
- https://subzeroid.github.io/instagrapi/
