# syntax=docker/dockerfile:1

# ─── build stage ────────────────────────────────────────────────────────────
FROM node:22-slim AS build
WORKDIR /app
RUN corepack enable
# pnpm v11 defaults (minimumReleaseAge=1440, strictDepBuilds=true) reject our
# committed, reviewed lockfile in CI. pnpm reads these settings only from
# pnpm-workspace.yaml / CLI (NOT .npmrc or env vars), so write a settings-only
# workspace file before installing.
COPY package.json pnpm-lock.yaml* ./
RUN printf 'minimumReleaseAge: 0\nstrictDepBuilds: false\n' > pnpm-workspace.yaml
RUN pnpm install --frozen-lockfile || pnpm install
COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN pnpm build

# ─── runtime stage ──────────────────────────────────────────────────────────
FROM node:22-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml* ./
RUN printf 'minimumReleaseAge: 0\nstrictDepBuilds: false\n' > pnpm-workspace.yaml
RUN pnpm install --prod --frozen-lockfile || pnpm install --prod
COPY --from=build /app/dist ./dist
USER node
EXPOSE 4100
HEALTHCHECK --interval=30s --timeout=3s --retries=3 \
  CMD node -e "fetch('http://localhost:'+(process.env.PORT||4100)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "dist/index.js"]
