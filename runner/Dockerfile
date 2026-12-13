FROM node:22-alpine
RUN apk add --no-cache docker-cli
ENV NODE_ENV=production RUNNER_PORT=8787
WORKDIR /app
COPY server.mjs ./server.mjs
EXPOSE 8787
CMD ["node", "server.mjs"]
