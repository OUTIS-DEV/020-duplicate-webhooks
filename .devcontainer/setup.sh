#!/usr/bin/env bash
# One-time setup for Codespaces / Dev Containers: dependencies, env file, seeded shop.
set -euo pipefail
npm ci
[ -f .env ] || cp .env.example .env
npm run db:setup
echo "Ready. Start the API with: npm run api   then replay the payments with: npm run mockpay"
echo "Run the checks with: npm test"
