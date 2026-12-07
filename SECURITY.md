# Security policy

Please report vulnerabilities privately through [GitHub's private vulnerability reporting](https://github.com/Prv2106/TopMovies/security/advisories/new), not in public issues. I'll reply within a week.

Supported version: the latest release.

## Never commit secrets

Keys live only in `.env`, which git ignores. If a key ever lands in a commit, revoke it at its provider first; deleting the commit is not enough once it has been pushed.
