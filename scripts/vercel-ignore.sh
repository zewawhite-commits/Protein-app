#!/usr/bin/env bash
# Vercel "Ignored Build Step" (vercel.json → ignoreCommand): exit 0 skips the build, exit 1 builds.
# This repository is connected to more than one Vercel project, and every push built all of them,
# which used up the free plan's deployment limit ("Deployment rate limited — retry in 24 hours").
# Only the project that serves the Nutivili domain builds; the others skip.
case "${VERCEL_PROJECT_PRODUCTION_URL:-}" in
  "" | *nutivili*) echo "Building for ${VERCEL_PROJECT_PRODUCTION_URL:-unknown project}"; exit 1 ;;
  *) echo "Skipping: ${VERCEL_PROJECT_PRODUCTION_URL} doesn't serve the Nutivili domain"; exit 0 ;;
esac
