#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if [[ "$(uname -s)" != "Darwin" ]]; then
  echo "This installer must run on macOS." >&2
  exit 1
fi

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js 20 or newer is required." >&2
  exit 1
fi

ARCH="$(uname -m)"
case "$ARCH" in
  arm64) PACK_SCRIPT="pack:mac:arm64" ;;
  x86_64) PACK_SCRIPT="pack:mac:x64" ;;
  *)
    echo "Unsupported Mac architecture: $ARCH" >&2
    exit 1
    ;;
esac

echo "[1/5] Installing dependencies..."
npm ci

echo "[2/5] Building PigBoyPet for $ARCH..."
npm run "$PACK_SCRIPT"

SOURCE_APP="$ROOT/dist/PigBoyPet-darwin-$ARCH/PigBoyPet.app"
DEST_DIR="$HOME/Applications"
DEST_APP="$DEST_DIR/PigBoyPet.app"

if [[ ! -d "$SOURCE_APP" ]]; then
  echo "Build output was not found: $SOURCE_APP" >&2
  exit 1
fi

echo "[3/5] Installing to $DEST_APP..."
mkdir -p "$DEST_DIR"
pkill -x PigBoyPet >/dev/null 2>&1 || true
rm -rf "$DEST_APP"
ditto "$SOURCE_APP" "$DEST_APP"

echo "[4/5] Applying a local ad-hoc signature..."
codesign --force --deep --sign - "$DEST_APP"

echo "[5/5] Opening PigBoyPet..."
open "$DEST_APP"

cat <<'EOF'

PigBoyPet is installed.

If keyboard or mouse feedback does not work:
1. Open System Settings > Privacy & Security > Accessibility and enable PigBoyPet.
2. Open System Settings > Privacy & Security > Input Monitoring and enable PigBoyPet.
3. Quit PigBoyPet and open it again from ~/Applications/PigBoyPet.app.

This build is locally generated and is not Developer ID signed or notarized.
Do not send GitHub passwords, recovery codes, or verification codes to an AI assistant.
EOF

open "x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility" >/dev/null 2>&1 || true
open "x-apple.systempreferences:com.apple.preference.security?Privacy_ListenEvent" >/dev/null 2>&1 || true
