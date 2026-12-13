FROM node:22-alpine
ENV NODE_ENV=production RUNNER_PORT=8787
WORKDIR /app
COPY server.mjs ./server.mjs
USER node
EXPOSE 8787
CMD ["node", "server.mjs"]
