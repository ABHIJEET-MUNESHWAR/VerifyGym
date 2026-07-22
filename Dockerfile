# syntax=docker/dockerfile:1

# ─── build stage ────────────────────────────────────────────────────────────
FROM node:22-slim AS build
WORKDIR /app
RUN corepack enable
# Trust the committed, reviewed lockfile: disable pnpm v11's minimumReleaseAge
# supply-chain delay (default 1440m) which otherwise rejects freshly-published
# transitive deps (e.g. postcss/react via graphql-yoga's GraphiQL). trustLockfile
# skips the verification pass that re-applies the policy to committed lockfiles.
ENV NPM_CONFIG_MINIMUM_RELEASE_AGE=0 NPM_CONFIG_TRUST_LOCKFILE=true
COPY package.json pnpm-lock.yaml* ./
RUN pnpm install --frozen-lockfile || pnpm install
COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN pnpm build

# ─── runtime stage ──────────────────────────────────────────────────────────
FROM node:22-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app
RUN corepack enable
ENV NPM_CONFIG_MINIMUM_RELEASE_AGE=0 NPM_CONFIG_TRUST_LOCKFILE=true
COPY package.json pnpm-lock.yaml* ./
RUN pnpm install --prod --frozen-lockfile || pnpm install --prod
COPY --from=build /app/dist ./dist
USER node
EXPOSE 4100
HEALTHCHECK --interval=30s --timeout=3s --retries=3 \
  CMD node -e "fetch('http://localhost:'+(process.env.PORT||4100)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "dist/index.js"]
