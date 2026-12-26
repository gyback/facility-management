#!/usr/bin/env bash
# Checks what prepare.sh writes, and that both hosts send the same Content Security Policy.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
build=$(mktemp -d)
trap 'rm -rf "$build"' EXIT

expect() {
    if [[ "$2" != "$3" ]]; then
        printf '%s: expected "%s", got "%s"\n' "$1" "$3" "$2" >&2
        exit 1
    fi
}

expect "Run without settings" "$("$here/prepare.sh" "$build" 2>&1 || true)" "WEB_API_BASE_URL is required."

WEB_API_BASE_URL=https://api.example.com/v1 \
    WEB_OIDC_AUTHORITY=https://login.example.com/tenant/v2.0 \
    WEB_OIDC_CLIENT_ID=web \
    WEB_OIDC_SCOPES="openid profile" \
    "$here/prepare.sh" "$build"

expect "API base URL" "$(jq -r .apiBaseUrl "$build/config.json")" "https://api.example.com/v1"
expect "OIDC authority" "$(jq -r .oidc.authority "$build/config.json")" "https://login.example.com/tenant/v2.0"
expect "OIDC scopes" "$(jq -r .oidc.scopes "$build/config.json")" "openid profile"

nginx_policy=$(sed -n 's/.*Content-Security-Policy "\(.*\)" always;/\1/p' "$here/../nginx/templates/default.conf.template" |
    WEB_API_ORIGIN=https://api.example.com WEB_OIDC_ORIGIN=https://login.example.com envsubst)
expect "Content Security Policy" \
    "$(jq -r '.globalHeaders["Content-Security-Policy"]' "$build/staticwebapp.config.json")" "$nginx_policy"

echo "The Static Web Apps files are right."
