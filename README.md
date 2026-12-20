# Domus

An open-source courtyard house for the Caribbean. Andrew Malone designed the house and wrote the 2016 essay and 2025 Good Ancestor article. Good Ancestor Foundation funded the project through a grant. Cameron Colby Thomson built Iconic CAD v2 and created the digital models of Domus, website, walkthrough and AI-assisted architectural illustrations.

## Explore

Serve this directory over HTTP, for example with `python3 -m http.server 8000`. Start at [the house](index.html), [the design workshop](design/index.html), [the archive](versions/index.html), [site preparation](site-prep/index.html), or [the editor](building.html). No application server or model-provider account is required. The workshop returns previews locally. It sends no requests to an LLM. The team page embeds the foundation’s existing Google Form. Public history uses read-only GitHub requests and keeps the original milestones available offline.

## Project boundaries

GoodAncestor/domus owns the design, source data, illustrations, studies, published variants and site. Its current static editor includes a compatible snapshot of the Iconic CAD building tools. Preserve compatibility with the upstream software. Design submissions belong here alone. Other houses and OSE projects should maintain their own repositories.

The canonical model is [model/domus.json](model/domus.json). The three-opening study is Andrew’s proposed revision. It remains separate pending a design decision. The archived import commit in brief.js records the original provenance. All new work starts from the current revision of this repository. [Earlier history](history/source.json) and [model notes](docs/domus.md) describe the reconstruction. Keep private source drawings, underlays and quotes out of public files.

## Assistant and maintainer workflow

Follow the contribution instructions in [brief.js](brief.js). Ask the designer which plan to change. Prepare a private preview. Confirm their exact public submission and credit before using authorized project tools. If access is unavailable, provide a portable design for review. Never ask the designer for credentials or merge on their behalf.

- For a new variation run `node scripts/register.mjs <slug> <downloaded-file>` on a working branch. Review the model for private data first. The command checks the geometry and parent history, writes the model and registers the design. Translate the second name and caption in versions/catalog.json. For a subsequent revision keep its path and preserve every earlier record.
- For changes to the reference house, record Andrew’s decision, update the model and dependent studies, regenerate the FreeCAD and IFC exports and preserve earlier design IDs. Keep the archive’s earlier geometry available. See the model notes.
- Run `node scripts/sync_domus.mjs` followed by `npm test` with Node 22 or newer. No dependencies to install. Review the plan, walk, costs and export. Provide the change summary, parent, before and after, credits, and actual test results in a pull request to GoodAncestor/domus. Use a fork if needed. The team reviews publication separately.

## Hosting

Serve the repository root locally or run `npm run stage` and serve `dist/` to test the production path at `/domus/`. The staging script replaces only its generated site. It also writes `dist/_headers` with `nosniff`, a referrer policy and a report-only Content-Security-Policy for `/domus/*`; the CSP is not enforcing yet. Move an older unmarked build aside first.

Production deploys automatically: Cloudflare Workers Builds is connected to `GoodAncestor/domus` (since 2026-12-20), so every push to `main` runs the tests and deploys. Staff saves from the editor reach the site the same way. For reference, the build was configured with the Worker name `goodancestor-domus`, production branch `main`, repository root, `NODE_VERSION=22` and deploy command `npx wrangler deploy`. Leave the dashboard build command blank. The Wrangler build already runs the tests and stages the public assets. Use Node 22 or newer. No application credentials belong in this repository.

Confirm that the two routes in wrangler.toml are available on the proxied host before deploying. The routes cover only `/domus` and `/domus/*`. The Iconic CAD homepage and all other paths keep their existing origin. Verify the house, `/domus/site-prep/`, `/domus/design/`, and a legacy link such as `/domus/?v=11#revision`. For rollback remove only the two new route bindings to return traffic to the previous handler.

## Credits and licenses

Two licences cover this repository.

- **The house: [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)** ([LICENSE-CONTENT.txt](LICENSE-CONTENT.txt)), © Andrew Malone and Good Ancestor Foundation. This covers the Domus design, the model data (`model/`, `versions/`, `history/`, `Domus.FCStd`, `Domus.ifc`), the drawings and illustrations, and the written text of the pages and docs. Anyone may build, adapt and use the design commercially. Credit Andrew Malone and Good Ancestor Foundation, and share published adaptations under the same licence.
- **The software: [AGPL-3.0](LICENSE).** This covers the JavaScript, CSS and scripts, including the snapshot of the Iconic CAD building tools. See [AUTHORS.md](AUTHORS.md) for the original Iconic CAD software credits.

Three.js is MIT ([THREE-LICENSE.txt](THREE-LICENSE.txt)). JSZip retains its bundled notices. The original drawings are excluded. Contributions are accepted under the licence of the files they change.
