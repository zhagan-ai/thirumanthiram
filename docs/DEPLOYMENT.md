# Build, Preview & GitHub Pages Deployment

## Local Production Preview

```bash
npm run build
npx --yes serve@latest out
```

Verify subpath portability (simulates GitHub Pages project site `/thirumanthiram`):

```bash
# PowerShell
$env:NEXT_PUBLIC_BASE_PATH='/thirumanthiram'; npm.cmd run build

# Bash / macOS / Linux
NEXT_PUBLIC_BASE_PATH=/thirumanthiram npm run build
```

Reset `NEXT_PUBLIC_BASE_PATH` to empty (`""`) before building for root `/`.

## GitHub Pages CI/CD (`.github/workflows/deploy.yml`)

1. Open repository **Settings → Pages → Build and deployment**.
2. Set **Source** to **GitHub Actions**.
3. Push to `main` (or trigger **Actions → Deploy Thirumanthiram Reader to GitHub Pages → Run workflow**).

Workflow stages:
- `actions/checkout@v4`
- `actions/setup-node@v4` (Node `20`, npm cache)
- `actions/configure-pages@v5` (automatically emits `base_path`: `""` for `<user>.github.io`, `/<repo>` for project repos)
- `npm ci`
- `npm run parse:data` & `npm test`
- `npm run build` with `NEXT_PUBLIC_BASE_PATH: ${{ steps.pages.outputs.base_path }}`
- `actions/upload-pages-artifact@v3` targeting `./out`
- `actions/deploy-pages@v4`

`public/.nojekyll` is copied into `./out/.nojekyll` so GitHub Pages serves `_next/` assets without Jekyll filtering.

## Next.js Static Export Config (`next.config.ts`)

- `output: 'export'`
- `trailingSlash: true`
- `images: { unoptimized: true }`
- `poweredByHeader: false`
- `reactStrictMode: true`
- `basePath: process.env.NEXT_PUBLIC_BASE_PATH || ''`
- `compiler: { removeConsole: process.env.NODE_ENV === 'production' ? { exclude: ['error'] } : false }`
- `experimental: { optimizePackageImports: ['lucide-react'] }`

## Troubleshooting

| Issue | Resolution |
|-------|------------|
| Windows PowerShell blocks `npm.ps1` | Use `npm.cmd` (e.g., `npm.cmd run build`, `npm.cmd run verify`). |
| Checksum mismatch after clone on Windows | Ensure `.gitattributes` is committed and run `git add --renormalize .` or `git checkout -- data/` so files stay LF-encoded. |
| Compiler skips rebuild when debugging script changes | Run `node scripts/build-thirumanthiram-json.mjs --force` or delete `.cache/tm-build.json`. |
| Automated browser QA reports `DevToolsActivePort` missing | Open Chrome, navigate to `chrome://inspect/#remote-debugging`, enable remote debugging, and retry. |
| `ta-IN` read-aloud reports no Tamil voice installed | Install a Tamil TTS voice in OS language settings. The reader gracefully degrades with a dismissible alert. |
| `404` on `/data/chunks/chunk-*.json` under GitHub Pages | Confirm workflow passed `NEXT_PUBLIC_BASE_PATH` matching the repository subpath and `public/.nojekyll` exists in `./out`. |
