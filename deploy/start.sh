#!/bin/sh
set -eu
php -r '
  $key = getenv("APP_KEY") ?: "";
  if (!str_starts_with($key, "base64:") || strlen(base64_decode(substr($key, 7), true) ?: "") !== 32) {
    fwrite(STDERR, "Set a stable APP_KEY using a base64-encoded 32-byte Laravel key.\n");
    exit(1);
  }
  if (getenv("APP_ENV") !== "production" || getenv("APP_DEBUG") !== "false" || !is_executable(getenv("COHIVRA_ENGINE"))) {
    fwrite(STDERR, "Check the production environment, debug flag and Rust engine.\n");
    exit(1);
  }
'
exec apache2-foreground
