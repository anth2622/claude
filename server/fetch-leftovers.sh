#!/usr/bin/env bash
# Brings back the newest kept recordings into app/leftovers/audio, plus their edition.json when called with "edition".
set -uo pipefail
repo=${GITHUB_REPOSITORY:?}; dir=$(mktemp -d)
id=$(gh api "repos/$repo/actions/artifacts?name=leftovers-audio&per_page=20" --jq '[.artifacts[]|select(.expired|not)|select(.workflow_run.head_repository_id==.workflow_run.repository_id)][0].id // empty')
[ -n "$id" ] || { echo 'No kept recordings yet' >&2; exit 0; }
gh api "repos/$repo/actions/artifacts/$id/zip" > "$dir/a.zip" && unzip -q "$dir/a.zip" -d "$dir/a" || { echo 'Could not fetch recordings' >&2; exit 0; }
mkdir -p app/leftovers/audio
cp "$dir"/a/audio/*.mp3 app/leftovers/audio/ 2>/dev/null
[ "${1:-}" != edition ] || cp "$dir/a/edition.json" app/leftovers/
echo "Kept recordings: $(ls app/leftovers/audio | wc -l)" >&2
