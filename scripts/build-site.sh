#!/bin/sh
# Collects the files the app needs into _site. Used for the GitHub address and for storyvs.ca,
# so both always publish the same thing and the notes in this repository are never published.
set -eu
cd "$(dirname "$0")/.."
rm -rf _site
mkdir _site
cp -R index.html privacy.html assets manifest.webmanifest service-worker.js favicon.svg app-icon.svg _site/
# Changes whenever any published file changes. The app compares it on hosts that send no file date.
(cd _site && find . -type f | LC_ALL=C sort | xargs sha256sum | sha256sum | cut -c1-16) > /tmp/sv-version
mv /tmp/sv-version _site/version.txt
