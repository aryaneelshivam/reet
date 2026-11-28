# The Companion web app: built with Expo, served by nginx.
# Started by docker-compose.yml (see README → "Run it with Docker").

FROM node:22-bookworm-slim AS build
WORKDIR /app
ENV CI=1 EXPO_NO_TELEMETRY=1
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
# where the browser finds the companion server; blank = the hosted one (src/lib/config.ts)
ARG EXPO_PUBLIC_SERVER_URL=
ENV EXPO_PUBLIC_SERVER_URL=$EXPO_PUBLIC_SERVER_URL
RUN npx expo export --platform web --output-dir dist

FROM nginx:1.27-alpine
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
