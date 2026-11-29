# The Tee Jam website

`index.html` is the whole site in one file. GitHub Pages serves it at the address's root, with the
game beneath it at `/play/` (see `.github/workflows/pages.yml` on `main`).

It is built by `build.py` from `template.html` and the screenshots the browser tests take. The
"Play" buttons here point at `./play/`. Fan-pack items (DECISIONS D-31) must not appear on it.
