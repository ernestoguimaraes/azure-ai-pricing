FROM node:22-alpine

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3000

WORKDIR /app
COPY --chown=node:node server.mjs index.html app.mjs styles.css ./

USER node
EXPOSE 3000
CMD ["node", "server.mjs"]
