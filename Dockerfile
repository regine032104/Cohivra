FROM rust:1.90-slim-bookworm AS engine
WORKDIR /build
COPY backend/engine/ ./
RUN --mount=type=cache,target=/usr/local/cargo/registry cargo build --locked --release

FROM composer:2 AS api
WORKDIR /build
COPY backend/api/ ./
RUN --mount=type=cache,target=/tmp/cache COMPOSER_CACHE_DIR=/tmp/cache composer install --no-dev --prefer-dist --no-interaction --no-progress --no-plugins --no-scripts --optimize-autoloader

FROM node:22-bookworm-slim AS web
WORKDIR /build
COPY package*.json ./
COPY apps/mobile/package.json apps/mobile/
COPY frontend/web/package.json frontend/web/
COPY packages/editor/package.json packages/editor/
COPY packages/shared/package.json packages/shared/
RUN --mount=type=cache,target=/root/.npm npm ci --workspace=@cohivra/web --workspace=@cohivra/editor --workspace=@cohivra/shared --include-workspace-root --no-fund --no-audit
COPY frontend/web/ frontend/web/
COPY packages/ packages/
# Both values are public and embedded in the browser bundle. Never pass a service key.
ARG VITE_SUPABASE_URL
ARG VITE_SUPABASE_PUBLISHABLE_KEY
RUN node -e "const { VITE_SUPABASE_URL:u, VITE_SUPABASE_PUBLISHABLE_KEY:k } = process.env; if (!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(u) || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(k)) throw Error('Provide a Supabase origin and publishable key');" \
    && VITE_COHIVRA_CLOUD=1 VITE_PASSWORD_LOGIN=0 npm run build:web

FROM php:8.4-apache-bookworm
ENV APP_ENV=production APP_DEBUG=false LOG_CHANNEL=stderr CACHE_STORE=array SESSION_DRIVER=array COHIVRA_ENGINE=/usr/local/bin/cohivra-engine
WORKDIR /srv/cohivra
COPY --from=engine /build/target/release/cohivra-engine /usr/local/bin/cohivra-engine
COPY --from=api /build/ ./
COPY --from=web /build/frontend/web/dist/ public/
COPY deploy/apache.conf /etc/apache2/sites-available/000-default.conf
COPY --chmod=755 deploy/start.sh /usr/local/bin/cohivra-start
RUN a2enmod rewrite headers && printf 'Listen 8080\n' > /etc/apache2/ports.conf \
    && cp "$PHP_INI_DIR/php.ini-production" "$PHP_INI_DIR/php.ini" \
    && printf 'expose_php=Off\npost_max_size=64M\nmemory_limit=512M\n' > "$PHP_INI_DIR/conf.d/cohivra.ini" \
    && mkdir -p bootstrap/cache storage/framework/views storage/framework/cache storage/framework/sessions storage/logs \
    && chown -R www-data:www-data bootstrap/cache storage /var/run/apache2 /var/lock/apache2 \
    && php -r 'require "vendor/autoload.php";' && apache2ctl configtest
ARG VITE_SUPABASE_URL
ARG VITE_SUPABASE_PUBLISHABLE_KEY
ENV SUPABASE_URL=$VITE_SUPABASE_URL SUPABASE_PUBLISHABLE_KEY=$VITE_SUPABASE_PUBLISHABLE_KEY
USER www-data
EXPOSE 8080
CMD ["cohivra-start"]
