#!/bin/sh
# Rode na RAIZ do projeto:  sh migrate-to-makers.sh
# Move os dados do avatar para src/data/makers/avatar-maker/ e remove o que foi substituído.
set -e

D=src/data
M=$D/makers/avatar-maker
mkdir -p "$M"

if [ -f "$D/categories.json" ]; then mv "$D/categories.json" "$M/categories.json"; fi
if [ -f "$D/random.json" ]; then mv "$D/random.json" "$M/random.json"; fi
if [ -d "$D/assets" ]; then mv "$D/assets" "$M/assets"; fi
# o sizes.json vira o "views" do maker.json: guardado só para você conferir os valores
if [ -f "$D/sizes.json" ]; then mv "$D/sizes.json" "$M/sizes.old.json"; fi

rm -f "$D/manifest.js" src/screens/AvatarScreen.jsx

echo "Pronto. Agora:"
echo "  1) compare $M/sizes.old.json com as views de $M/maker.json (ajuste w/h/frame/fps se precisar)"
echo "  2) apague $M/sizes.old.json"
echo "  3) npm run dev"
