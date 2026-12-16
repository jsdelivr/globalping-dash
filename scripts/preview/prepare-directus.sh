#!/bin/sh

set -eu

# Coolify uses a fresh checkout. Refuse any build path already supplied by the PR.
if [ ! -f Dockerfile ] || [ -L Dockerfile ] || [ -e .preview.Dockerfile ] || [ -L .preview.Dockerfile ]; then
  echo 'Expected a regular Dockerfile and no .preview.Dockerfile in the checkout.' >&2
  exit 1
fi
if [ -e .preview-directus ] || [ -L .preview-directus ]; then
  echo 'The checkout must not contain .preview-directus.' >&2
  exit 1
fi

compose_profiles=${COMPOSE_PROFILES-}
if [ -z "${COMPOSE_PROFILES+x}" ] && [ -f /artifacts/build-time.env ] &&
  grep -qxF -e 'COMPOSE_PROFILES=base' -e "COMPOSE_PROFILES='base'" -e 'COMPOSE_PROFILES="base"' /artifacts/build-time.env; then
  compose_profiles=base
fi
if [ "$compose_profiles" = base ]; then
  echo 'Preparing static servers for the base deployment.'
  mkdir .preview-directus
  cp scripts/preview/base.Dockerfile .preview.Dockerfile
  cp scripts/preview/base.Dockerfile .preview-directus/.preview.Dockerfile
  exit 0
fi

directus_host=${SERVICE_FQDN_DIRECTUS:-}
if [ -z "$directus_host" ]; then
  directus_host=$(sed -nE "s/^SERVICE_FQDN_DIRECTUS=('([a-z0-9.-]+)'|([a-z0-9.-]+))$/\2\3/p" /artifacts/build-time.env)
fi

case "$directus_host" in
  pr-s-*.*) label=${directus_host%%.*}; pr=${label#pr-s-} ;;
  *) echo 'Expected a seeded dashboard preview host beginning with pr-s-N.' >&2; exit 1 ;;
esac
case "$pr" in
  ''|0*|*[!0-9]*) echo 'Invalid Dashboard PR number.' >&2; exit 1 ;;
esac

repo=https://github.com/jsdelivr/globalping-dash-directus.git
if ! pr_json=$(curl --fail --silent --show-error --max-time 30 "https://api.github.com/repos/jsdelivr/globalping-dash/pulls/$pr"); then
  printf 'Could not read Dashboard PR #%s from the GitHub API.\n' "$pr" >&2
  exit 1
fi
if ! branches=$(printf '%s' "$pr_json" |
  jq -er 'select(.state == "open" and .head.repo.full_name == "jsdelivr/globalping-dash") | [.head.ref, .base.ref] | @tsv'); then
  printf 'Dashboard PR #%s must be open and come from a branch in jsdelivr/globalping-dash.\n' "$pr" >&2
  exit 1
fi
IFS="$(printf '\t')" read -r head_branch base_branch <<EOF
$branches
EOF
git check-ref-format "refs/heads/$head_branch"
git check-ref-format "refs/heads/$base_branch"

# Git patterns can match a ref suffix, so compare the full ref in the result.
refs=$(git ls-remote --heads "$repo" "refs/heads/$head_branch" "refs/heads/$base_branch" refs/heads/master)
for branch in "$head_branch" "$base_branch" master; do
  revision=$(printf '%s\n' "$refs" | awk -F '\t' -v ref="refs/heads/$branch" '$2 == ref { print $1; exit }')
  [ -z "$revision" ] || break
done
if [ -z "$revision" ]; then
  echo 'No matching, PR base, or master branch exists in globalping-dash-directus.' >&2
  exit 2
fi

git init --quiet .preview-directus
git -C .preview-directus fetch --quiet --depth 1 "$repo" "$revision"
git -C .preview-directus checkout --quiet --detach "$revision"
printf 'Directus %s at %s\n' "$branch" "$revision"

cp Dockerfile .preview.Dockerfile
cd .preview-directus
if [ ! -f Dockerfile ] || [ -L Dockerfile ] || [ -e .preview.Dockerfile ] || [ -L .preview.Dockerfile ]; then
  echo 'Expected a regular Directus Dockerfile and no .preview.Dockerfile.' >&2
  exit 1
fi

# Extend the final runtime stage in a separate build recipe.
{
  awk '
    { sub(/\r$/, ""); lines[NR] = $0 }
    toupper($1) ~ /^FROM(\\)?$/ { runtime = NR }
    END {
      if (!runtime) exit 1
      stage = lines[runtime]
      last = runtime
      while (stage ~ /\\[[:space:]]*$/ && last < NR) {
        next_line = lines[++last]
        if (next_line ~ /^[[:space:]]*(#|$)/) continue
        sub(/\\[[:space:]]*$/, "", stage)
        stage = stage next_line
      }
      sub(/[[:space:]]+[Aa][Ss][[:space:]]+[^[:space:]]+[[:space:]]*$/, "", stage)
      for (i = 1; i < runtime; i++) print lines[i]
      print stage " AS preview-runtime"
      for (i = last + 1; i <= NR; i++) print lines[i]
    }
  ' Dockerfile
  cat <<'DOCKERFILE'

FROM dependencies AS preview-dependencies
RUN pnpm --filter globalping-dash-directus deploy --prod --legacy /preview-deploy

FROM preview-runtime
COPY --from=preview-dependencies /preview-deploy/node_modules /preview/node_modules
COPY package.json /preview/
COPY snapshots /preview/snapshots
COPY seeds /preview/seeds
COPY src/extensions/migrations /preview/src/extensions/migrations
COPY src/extensions/migration-utils /preview/src/extensions/migration-utils
COPY scripts/preview/start.mjs /preview/start.mjs
DOCKERFILE
  # Coolify's SOURCE_COMMIT identifies Dash. Migrations track the Directus revision.
  printf 'CMD ["env", "SOURCE_COMMIT=%s", "node", "/preview/start.mjs"]\n' "$revision"
} > .preview.Dockerfile
