# ─── Build ────────────────────────────────────────────────────────────────────
FROM node:20-alpine AS build
WORKDIR /app

# URL do backend. O Vite grava o valor no bundle durante o build (import.meta.env),
# então ele precisa ser passado aqui, não só na hora de rodar o container:
#   docker build --build-arg VITE_API_BASE=https://api.seudominio.com -t pairup-front .
ARG VITE_API_BASE=http://localhost:8080
ENV VITE_API_BASE=$VITE_API_BASE

COPY package.json package-lock.json .npmrc ./
RUN npm ci

COPY . .
RUN npm run build

# ─── Runtime ──────────────────────────────────────────────────────────────────
FROM node:20-alpine
WORKDIR /app

ENV NODE_ENV=production \
    PORT=3000 \
    HOST=0.0.0.0

# O adapter-node empacota tudo em build/; todas as dependências do projeto são de
# desenvolvimento, então não é preciso instalar node_modules no runtime.
COPY --from=build --chown=node:node /app/build ./build
COPY --from=build --chown=node:node /app/package.json ./package.json

# Usuário sem privilégios (já existe na imagem oficial do Node)
USER node

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/ >/dev/null || exit 1

# exec form: o node é o PID 1 e recebe o SIGTERM do docker stop
CMD ["node", "build"]
