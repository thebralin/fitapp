#!/usr/bin/env sh
# Скачивает базу упражнений free-exercise-db (public domain) в public/exercise-db.
set -e
TMP="$(mktemp -d)"
git clone --depth 1 https://github.com/yuhonas/free-exercise-db.git "$TMP/fedb"
mkdir -p public/exercise-db
cp "$TMP/fedb/dist/exercises.json" public/exercise-db/
cp "$TMP/fedb/LICENSE.md" public/exercise-db/LICENSE.md
rm -rf public/exercise-db/img
cp -r "$TMP/fedb/exercises" public/exercise-db/img
rm -f public/exercise-db/img/*.json public/exercise-db/img/*/*.json
rm -rf "$TMP"
echo "Готово: $(ls public/exercise-db/img | wc -l) упражнений с картинками"
