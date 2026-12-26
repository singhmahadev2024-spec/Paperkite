# Paperkite

Offline document scanner. Licensed under Apache-2.0. Progress is tracked in [PLAN.md](PLAN.md).

## Web app
    cd web
    npm install
    npm run dev      # open the printed address
    npm test         # unit tests
    npm run build    # static site in web/dist

Browser check: `npx vite preview --port 4173` in one terminal, `node e2e/flow.mjs` in another (needs Chrome).
