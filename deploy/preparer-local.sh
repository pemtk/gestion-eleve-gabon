#!/usr/bin/env bash
# Côté éditeur : fabrique l'archive à remettre à une école (images comprises, le serveur n'a pas besoin d'Internet).
#   LICENSE_PUBLIC_KEY=… deploy/preparer-local.sh 1.0.0 [dossier de sortie]
set -Eeuo pipefail
cd "$(dirname "$0")/.."
version="${1:?Indiquez la version, par exemple 1.0.0}"
sortie="$(realpath "${2:-.}")"
: "${LICENSE_PUBLIC_KEY:?Clé publique manquante : npm run license:keys -w @sge/api -- <fichier>}"
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "Version invalide : $version" >&2; exit 1; }

nom="scovia-local-$version"
travail="$(mktemp -d)"
trap 'rm -rf "$travail"' EXIT
docker build --file apps/api/Dockerfile --tag "scovia-api:$version" \
  --build-arg "LICENSE_PUBLIC_KEY=$LICENSE_PUBLIC_KEY" --build-arg "SCOVIA_VERSION=$version" .
docker build --file apps/web/Dockerfile --tag "scovia-web:$version" .
for image in postgres:16-alpine caddy:2-alpine; do
  docker image inspect "$image" >/dev/null 2>&1 || docker pull --quiet "$image"
done
cp -R deploy/local "$travail/$nom"
echo "$version" >"$travail/$nom/VERSION"
docker save "scovia-api:$version" "scovia-web:$version" postgres:16-alpine caddy:2-alpine | gzip >"$travail/$nom/images.tar.gz"
tar -czf "$sortie/$nom.tar.gz" -C "$travail" "$nom"
echo "Archive prête : $sortie/$nom.tar.gz"
