FROM node:24-alpine AS build
WORKDIR /app
COPY . .
RUN npm ci --ignore-scripts
RUN npm run build:demo -w packages/client
RUN npm run build -w packages/server

FROM node:24-alpine
WORKDIR /app
COPY --from=build /app/packages/client/dist/demo packages/client/dist/demo
# The bundle holds every package the server uses, so the image needs no node_modules.
COPY --from=build /app/packages/server/dist/bundle packages/server/dist/bundle
# Meets TR-106-1. This form starts no shell, which would be the container's first process and wouldn't
# pass on the signal Docker stops a container with.
CMD ["node", "packages/server/dist/bundle/main.mjs"]
