#!/usr/bin/env bash
# Adds config.json and staticwebapp.config.json to a build, so it can be uploaded to Static Web Apps
# (ADR-0021). Reads the same WEB_ settings as the nginx image, with the same checks.
# Usage: prepare.sh <build folder>
set -euo pipefail

build="$1"
web="$(cd "$(dirname "$0")/.." && pwd)"

# shellcheck source=../nginx/15-web-settings.envsh
. "$web/nginx/15-web-settings.envsh"

# The names are listed so that nothing else that looks like a variable is replaced.
names='${WEB_API_BASE_URL} ${WEB_OIDC_AUTHORITY} ${WEB_OIDC_CLIENT_ID} ${WEB_OIDC_SCOPES} ${WEB_API_ORIGIN} ${WEB_OIDC_ORIGIN}'
export WEB_API_BASE_URL WEB_OIDC_AUTHORITY WEB_OIDC_CLIENT_ID WEB_OIDC_SCOPES
envsubst "$names" < "$web/nginx/templates/config.json.template" > "$build/config.json"
envsubst "$names" < "$web/static-web-apps/staticwebapp.config.json.template" > "$build/staticwebapp.config.json"
