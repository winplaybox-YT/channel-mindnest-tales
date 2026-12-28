# Notes for AI agents

- Public repo: never commit private engine code, tokens, `node_modules/`, or `public/fonts/`, `public/sfx/`, `public/audio/` copied/generated from private packages. `public/mindnest-v2/` contains MindNest's own generated art, OFL fonts, and music box loop.
- Never change what a published post renders or says: `tests/parity.test.ts` must keep passing for all 11 languages (`mindnest-hi`, `mindnest-es`, `mindnest-ar`, `mindnest-de`, `mindnest-ja`, `mindnest-ko`, `mindnest-fil`, `mindnest-vi`, `mindnest-en`, `mindnest-pt`, `mindnest-fr`).
- `mindnest-en`, `mindnest-pt`, and `mindnest-fr` are disabled (`startDate: "2099-01-01"`). Keep them disabled unless the owner explicitly re-enables them.
- Preserve episode-specific casts and cast validation (`tests/cast.test.ts`, `tests/art-parity.test.ts`): every animal drawn in a page must be declared in that fable's cast; Chintu keeps his red scarf (`#F0533F`); new characters never inherit Chintu's red scarf.
- The daily episode generator remains in `Winplaybox/Remotion` for now; this repo only renders and publishes existing fables.
- Workflows that use secrets run only on `schedule`/`workflow_dispatch` (ecosystem-hub audit).
- Upload code is present but defaults to `PUBLISH_MODE=dry`. Enable `PUBLISH_MODE=live` only after seven consecutive shadow passes; roll back by setting `PUBLISH_MODE=dry`.
- Never push to `main`; open a PR.
- Checks: `npm ci && npm run private && npm run check && ./scripts/golden.sh`.
