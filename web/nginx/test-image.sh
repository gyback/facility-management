#!/usr/bin/env bash
# Starts the web image and checks what it serves. CI runs it before pushing the image.
# Usage: test-image.sh <image>
set -euo pipefail

image="$1"

container=$(docker run -d -p 127.0.0.1::8080 \
    -e WEB_API_BASE_URL=https://api.example.com/v1 \
    -e WEB_OIDC_AUTHORITY=https://login.example.com/tenant/v2.0 \
    -e WEB_OIDC_CLIENT_ID=web \
    -e WEB_OIDC_SCOPES="openid profile" \
    "$image")
trap 'docker logs "$container"; docker rm -f "$container" > /dev/null' EXIT
url="http://$(docker port "$container" 8080/tcp)"

expect() {
    if [[ "$2" != *"$3"* ]]; then
        printf '%s: expected "%s" in:\n%s\n' "$1" "$3" "$2" >&2
        exit 1
    fi
}

# A timeout, because the container keeps running if the check on its settings is broken.
expect "Start without settings" "$(timeout 20 docker run --rm "$image" 2>&1 || true)" "WEB_API_BASE_URL is required."

config=$(curl -fsS --retry 10 --retry-delay 1 --retry-all-errors "$url/config.json")
expect "API base URL" "$config" '"apiBaseUrl": "https://api.example.com/v1"'
expect "OIDC authority" "$config" '"authority": "https://login.example.com/tenant/v2.0"'

page=$(curl -fsSi "$url/some/deep/link")
expect "Fallback to index.html" "$page" '<div id="root">'
expect "Content Security Policy" "$page" "connect-src 'self' https://api.example.com https://login.example.com;"
expect "Cache rule for index.html" "$page" "Cache-Control: no-cache"

script=$(grep -o '/assets/[^"]*\.js' <<< "$page" | head -n 1)
expect "Cache rule for assets" "$(curl -fsSI "$url$script")" "immutable"
expect "Missing asset" "$(curl -sSI "$url/assets/missing.js")" " 404 "

echo "The image works."
