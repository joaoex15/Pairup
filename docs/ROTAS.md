# PairUp — Rotas do front

Cada página em `src/routes/`, o que faz, se exige login e quais endpoints do back chama (todas as
chamadas passam por `src/lib/services/api.ts`). Detalhe dos endpoints em `Tinder_ufs/docs/API.md`.

"Exige login" tem dois sentidos no código:
- **guarda explícita**: a página assina o `authStore` e, sem sessão, faz `goto('/')`;
- **guarda pela API**: a página não checa a store, mas a primeira chamada responde 401 sem token
  e o `api.ts` encerra a sessão e volta para `/`.

## Resumo

| Rota | Arquivo | Exige login | Para quê |
|---|---|---|---|
| `/` | `(auth)/+page.svelte` (+ `(auth)/+layout.svelte`) | não (logado → `/home`) | Login, cadastro, início do login Google |
| `/auth/callback` | `auth/callback/+page.svelte` | não (recebe o token) | Retorno do login Google |
| `/onboarding` | `onboarding/+page.svelte` | sim (guarda explícita) | Completar o perfil em 4 passos |
| `/home` | `home/+page.svelte` | sim (guarda explícita) | Deck de perfis: curtir, passar, filtrar por tags |
| `/matches` | `matches/+page.svelte` | sim (guarda pela API) | Matches com contatos e curtidas dadas |
| `/profile` | `profile/+page.svelte` | sim (guarda pela API) | Editar perfil e fotos, sair, excluir conta |
| `/termos` | `termos/+page.svelte` | não | Termos de uso (texto estático) |
| `/privacidade` | `privacidade/+page.svelte` | não | Política de privacidade (texto estático) |

## `/` — login e cadastro

- **Login com senha:** `POST /users/login` → `authStore.login` → `GET /pessoas/me`; vai para
  `/onboarding` se o perfil não existe (404) ou está incompleto, senão `/home`. O formulário
  aceita senha a partir de 6 caracteres (contas antigas).
- **Cadastro:** `POST /users` (senha de 8 a 72, confirmação e aceite dos termos no formulário);
  volta para o modo login com mensagem de sucesso.
- **Google** (`SocialLogin`): `redirectToGoogleOAuth()` → navega para
  `GET /oauth2/authorization/google?nonce=<nonce>` (ver ARQUITETURA §3).
- **Erros do Google:** lê `?erro=` (`sem_nonce`, `conta_com_senha`, `email_nao_verificado`,
  `google_falhou`), mostra a mensagem e limpa a query.
- Se a store já está autenticada, redireciona para `/home`.

## `/auth/callback` — retorno do Google

1. Lê `token` e `nonce` do **fragmento** (`#token=...&nonce=...`) e limpa a URL.
2. `consumirOAuthPendente(nonce)`: sem nonce igual ao gravado por esta aba (uso único, 10 min) →
   erro "Login não iniciado por este navegador ou expirado".
3. Grava o token e chama `GET /users/me` e `GET /pessoas/me`.
4. `authStore.login(...)` e, após 1,2 s, `/home` (perfil completo) ou `/onboarding`.
5. Em erro: remove o token gravado, mostra a mensagem e volta para `/` em 3 s.

Endpoints: `GET /users/me`, `GET /pessoas/me`.

## `/onboarding` — cadastro do perfil

Quatro passos: dados (nome, curso, nascimento, gênero, interesse), contatos (Instagram,
WhatsApp, Telegram), interesses (até 5 tags) e fotos (até 6, via `FotosUploader`), com aceite
obrigatório dos termos (`TermosAceite`, links para `/termos` e `/privacidade`). Valida 18 anos ou
mais no front, como o back.

- Ao abrir: sem sessão → `/`. `GET /pessoas/me`: perfil completo → `/home`; perfil mínimo do
  Google → pré-preenche e marca para usar `PUT`. Depois `GET /tags/ativas`.
- Ao enviar:
  1. `POST /pessoas` (perfil novo) ou `PUT /pessoas/me` (perfil mínimo do Google ou nova
     tentativa);
  2. `PATCH /pessoas/me/ciencia-responsabilidade` (o `PUT` não altera o aceite);
  3. `POST /api/imagens/upload` para cada foto (não reenvia as que já subiram);
  4. `goto('/home')`.

Endpoints: `GET /pessoas/me`, `GET /tags/ativas`, `POST /pessoas`, `PUT /pessoas/me`,
`PATCH /pessoas/me/ciencia-responsabilidade`, `POST /api/imagens/upload`,
`DELETE /api/imagens/{id}` (remoção no `FotosUploader`).

## `/home` — deck

- Ao abrir: sem sessão → `/`. `GET /pessoas/me` (perfil pendente → `/onboarding`). Em paralelo:
  `GET /tags/ativas` e, **todas as páginas** (`buscarTodasPaginas`), `GET /matches/meus`,
  `GET /likes/dados`, `GET /likes/recebidos`, `GET /dislikes/dados`.
- Perfis: `GET /pessoas?page=N&size=100&sort=id` sob demanda, enquanto houver menos de 5 no deck
  (o back devolve no máximo 50 por página; a paginação segue o `totalPages` informado).
- Filtro no navegador: tira a própria pessoa, quem já foi curtido, dispensado ou deu match, quem
  não é compatível (cada lado precisa ter interesse no gênero do outro; dado faltando conta como
  compatível) e, com filtro de tags, quem não tem tag em comum. Quem já curtiu a pessoa vai para o
  topo (entre os perfis já carregados).
- **Curtir:** `POST /likes?destinoId=`; com `match: true` mostra `MatchAviso` (botão para
  `/matches`). **Passar:** `POST /dislikes?destinoId=` sem esperar a resposta. As duas por
  arrastar, botões ou setas do teclado (`PessoaCard`).
- Cabeçalho: atalhos para `/matches` (com contador) e `/profile`.

## `/matches` — matches e curtidas

- `GET /pessoas/me` (sem perfil → mensagem "Complete seu cadastro" e botão para `/profile`).
- Aba **Matches:** `GET /matches/meus?page=0&size=50`; para cada match ativo,
  `GET /pessoas/{outroId}/perfil` e `GET /matches/{id}/redes-sociais`. Contatos exibidos por
  `ContatoLinks` (links sanitizados).
- Aba **Curtidas:** `GET /likes/dados?page=0&size=50` + `GET /pessoas/{destinoId}/perfil` para
  cada uma.
- **Desfazer match:** `PUT /matches/desfazer/{id}`; remove o card. É definitivo: o par não pode
  dar match de novo.
- Só a primeira página (até 50) de matches e de curtidas é exibida.

## `/profile` — perfil e conta

- Ao abrir: `GET /tags/ativas` e `GET /pessoas/me` (preenche formulário, tags e fotos).
- **Salvar:** `PUT /pessoas/me`; depois `POST /api/imagens/upload` para fotos novas e
  `GET /pessoas/me` para recarregar as fotos. Remoção de foto pelo `FotosUploader`
  (`DELETE /api/imagens/{id}`).
- **Sair** (com confirmação): `authStore.logout()` → `POST /users/logout` (revoga os tokens no
  back) → limpa a sessão → `/`.
- **Excluir conta** (com confirmação): `DELETE /pessoas/me`, depois `DELETE /users/me`, depois
  `authStore.logout(true, false)` (não chama `/users/logout`: a conta já não existe).
- Não há campo para trocar e-mail ou nome da conta (`PUT /users/me` não é chamado por nenhuma
  página).

## `/termos` e `/privacidade`

Textos estáticos, sem chamadas à API. Abertos em nova aba a partir do cadastro e do onboarding.
