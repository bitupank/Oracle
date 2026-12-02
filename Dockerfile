# PropertyGuru Oracle: the full server (static site + AI relay + shared knowledge + radar + MCP) in one small image.
# Build the site first on your computer:   node build.mjs
# Then:  docker build -t propertyguru-oracle .   and   docker compose up -d
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production ORACLE_HOST=0.0.0.0 ORACLE_PORT=4173 ORACLE_DATA_DIR=/data ORACLE_DIST=/app/dist
COPY server ./server
COPY src/assets/js/ai ./src/assets/js/ai
COPY data/radar-presets.json ./data/radar-presets.json
COPY dist ./dist
RUN mkdir -p /data && chown -R node:node /data /app
USER node
VOLUME ["/data"]
EXPOSE 4173
HEALTHCHECK --interval=30s --timeout=4s --start-period=20s CMD node -e "fetch('http://127.0.0.1:'+(process.env.ORACLE_PORT||4173)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server/index.mjs"]
