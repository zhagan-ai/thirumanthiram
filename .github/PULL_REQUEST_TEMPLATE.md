## Summary

Describe what changed and why.

## Related Issue

Closes #

## Verification Checklist

- [ ] `npm run verify` passes (`typecheck`, `lint`, `node --test`)
- [ ] `npm run build` succeeds cleanly with static export to `./out`
- [ ] `npm run test:py` passes (required if modifying `pipeline/`, `run_pipeline.py`, or `data/`)
- [ ] `data/checksums.sha256` remains intact (or intentionally regenerated with documented provenance)
- [ ] Checked across `dark`, `light`, `abyss`, and `paper` themes if UI changed
- [ ] Keyboard navigation, focus indicators, and `prefers-reduced-motion` preserved
- [ ] Relevant docs under `README.md` / `docs/` updated
