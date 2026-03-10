#!/usr/bin/env bash
set -euo pipefail

if [ $# -eq 0 ]; then
  echo "Usage: ./setup.sh <app-name>"
  echo "Example: ./setup.sh my-cool-app"
  exit 1
fi

APP_NAME="$1"
# Convert to title case for display: my-cool-app → My Cool App
DISPLAY_NAME=$(echo "$APP_NAME" | tr '-' ' ' | awk '{for(i=1;i<=NF;i++) $i=toupper(substr($i,1,1)) tolower(substr($i,2))}1')
# First letter uppercase for logo
LOGO_LETTER=$(echo "$DISPLAY_NAME" | cut -c1)

echo "Setting up project: $DISPLAY_NAME ($APP_NAME)"
echo ""

# Detect sed in-place syntax (macOS vs Linux)
if sed --version >/dev/null 2>&1; then
  SED_INPLACE=(sed -i)
else
  SED_INPLACE=(sed -i '')
fi

# Updated paths for monorepo structure
FILES=(
  "package.json"
  "CLAUDE.md"
  "README.md"
  "apps/web/src/app/layout.tsx"
  "apps/web/src/app/(marketing)/page.tsx"
  "apps/web/src/components/app-sidebar.tsx"
  "apps/web/src/components/mobile-header.tsx"
  "apps/web/src/emails/welcome.tsx"
  "apps/web/src/emails/components/layout.tsx"
  "apps/mobile/UI_STANDARDS.md"
  "packages/shared/src/constants.ts"
  "trigger/send-email.ts"
  "supabase/config.toml"
)

for file in "${FILES[@]}"; do
  if [ -f "$file" ]; then
    # Replace display name (case-sensitive)
    "${SED_INPLACE[@]}" "s/App Template/$DISPLAY_NAME/g" "$file"
    # Replace {app-name} placeholder
    "${SED_INPLACE[@]}" "s/{app-name}/$DISPLAY_NAME/g" "$file"
    # Replace package/slug name
    "${SED_INPLACE[@]}" "s/app-template/$APP_NAME/g" "$file"
  fi
done

# Update sidebar logo letter — use awk for portability
awk -v letter="$LOGO_LETTER" '/bg-primary/{found=1; print; next} found && /^[[:space:]]*[A-Z][[:space:]]*$/{sub(/[A-Z]/, letter); found=0} {print}' "apps/web/src/components/app-sidebar.tsx" > tmp_sidebar && mv tmp_sidebar "apps/web/src/components/app-sidebar.tsx"

echo "Renamed project to: $DISPLAY_NAME"
echo ""

# Install dependencies (updates package-lock.json)
echo "Installing dependencies..."
npm install --silent
echo ""

echo "Done! Next steps:"
echo ""
echo "  1. Start Supabase:     npx supabase start"
echo "  2. Copy env templates: cp .env.example .env"
echo "                         cp apps/web/.env.example apps/web/.env.local"
echo "  3. Fill in env files with keys from 'npx supabase status'"
echo "  4. Apply migrations:   npx supabase db push"
echo "  5. Start dev servers:  npm run dev:all"
echo ""
echo "Services:"
echo "  Web App:          http://localhost:3000"
echo "  Supabase Studio:  http://localhost:54323"
echo "  Email (Inbucket): http://localhost:54324"
echo ""

# Self-destruct
rm -- "$0"
