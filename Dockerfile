# Fly.io / Docker — image de production du kit
FROM node:22-bookworm-slim

ENV NODE_ENV=production \
    PORT=8099 \
    NPM_CONFIG_UPDATE_NOTIFIER=false

WORKDIR /app

# dépendances d'abord (cache de couche)
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# le reste du kit (dist/ n'est pas nécessaire : les vues sont rendues par le serveur)
COPY . .

RUN mkdir -p data users && chown -R node:node /app
USER node

EXPOSE 8099
CMD ["npm", "start"]
