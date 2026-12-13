# Build context is the repository root (see compose.yaml), so the workspace
# lockfile is available.
FROM node:24-alpine AS build
RUN corepack enable
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/webgpu/package.json packages/webgpu/
COPY apps/web/package.json apps/web/
# `web...` is the web app and the workspace packages it depends on, which build first.
RUN pnpm install --frozen-lockfile --filter web...
COPY packages/webgpu/ packages/webgpu/
COPY apps/web/ apps/web/
RUN pnpm --filter web... build

# Every web dependency is a devDependency, so the build is self-contained.
FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /repo/apps/web/package.json ./
COPY --from=build /repo/apps/web/build ./build
USER node
EXPOSE 3000
CMD ["node", "build"]
