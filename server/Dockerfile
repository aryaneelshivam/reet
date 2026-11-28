# The companion server (Claude replies, natural voice). Runs without keys: those features then
# report "key not set" and the app uses its built-in alternatives.
FROM node:22-bookworm-slim
WORKDIR /srv
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY tsconfig.json ./
COPY src ./src
ENV PORT=8787
EXPOSE 8787
# tsx is a regular dependency, so nothing is downloaded at start-up
CMD ["node", "--import", "tsx", "src/index.ts"]
