#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
mkdir "$1"
cp .nojekyll LICENSE index.html site.css engine.mjs app.mjs records.mjs draw.mjs helens.json "$1/"
