FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY tsconfig.json vite.config.ts index.html ./
COPY server/ server/
COPY shared/ shared/
COPY src/ src/
RUN npm run build && npm prune --omit=dev --no-fund --no-audit

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules/ node_modules/
COPY --from=build /app/server/ server/
COPY --from=build /app/shared/ shared/
COPY --from=build /app/dist/ dist/
# The release archive is unpacked with a private umask. Nested source directories
# retain that mode on COPY, so make only the packaged code directories traversable.
RUN find server shared -type d -exec chmod 0755 {} +
USER node
RUN node --input-type=module -e "await import('./server/customer.ts'); await import('./server/company.ts')"
CMD ["node","server/serve.ts"]
