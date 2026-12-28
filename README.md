# wbowl

A retirement planner for World Bank staff that runs entirely in the browser, published at
<https://plan.nominigan.com>. Nothing you enter is sent anywhere: the optimization runs on your
own computer.

wbowl is the public, lighter version of the planning engine Nominigan Financial Group uses with
its clients. It is built on [Owl](https://github.com/mdlacasse/Owl), the open-source retirement
optimizer by Martin-D. Lacasse and contributors.

**Status:** a placeholder page while the planner is being built.

## Layout

| Path | What it is |
|---|---|
| `site/` | the published website |
| `.github/workflows/pages.yml` | publishes `site/` to GitHub Pages on every push to `main` |

## Licence

The code is free software under the GNU General Public License, version 3 or (at your option)
any later version; see [LICENSE](LICENSE).

Not covered by the GPL:

- The fonts in `site/fonts/` (Fira Sans, Libre Caslon Text) are under the SIL Open Font
  License 1.1; their licences are alongside them.
- The Nominigan name, wordmark and logo are the firm's own and are not licensed for reuse.
