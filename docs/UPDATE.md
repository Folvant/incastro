# Update Incastro 1.1.2

Domain: https://incastro.site

This release fixes the public HTTP server failing to start under PM2. The public process now uses `src/start-public.js`, which starts both when executed by Node and when imported by PM2's fork container. The existing hero, features, domain and local workspace remain unchanged.

## Update an existing installation

Keep the reusable updater from the initial release at `/project/incastro/update-incastro.sh`. Upload `INCASTRO-v1.1.2-VPS.zip` into `/project/incastro/` using your normal server user. Then run:

```bash
bash /project/incastro/update-incastro.sh /project/incastro/INCASTRO-v1.1.2-VPS.zip
```

The updater validates the release, installs dependencies, builds, runs checks, backs up the previous app and restarts only PM2 process `incastro`. Application directory: `/project/incastro/incastro-mvp`. Public internal port: 3159. The local coding board remains private at localhost:41863.

No new environment variables, database migration, payment contract changes or wallet transaction are required. Reuse the existing updater; keep its executable-permission correction before `npm run check`. Keep `.env`, local workspace state and existing escrow addresses. No secrets belong in this archive.

```bash
curl -fsS http://127.0.0.1:3159/healthz
curl -fsS http://127.0.0.1:3159/api/build
curl -fsS https://incastro.site/api/build
pm2 logs incastro --lines 60
```

`/api/build` must report project `incastro` and version `1.1.2`. Check the homepage, all four feature chapters and both scroll directions in your browser after updating.

## First installation

If the app has never been installed, use the original reusable updater and follow `docs/VPS.md` inside the release. This archive does not deploy itself, configure DNS, or add a public coding-board proxy.

## Recovery and verification limits

On update failure the updater attempts to restore the prior app and PM2 process. Shared configuration, data and uploads are preserved. This release needs no schema migration; blockchain transactions from any release cannot be rolled back by replacing software. The actual VPS/PM2 rollback has not been exercised in this workspace.

The cloud browser verified desktop software-rendered hero, centered feature layout, scrolling through chapters and chapter navigation. Its WebGL context is disabled, so GPU rendering and performance on users' devices still need verification. Mobile and reduced-motion layouts are implemented but were not exercised in browser. The complete 31.9-second public reference clip was inspected, including the isolated particle sequence at 18–20 seconds. The procedural surface matches the observed square lattice and radial movement; the original animation source is unavailable, so it is not a frame-exact copy.

Production agent authentication, live ticket actions, mainnet escrow payments and DNS/HTTPS remain outside this visual release's verification.


The failure was reproduced using the actual PM2 7.1.4 ProcessContainerFork loader. The corrected entry point was checked through that same loader and through Node directly. The full PM2 daemon could not run in the workspace because Unix-socket access is restricted; the running daemon on the target VPS must still be verified with `/api/build`.
