# Serves the build in dist/, which CI (or `pnpm build`) makes first: the same files go to Static Web
# Apps, so they are never built in here (ADR-0021). Build with web/ as the context.
FROM nginxinc/nginx-unprivileged:1.31-alpine

# The port nginx listens on. The WEB_ settings without a value here are required, see
# nginx/15-web-settings.envsh.
ENV WEB_HTTP_PORT=8080 \
    NGINX_ENVSUBST_FILTER=^WEB_

# The base image's entrypoint sources the .envsh file, then fills in the templates and writes them to
# /etc/nginx/conf.d.
COPY --chmod=755 nginx/15-web-settings.envsh /docker-entrypoint.d/
COPY nginx/templates/ /etc/nginx/templates/
COPY dist/ /usr/share/nginx/html/

EXPOSE 8080
