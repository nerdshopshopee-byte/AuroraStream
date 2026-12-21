#!/usr/bin/env bash
# ============================================================
# AuroraStream v1.8.1 — cria a release no GitHub e sobe os assets
# Uso: GH_TOKEN='github_pat_...' bash scripts/gh-upload-1.8.1.sh
# ============================================================
set -euo pipefail

: "${GH_TOKEN:?Defina GH_TOKEN}"

REPO="nerdshopshopee-byte/AuroraStream"
DIST="/home/z/aurorastream/desktop/dist"
API="https://api.github.com"
UP="https://uploads.github.com"
TAG="v1.8.1"

AUTH=(-H "Authorization: Bearer ${GH_TOKEN}" -H "X-GitHub-Api-Version: 2022-11-28" -H "Accept: application/vnd.github+json")

echo "── [1/3] Criando release ${TAG}…"

cat > /tmp/rel-body-181.md <<'MD'
## AuroraStream v1.8.1 — seleção única e visual mais limpo

Esta versão corrige a navegação da tela principal reportada pelos usuários: **o cursor ficava perdido porque mouse e teclado podiam deixar 2 ou mais itens selecionados ao mesmo tempo**, e as **barras de rolagem horizontais** atrapalhavam a estética da página inicial.

### 🎯 Correções principais
- **Seleção única**: apenas **1 item** fica aceso na tela principal — o mouse e o teclado movem a **mesma seleção** (nunca 2+ itens simultâneos). O cursor não se perde mais.
- **Hover do menu corrigido**: ao passar o mouse nos botões do menu, o destaque agora vai direto ao botão sob o cursor (antes o cursor "pulava" para o botão errado).
- **Barras de rolagem horizontais eliminadas** da página inicial: o menu superior continua rolável (roda/toque), mas sem barra visível; overflow horizontal travado na página.
- **Foco previsível**: ao fechar overlays/player, o controle volta sempre para o conteúdo; hover/click em card devolve o controle ao conteúdo.
- Inclui todas as correções de reprodução da v1.8.0 (play corrigido, anti-buffering, proxy sem conexões órfãs).

### 📥 Downloads (instaladores de arquivo único)
| Plataforma | Arquivo |
| --- | --- |
| Windows x64 | `AuroraStream-Setup-1.8.1.exe` |
| Linux x86_64 | `AuroraStream-1.8.1-linux-x86_64.AppImage` |
| Android 8.0+ | `AuroraStream-1.8.1-android.apk` |

### 💡 Instalação
- **Windows**: execute o `.exe` (one-click — instala e abre automaticamente)
- **Linux**: `chmod +x AuroraStream-1.8.1-linux-x86_64.AppImage` e execute (requer `libfuse2`)
- **Android**: instale o `.apk` (app autônomo — fala direto ao painel, sem servidor intermediário)

> Os instaladores de desktop incluem o **ffmpeg embutido** — nada precisa ser instalado no sistema.

**Código-fonte**: https://github.com/nerdshopshopee-byte/AuroraStream/tree/v1.8.1
MD
python3 - <<'PYEOF'
import json
body = open('/tmp/rel-body-181.md').read()
json.dump({
  "tag_name": "v1.8.1",
  "target_commitish": "main",
  "name": "AuroraStream v1.8.1 — seleção única",
  "body": body,
  "draft": False,
  "prerelease": False
}, open('/tmp/rel-payload-181.json','w'))
PYEOF

REL_CODE=$(curl -sS -o /tmp/gh_rel181.json -w '%{http_code}' -X POST "${AUTH[@]}" "$API/repos/${REPO}/releases" -d @/tmp/rel-payload-181.json)
if [ "$REL_CODE" = "422" ]; then
  echo "   release já existe — obtendo a existente…"
  curl -sS "${AUTH[@]}" "$API/repos/${REPO}/releases/tags/${TAG}" > /tmp/gh_rel181.json
elif [ "$REL_CODE" != "201" ]; then
  echo "ERRO ao criar release (HTTP $REL_CODE):"; cat /tmp/gh_rel181.json | head -c 400; exit 1
fi
REL_ID=$(python3 -c "import json;print(json.load(open('/tmp/gh_rel181.json'))['id'])")
echo "   release id=${REL_ID}"

echo "── [2/3] Enviando assets (~279 MB no total)…"
upload_asset () {
  local f="$1" name mime
  name=$(basename "$f")
  case "$name" in
    *.exe)      mime="application/vnd.microsoft.portable-executable" ;;
    *.AppImage) mime="application/x-executable" ;;
    *.apk)      mime="application/vnd.android.package-archive" ;;
    *)          mime="application/octet-stream" ;;
  esac
  for attempt in 1 2 3; do
    code=$(curl -sS --max-time 580 -o /tmp/gh_asset181.json -w '%{http_code}' \
      -X POST "${AUTH[@]}" -H "Content-Type: ${mime}" \
      --data-binary "@${f}" \
      "${UP}/repos/${REPO}/releases/${REL_ID}/assets?name=${name}")
    state=$(python3 -c "import json;d=json.load(open('/tmp/gh_asset181.json'));print(d.get('state',''))" 2>/dev/null || echo "")
    if [ "$code" = "201" ] && [ "$state" = "uploaded" ]; then
      echo "   ✔ ${name}"
      return 0
    fi
    echo "   tentativa ${attempt} falhou (HTTP ${code}) — ${name}"
    sleep 5
  done
  echo "ERRO: asset ${name} não subiu" >&2
  return 1
}

upload_asset "${DIST}/AuroraStream-Setup-1.8.1.exe"
upload_asset "${DIST}/AuroraStream-1.8.1-linux-x86_64.AppImage"
upload_asset "${DIST}/AuroraStream-1.8.1-android.apk"

echo "── [3/3] Verificação final…"
curl -sS "${AUTH[@]}" "$API/repos/${REPO}/releases/${REL_ID}/assets" \
  | python3 -c "import json,sys;[print(f\"  {a['name']}  {a['size']/1048576:.1f} MB  {a['state']}  → {a['browser_download_url']}\") for a in json.load(sys.stdin)]"

echo ""
echo "✔ Concluído!"
echo "  Release: https://github.com/${REPO}/releases/tag/${TAG}"
