# Knowledge Studio — Vercel setup

Knowledge Studio is a static HTML/CSS/JavaScript page served from the existing `public/` directory. It does not introduce a Next.js page or a separate frontend application.

## Managed files

The CMS catalog contains the 16 JSON reference datasets and `public/data/lal-kitab-remedies-planet-in-houses.md`. It intentionally excludes the planetary transit correction dataset and the geographic database.

## Vercel environment variable

The API uses GitHub's Contents API to read and commit edits to this repository. Configure the following variable in the Vercel project **jupiter-astro**:

- `GITHUB_TOKEN`: a fine-grained GitHub personal access token restricted to `ankit108kumar/jupiter-astro`, with **Contents: Read and write** permission.

Set it for Production, Preview, and Development as required. Do not put the token in the repository, browser JavaScript, or a chat message. After adding or rotating it, redeploy the relevant Vercel environment.

Optional overrides:
- `GITHUB_REPOSITORY` (defaults to `ankit108kumar/jupiter-astro`)
- `GITHUB_BRANCH` (defaults to `VERCEL_GIT_COMMIT_REF`, then `main`)

## Access and safety

- The Knowledge Studio link is shown only to the configured CMS administrator emails.
- The API independently verifies the Firebase ID token and administrator email; hiding the link is not the security boundary.
- JSON must parse successfully and retain the existing field structure and data types.
- Save requests use the current GitHub blob SHA to detect concurrent edits.
- Every save creates a Git commit. Revision history and restore create traceable commits; restore does not erase later history.
- API responses are marked no-store.

## Open the CMS

From the workspace page, use the **Knowledge Studio** header link after signing in with an authorized administrator account. The direct page is `/knowledge-studio.html`.
