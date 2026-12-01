FROM node:22-bookworm-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends gosu && rm -rf /var/lib/apt/lists/*
COPY package*.json ./
RUN npm install --omit=dev
COPY src ./src
COPY scripts/docker-entrypoint.sh /usr/local/bin/start-api
RUN chmod 755 /usr/local/bin/start-api
ENV NODE_ENV=production PORT=3000 STORAGE_DIR=/data
RUN mkdir -p /data && chown node:node /data
EXPOSE 3000
ENTRYPOINT ["/usr/local/bin/start-api"]
CMD ["node","src/server.js"]
