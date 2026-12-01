# PairUp — front-end

Interface web do PairUp, app de relacionamento para a comunidade universitária: login (e-mail e
senha ou Google), cadastro do perfil, deck de perfis com curtir/passar, matches com contatos e
edição do perfil. Todos os dados vêm da API do repositório `Tinder_ufs` (contrato em
`Tinder_ufs/docs/API.md`).

| Documento | Conteúdo |
|---|---|
| [`docs/ARQUITETURA.md`](docs/ARQUITETURA.md) | Pastas, camada de API, autenticação e segurança |
| [`docs/ROTAS.md`](docs/ROTAS.md) | Cada página: o que faz, se exige login e quais endpoints chama |
| `../SISTEMA_PAIRUP.md`, `../PIPELINE.md`, `../COMMITS.md` | Visão do sistema, pipeline/deploy e commits (fora deste repositório) |

## Stack

| Camada | Tecnologia | Versão (`package.json`) |
|---|---|---|
| Framework | SvelteKit | ^2.50 |
| UI | Svelte | ^5.51 |
| Linguagem | TypeScript | ^5.9 |
| Build / dev server | Vite | ^7.3 |
| Estilo | Tailwind CSS (`@tailwindcss/vite`, plugins `forms` e `typography`) + CSS por componente | ^4.1 |
| Componentes | Componentes próprios em `src/lib/components/ui`; Skeleton (`@skeletonlabs/skeleton` ^4.12) está instalado, mas não é importado no código atual | — |
| Qualidade | svelte-check, ESLint 9, Prettier 3 | — |
| Deploy | `@sveltejs/adapter-auto` (detecta a Vercel) + `vercel.json` | ^7.0 |
| Fonte | Plus Jakarta Sans (Google Fonts) | — |

Não há testes automatizados (nem Vitest nem Playwright).

## Como rodar

Pré-requisitos: Node.js e o back rodando (padrão `http://localhost:8080`).

```bash
cp .env.example .env     # VITE_API_BASE=http://localhost:8080
npm install
npm run dev              # http://localhost:5173
```

No back, a origem do front precisa estar em `CORS_ALLOWED_ORIGINS` (o padrão inclui
`http://localhost:5173`) e `FRONTEND_URL` precisa apontar para ela para o login Google voltar
ao lugar certo.

## Variáveis

| Variável | Uso |
|---|---|
| `VITE_API_BASE` | URL do back, sem barra final. Lida em tempo de build: vira a base de todas as chamadas (`api.ts`) e a origem liberada no CSP (`svelte.config.js`). **O `npm run build` falha sem ela** (plugin `exigir-url-da-api` em `vite.config.ts`). Em produção, use HTTPS |
| `VITE_API_URL` | Nome antigo, aceito como alternativa a `VITE_API_BASE` |

Na Vercel, defina `VITE_API_BASE` nas variáveis do projeto (é lida no build; mudar exige novo
deploy).

## Scripts npm

| Script | O que faz |
|---|---|
| `npm run dev` | Servidor de desenvolvimento (Vite) |
| `npm run build` | Build de produção (exige `VITE_API_BASE`) |
| `npm run preview` | Serve o build localmente |
| `npm run check` | `svelte-kit sync` + `svelte-check` (tipos e avisos de acessibilidade) |
| `npm run check:watch` | O mesmo, em modo watch |
| `npm run lint` | `prettier --check .` + `eslint .` |
| `npm run format` | `prettier --write .` |
| `npm run prepare` | `svelte-kit sync` (roda no `npm install`) |

## Convenções

- **Só `src/lib/services/api.ts` faz HTTP.** Páginas chamam a API; componentes recebem dados por
  props e avisam por callbacks. Exceções: `FotosUploader` (remove foto no servidor) e
  `SocialLogin` (inicia o login Google).
- **Mudou um DTO no back?** Atualize `src/lib/services/types.ts`: nada gera esse arquivo.
- Cores pelos tokens de `src/routes/layout.css` (`var(--primary)` etc.); campos de formulário por
  `ui/InputField`, `ui/SelectField` e `ui/TextareaField`; ícones em `ui/icons.ts` via
  `<Icon name="..." />`.
