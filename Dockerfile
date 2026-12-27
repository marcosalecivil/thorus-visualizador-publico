# Uma imagem para as duas máquinas do Fly: o site e a conversora. O que muda é o comando de início.
FROM node:24-alpine AS montagem
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build && rm -rf dist/modelos

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8080 HTTPS=1 DADOS=/dados UV_THREADPOOL_SIZE=8
COPY package.json package-lock.json projetos.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=montagem /app/dist ./dist
COPY servidor/entrada.mjs servidor/servidor.mjs servidor/conversor.mjs servidor/executor.mjs servidor/pacote.mjs servidor/preparar.mjs servidor/resumir.mjs servidor/preparar-prancha.mjs servidor/copiar-seguranca.mjs servidor/restaurar.mjs servidor/novo-convite.mjs servidor/lembretes.mjs servidor/alertas.mjs servidor/fonte.mjs servidor/escolha.mjs servidor/drive.mjs servidor/posicao.mjs servidor/alinhar.mjs servidor/coordenar.mjs servidor/maquina.mjs servidor/encaixar.mjs ./servidor/
COPY src/ifc-leitor.js src/leve.js src/camadas.js src/grupos.js src/coordenar.js src/titulo.js src/andar.js ./src/
EXPOSE 8080
# Começa como administrador só para receber o disco; servidor/entrada.mjs troca para o usuário comum antes de ligar o programa.
CMD ["node", "servidor/entrada.mjs"]
