---
kind: security
status: living
updated: 2026-07-23
---

# Security Policy

## Supported posture

Shuttle is an authoring tool, not a hosted service. There is no server component
and no user data leaves your machine beyond what your browser/OS already does.
Treat it like any other local dev tool: keep your checkout and `node_modules`
up to date, and don't run `npm run dev` against untrusted deck content you
haven't reviewed.

## Dependency advisories

`npm audit` reports zero vulnerabilities on a clean install
(`package.json` pins `overrides` for `lodash-es` and `nanoid`, which resolves
the prior advisories). The advisories that motivated those overrides lived
entirely in the dev-only Excalidraw/mermaid dependency chain — pulled in for
the in-app drawing authoring surface — and never touched:

- shipped deck artifacts (the single-file HTML exports), or
- production app builds (`npm run build`).

Both fold under the `DEV` dependency tree only. If a future advisory appears
in that chain, prefer an `overrides` pin over accepting risk, and update this
note if the shipped-artifact/build guarantee above ever stops holding.

## Reporting a vulnerability

This is a small open-source project without a dedicated security team. If you
find a vulnerability, please open a GitHub issue (or, for anything sensitive,
contact the maintainer directly) with a clear description and repro steps.
There's no bug bounty — just a good-faith best effort to fix real issues
promptly.
