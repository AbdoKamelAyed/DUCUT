# Stage 1: Build Vite React + TypeScript + Tailwind production assets
FROM node:22-alpine AS builder
WORKDIR /app

COPY package.json .npmrc* ./
RUN npm install --no-audit --no-fund --legacy-peer-deps

COPY . .
RUN npm run build

# Stage 2: Minimal Node.js 22 Express runtime
FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000

COPY package.json .npmrc* ./
RUN npm install --omit=dev --no-audit --no-fund --legacy-peer-deps

COPY --from=builder /app/dist ./dist
COPY server.ts ./server.ts
COPY src/engines ./src/engines
COPY src/types ./src/types
COPY src/data ./src/data

RUN mkdir -p /app/data/snapshots && chown -R node:node /app
USER node

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "server.ts"]
