FROM node:22-bookworm-slim AS build
RUN apt-get update -y && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
WORKDIR /app

COPY package.json package-lock.json ./
COPY packages/db/package.json packages/db/
COPY backend/package.json backend/
COPY worker/package.json worker/
RUN npm ci

COPY tsconfig.base.json ./
COPY packages/db packages/db
COPY backend backend
COPY worker worker
COPY entrypoint.sh ./

RUN npm run build && chmod +x entrypoint.sh

FROM node:22-bookworm-slim AS runtime
RUN apt-get update -y && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NODE_ENV=production

COPY --from=build /app/package.json /app/package-lock.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/packages/db/package.json ./packages/db/
COPY --from=build /app/packages/db/prisma ./packages/db/prisma
COPY --from=build /app/packages/db/dist ./packages/db/dist
COPY --from=build /app/packages/db/seed ./packages/db/seed
COPY --from=build /app/backend/package.json ./backend/
COPY --from=build /app/backend/dist ./backend/dist
COPY --from=build /app/worker/package.json ./worker/
COPY --from=build /app/worker/dist ./worker/dist
COPY --from=build /app/entrypoint.sh ./entrypoint.sh

EXPOSE 4000
CMD ["bash", "./entrypoint.sh"]
