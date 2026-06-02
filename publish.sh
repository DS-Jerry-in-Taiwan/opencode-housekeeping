#!/bin/bash
# publish.sh - Publish housekeeping plugin to npm
# Usage: ./publish.sh [version]
#   version: optional (default: patch increment from package.json)

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

# Load .env if exists
if [ -f "$SCRIPT_DIR/.env" ]; then
    set -a
    source "$SCRIPT_DIR/.env"
    set +a
fi

echo "=== Publish @dse_jerry/opencode-housekeeping ==="

# Check npm login OR token
if [ -n "$NPM_TOKEN" ]; then
    echo "✓ Using NPM_TOKEN for authentication"
elif ! npm whoami > /dev/null 2>&1; then
    echo "❌ Not logged in. Run: npm login"
    exit 1
else
    echo "✓ Logged in as: $(npm whoami)"
fi

# Version bump (optional arg)
if [ -n "$1" ]; then
    VERSION="$1"
else
    # Read current version from package.json
    CURRENT=$(node -p "require('./package.json').version")
    # Split version into parts
    IFS='.' read -r MAJ MIN PATCH <<< "$CURRENT"
    PATCH=$((PATCH + 1))
    VERSION="$MAJ.$MIN.$PATCH"
fi

echo "📦 Publishing version: $VERSION"

# Update version
npm version "$VERSION" --no-git-tag-message

# Publish
echo "🚀 Publishing to npm..."
npm publish --access public

echo "✅ Published @dse_jerry/opencode-housekeeping@$VERSION"
echo "📦 View at: https://www.npmjs.com/package/@dse_jerry/opencode-housekeeping"