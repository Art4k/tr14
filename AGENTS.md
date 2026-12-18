# Working in this project

The project root contains a browser game, an authoritative Node service and its Blender generator. Preserve the six supplied reference photos in references/. They are excluded from the web build. See VEHICLE_REFERENCE.md for fleet identity, measurements and uncertainties.

- Work in metres. The bus faces local −Z, passenger doors are on +X and Y is up. Increasing route distance travels toward negative world Z.
- Treat shared/ as simulation code. The Node service owns all writes to canonical state. The browser sends intent and renders snapshots. Keep credentials outside snapshots and outside the served directory.
- Keep fictional puzzles abstract. No electrical service procedure belongs here.
- Use the existing English and Lithuanian strings together. Never insert unescaped chat or player names into markup.
- After mesh changes run BLENDER=/path/to/blender sh assets/build.sh, then recapture the daylight inspection angles and comparison. Preserve part names, units and moving pivots.
- Run npm test and npm run build. The independent-client checks use sh tests/server-run.sh node tests/browser.mjs. See README for the full trip, network and performance runs.
- Record new evidence and known deviations in PROGRESS.md, PERFORMANCE.md and KNOWN_ISSUES.md. Keep generated test sessions, build caches and Blender binaries out of source control.
