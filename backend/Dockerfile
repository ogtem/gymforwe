FROM node:20-bookworm-slim

ENV NODE_ENV=production

WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends python3 make g++ \
    && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY server.js add-user.js make-admin.js set-role.js delete-user.js list-users.js ./
RUN mkdir -p data

EXPOSE 3000

CMD ["node", "server.js"]
