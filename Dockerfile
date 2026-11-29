FROM node:20-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --registry=https://registry.npmjs.org/

FROM deps AS builder
WORKDIR /app
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
ENV DATABASE_URL=postgresql://build:build@localhost:5432/build
RUN npm run build:postgres && npm prune --omit=dev

FROM node:20-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000
RUN groupadd -r ori && useradd -r -g ori ori && mkdir -p /data/uploads /data/logs /data/backups && chown -R ori:ori /data
COPY --from=builder --chown=ori:ori /app/package.json /app/next.config.ts ./
COPY --from=builder --chown=ori:ori /app/node_modules ./node_modules
COPY --from=builder --chown=ori:ori /app/.next ./.next
COPY --from=builder --chown=ori:ori /app/public ./public
COPY --from=builder --chown=ori:ori /app/prisma ./prisma
COPY --from=builder --chown=ori:ori /app/scripts ./scripts
COPY --chown=ori:ori docker-entrypoint.sh ./docker-entrypoint.sh
RUN chmod +x ./docker-entrypoint.sh
USER ori
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=45s --retries=3 CMD node -e "fetch('http://127.0.0.1:3000/api/v1/health').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"
ENTRYPOINT ["./docker-entrypoint.sh"]
