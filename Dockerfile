FROM node:24-alpine AS build
WORKDIR /app
COPY . .
RUN npm ci --ignore-scripts
RUN npm run build:demo -w packages/client

# While the game has no server (AD-13), the image serves the demo, so that each merge still puts up
# something to try.
FROM caddy:2-alpine
COPY --from=build /app/packages/client/dist/demo /srv
# Caddy opens index.html for an address with no path.
RUN mv /srv/demo.html /srv/index.html
# Meets TR-106-1. Without exec, the shell would be the container's first process, and wouldn't pass
# on the signal Docker stops a container with.
CMD ["sh", "-c", "exec caddy file-server --root /srv --listen \":$PORT\""]
