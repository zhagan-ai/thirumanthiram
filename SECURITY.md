# Security Policy

## Supported Versions

| Version | Supported |
|---------|-----------|
| `1.x` | Yes |

## Security Model

This web application is a **pure static export** (`output: 'export'`):
- No backend server, authentication, database, or user-submitted HTML rendering.
- All dataset JSON files are compiled ahead-of-time and validated against `data/thirumanthiram.schema.json`.
- The inline pre-hydration script in `src/app/layout.tsx` is a static constant string that reads only allowlisted enum keys (`theme`, `fontScale`, `lineSpacing`) from `localStorage`.
- `localStorage` access is isolated inside `try/catch`.

The Python pipeline (`run_pipeline.py`) enforces polite crawl delays (`min_delay >= 1.0`), strict byte decoding, and atomic writes; it accepts no untrusted web input.

## Reporting a Vulnerability

Please report security issues privately using **GitHub Security Advisories** (**Security → Advisories → Report a vulnerability**) rather than opening a public issue.

Include:
1. A concise description of the issue and affected file(s).
2. Steps to reproduce or proof-of-concept.
3. Expected impact (e.g., XSS, supply-chain dependency, CI workflow permissions).

We aim to acknowledge reports within 5 business days.
