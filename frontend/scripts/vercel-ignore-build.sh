#!/bin/sh
# Vercel "Ignored Build Step" for the research-static-migration branch ONLY.
#
# This file and frontend/vercel.json exist on the migration branch, not on
# main, so the old production project keeps building main exactly as before.
# Both Vercel projects deploy from the same repository and the same frontend/
# directory, so they read the same vercel.json; this script tells them apart.
#
# Vercel semantics: exit 0 = SKIP the build, exit 1 = BUILD.
# Safe by default: unless the project is positively identified as the new
# research project, the build is skipped.
#
# Identified as the research project when EITHER:
#   - the project defines VW_RESEARCH_PROJECT=1, or
#   - its production URL (system variable) is the valueweave-new project.
#
# MUST be removed before this branch is ever merged into main, or the old
# project would skip main as well.

echo "vercel-ignore-build: ref=${VERCEL_GIT_COMMIT_REF:-?} env=${VERCEL_ENV:-?} production_url=${VERCEL_PROJECT_PRODUCTION_URL:-unset} research_flag=${VW_RESEARCH_PROJECT:-unset}"

if [ "${VW_RESEARCH_PROJECT:-}" = "1" ]; then
  echo "vercel-ignore-build: research project (flag) -> BUILD"
  exit 1
fi

case "${VERCEL_PROJECT_PRODUCTION_URL:-}" in
  valueweave-new*)
    echo "vercel-ignore-build: research project (production URL) -> BUILD"
    exit 1
    ;;
esac

echo "vercel-ignore-build: not the research project -> SKIP"
exit 0
