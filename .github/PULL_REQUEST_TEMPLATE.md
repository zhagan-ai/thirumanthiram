## Summary

Describe what changed and why.

## Related Issue

Closes #

## Verification Checklist

- [ ] `npm run verify` passes (`typecheck`, `lint`, `node --test`)
- [ ] `npm run build` succeeds cleanly with static export to `./out`
- [ ] `data/checksums.sha256` remains intact (zero unintended source JSON mutation)
- [ ] Checked across `dark`, `light`, `abyss`, and `paper` themes if UI changed
- [ ] Keyboard navigation, focus indicators, and `prefers-reduced-motion` preserved
- [ ] Relevant docs under `README.md` / `docs/` updated
