#!/usr/bin/env bash
set -e

# --- Docker ---
echo "Checking if Docker is running..."
if docker info > /dev/null 2>&1; then
  echo "Docker is already running."
else
  echo "Docker is not running. Starting Docker Desktop..."
  # Windows: start Docker Desktop via its default install path
  "/c/Program Files/Docker/Docker/Docker Desktop.exe" &

  # Wait for the Docker daemon to be ready (up to 60s)
  echo "Waiting for Docker daemon..."
  elapsed=0
  while ! docker info > /dev/null 2>&1; do
    if [ $elapsed -ge 60 ]; then
      echo "ERROR: Docker did not start within 60 seconds. Please start it manually."
      exit 1
    fi
    sleep 2
    elapsed=$((elapsed + 2))
  done
  echo "Docker is ready."
fi

# --- Supabase ---
echo "Checking if Supabase is running..."

# Check for running Supabase containers directly (fast, no npx overhead)
if docker ps --format '{{.Names}}' 2>/dev/null | grep -q "supabase_db"; then
  echo "Supabase is already running."
else
  echo "Supabase is not running. Starting it..."
  npx supabase start
  echo "Supabase started."
fi

echo "Starting all dev servers (web, mobile, trigger)..."
npx concurrently --kill-others \
  --names "TURBO,TRIGGER" \
  --prefix-colors "cyan,magenta" \
  "turbo dev" \
  "npm run dev:trigger"
