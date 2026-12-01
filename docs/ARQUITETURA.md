# PairUp — Arquitetura do front-end

Como o front é organizado, como fala com a API e como trata sessão e segurança. Páginas em
[`ROTAS.md`](ROTAS.md); como rodar no [`README`](../README.md); contrato da API em
`Tinder_ufs/docs/API.md`.

## 1. Estrutura de pastas

```
tinder/
├── package.json, vite.config.ts, svelte.config.js, vercel.json, tsconfig.json,
│   tailwind.config.js, postcss.config.js, eslint.config.js, .prettierrc
├── .env.example                 VITE_API_BASE
├── static/robots.txt
└── src/
    ├── app.html, app.css, app.d.ts
    ├── routes/                  uma pasta por página (ver ROTAS.md)
    │   ├── +layout.svelte       layout.css (tokens + Tailwind), fonte, reset
    │   ├── (auth)/              "/": login e cadastro, com o painel da marca (+layout)
    │   ├── auth/callback/       retorno do login Google
    │   ├── onboarding/          cadastro do perfil em 4 passos
    │   ├── home/                deck de perfis
    │   ├── matches/             matches, contatos e curtidas dadas
    │   ├── profile/             editar perfil, sair, excluir conta
    │   └── termos/, privacidade/  textos legais
    └── lib/
        ├── services/
        │   ├── api.ts           ÚNICO ponto de HTTP; token; nonce do OAuth
        │   └── types.ts         espelho dos DTOs Java (contrato)
        ├── stores/authStore.ts  sessão: usuário, autenticado, login/logout/atualizarConta
        ├── components/
        │   ├── ui/              genéricos: AppHeader, HeaderButton, Button, Alert, ConfirmModal,
        │   │                    InputField, SelectField, TextareaField, Avatar, BrandLogo, Icon
        │   │                    (+ icons.ts), Section, LoadingState, EmptyState
        │   ├── login/           LoginSection, LoginForm, RegisterForm, SubmitButton, SocialLogin
        │   ├── onboarding/      StepProgress, TermosAceite
        │   ├── home/            PessoaCard, SwipeActions, FiltrosPanel, FiltrosAtivos, MatchAviso
        │   ├── matches/         MatchesTabs, MatchCard, LikeCard, ContatoLinks (+ types.ts)
        │   ├── perfil/          ProfileHero, CursoAutocomplete, GeneroInteresseFields,
        │   │                    RedesSociaisFields, TagPicker
        │   ├── FotosUploader.svelte   seleção/remoção de fotos (até 6)
        │   └── BrandPanel.svelte
        ├── utils/
        │   ├── pessoa.ts        perfilPendente, compativeis, fotosParaPessoa, inicial
        │   ├── errorUtils.ts    handleApiError, validateAge, normalizarData, validateEmail...
        │   ├── mascaras.ts      mascaraWhatsApp
        │   └── uid.ts           ids para ligar label e campo
        └── data/
            ├── perfil.ts        MAX_TAGS (5), GENEROS, INTERESSES, tipo Foto
            └── cursos.ts        lista de cursos do autocomplete
```

Não há `+page.ts`/`+layout.ts` nem `hooks`: todo carregamento acontece no navegador, em
`onMount` das páginas.

## 2. Camada de API (`lib/services/api.ts`)

```mermaid
flowchart LR
    P[Página .svelte] --> F["apiXxx()"]
    F --> RL{limite local 30/min por endpoint}
    RL -- excedeu --> E429["{error, status: 429}"]
    RL -- ok --> FE["fetch(VITE_API_BASE + endpoint), mode cors, credentials omit, Authorization: Bearer"]
    FE --> R{status}
    R -- 401 e endpoint não é /users/login nem /users/logout --> U[handleUnauthorized → authStore.logout sem revogar → /]
    R -- 204/205 --> OK204["{status}"]
    R -- outro --> J["{data} ou {error: extrairErro(body)}"]
```

- **Base:** `VITE_API_BASE` (ou `VITE_API_URL`); sem ela, `http://localhost:8080` com aviso (o
  build de produção falha antes, em `vite.config.ts`).
- **Retorno:** toda função devolve `{ data?, error?, status? }` e não lança exceção por erro HTTP.
  Falha de rede → `status: 0`.
- **Erros:** `extrairErro` lê `erro` (formato atual do back), depois `error`, `mensagem`,
  `message`; com `campos[]` (validação), junta os motivos.
- **Limite local:** 30 chamadas por endpoint por minuto, contra loops. Proteção do cliente
  apenas; o back tem rate limit por IP.
- **`buscarTodasPaginas`:** percorre um endpoint paginado até `totalPages` (pede `size=100`; o
  back reduz para 50 e o laço continua pelas páginas que ele informar). Devolve `null` se alguma
  página falhar.
- **Upload:** `apiUploadImagem` checa tipo (`image/jpeg|png|webp`) e 5 MB antes de enviar; o back
  revalida pelos bytes.
- **`resolveImageUrl`:** prefixa URLs relativas (`/api/imagens/proxy/...`) com a base da API.
  `<img>` não manda o header `Authorization`, então fotos do proxy só aparecem se o back usar
  `CF_R2_PUBLIC_URL`.

