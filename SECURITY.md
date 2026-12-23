# Security Policy

## Reporting a vulnerability

Please **do not** open a public issue for security vulnerabilities.

Report privately via a **GitHub security advisory** on this repository
(Security → **Report a vulnerability**).

For anything else, open a **GitHub issue**.

We will acknowledge your report, work with you on a fix, and coordinate
disclosure. Please include reproduction steps, affected version/commit, and your
environment (deployment method, browser/desktop, and whether federation or voice
is involved).

## Security testing and assurance

Automated scans run on this repository. None of them replaces a report from a
human researcher, which is why the section above exists.

- **Static analysis.** CodeQL analyses the TypeScript on every pull request,
  every push to `main` and `dev`, and weekly.
- **Dependencies.** OSV-Scanner checks the lockfile against the OSV database on
  the same schedule.
- **Container image.** Trivy scans the image before every publish and stops it
  on a fixable high or critical finding.
- **Supply chain.** Every GitHub Action is pinned to a full commit SHA, jobs run
  with per-job permissions, and published images carry a software bill of
  materials and build provenance.

Every dismissed finding carries a written reason. The policy and the register
are in
[`docs/systems/security-scanning.md`](docs/systems/security-scanning.md).

Automated scanning has known gaps: nothing scans a running instance, and there
is no fuzzing. Reports covering spaces, channels, uploads, federation, or voice
are especially welcome.

## Supported versions

The latest release receives security fixes. This repository is a modified version
of Backspace; if a problem also affects the
[original project](https://github.com/TheZwiss/backspace), please report it there
too.