## 3. Autenticação

```mermaid
sequenceDiagram
    participant UI as Página
    participant S as authStore
    participant A as api.ts
    participant B as Back
    Note over UI,B: Login com senha
    UI->>A: apiLogin(email, senha)
    A->>B: POST /users/login
    B-->>A: {token, userId, email}
    UI->>S: login(user, token) → localStorage token + auth_user
    Note over UI,B: Logout
    UI->>S: logout()
    S->>A: apiLogout() (timeout 5 s, best-effort)
    A->>B: POST /users/logout → 204 (revoga todos os tokens)
    S->>S: clearSession() → remove token e auth_user → goto('/')
```

- **Token:** `localStorage['token']`; dados do usuário em `localStorage['auth_user']`
  (`{id, email, nome}`). `isTokenValid()` só decodifica o `exp` do JWT (sem verificar
  assinatura) para descartar token vencido na inicialização; quem valida de verdade é o back.
- **Inicialização da store:** token ausente/vencido → sessão limpa; com usuário salvo →
  autenticado; sem usuário salvo → `GET /users/me` (falha de rede mantém autenticado).
- **401 em qualquer chamada:** `onUnauthorized` → `authStore.logout(redirect, revogar=false)`:
  limpa a store sem chamar `/users/logout` (o token já não vale).
- **Logout** (`/profile` → Sair): `authStore.logout()` chama `POST /users/logout` antes de limpar;
  se falhar, limpa mesmo assim. Na exclusão de conta usa `logout(true, false)` (a conta já foi
  apagada).
- **Troca de e-mail:** `apiUpdateMe` (`PUT /users/me`) grava o `token` novo devolvido pelo back
  quando o e-mail muda (o antigo foi revogado); `authStore.atualizarConta` faz isso e atualiza
  `auth_user`. Hoje nenhuma página oferece troca de e-mail: a função está pronta para quando
  houver.
- **Login Google com nonce** (proteção contra *login CSRF*):
  1. `redirectToGoogleOAuth()` gera um nonce (`crypto.randomUUID`), grava
     `sessionStorage['oauth_pending'] = {nonce, ts}` e navega para
     `{API}/oauth2/authorization/google?nonce=<nonce>`. Sem `sessionStorage`, avisa e não inicia.
  2. O back devolve `/auth/callback#token=<jwt>&nonce=<nonce>`.
  3. O callback limpa a URL (`history.replaceState`) e chama `consumirOAuthPendente(nonce)`:
     uso único (apaga a marca sempre), formato `^[A-Za-z0-9-]{16,64}$`, validade de 10 min e
     igualdade com o guardado. Só então grava o token. `?token=` não é aceito.
  4. Erros voltam em `/?erro=` (`sem_nonce`, `conta_com_senha`, `email_nao_verificado`,
     `google_falhou`) e viram mensagem na tela de login.

## 4. Segurança

| Controle | Onde | Detalhe |
|---|---|---|
| **CSP** | `svelte.config.js` (`kit.csp`, `mode: 'auto'`) | Nonce/hash automático para os scripts do SvelteKit (header nas páginas SSR, `<meta>` nas pré-renderizadas). `default-src 'self'`; `script-src 'self'`; `style-src 'self' 'unsafe-inline' fonts.googleapis.com` (estilos dinâmicos do Svelte); `font-src 'self' fonts.gstatic.com`; `img-src 'self' data: blob: https: <origem da API>` (fotos do R2); `connect-src 'self' <origem da API>` (+ `ws:`/`wss:` no dev); `form-action 'self' <origem da API>`; `frame-ancestors 'none'`; `base-uri 'self'`; `object-src 'none'`. A origem da API vem de `VITE_API_BASE` no build |
| **Cabeçalhos na Vercel** | `vercel.json` | Em todas as rotas: `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()`, `X-Frame-Options: DENY`, `Strict-Transport-Security: max-age=63072000; includeSubDomains` |
| **Links de contato** | `components/matches/ContatoLinks.svelte` | Defesa em profundidade (o back já valida por regex): Instagram/Telegram ficam só com `[A-Za-z0-9._]` (sem `@`, até 30/32), WhatsApp só dígitos (até 13, prefixa `55` se faltar DDI); tudo passa por `encodeURIComponent` e vai em prefixo fixo (`https://instagram.com/`, `https://wa.me/`, `https://t.me/`), com `target="_blank" rel="noopener noreferrer"`. O valor nunca vira outro esquema ou caminho |
| **Sem HTML cru** | todo `src/` | Não há `{@html}` nem `innerHTML`: o Svelte escapa todo texto vindo da API |
| **Token fora da URL** | `auth/callback` | Só no fragmento; a URL é limpa antes de qualquer chamada; token não validado é removido |
| **CORS sem cookies** | `api.ts` | `credentials: 'omit'`: autenticação só pelo header |
| **Sessão expirada** | `api.ts` + `authStore` | Qualquer 401 limpa token e store e volta para `/` |

Limitações: o token em `localStorage` fica acessível a qualquer script que rode na origem (a CSP
reduz esse risco); não há refresh token (15 min); a filtragem do deck é feita no navegador.
