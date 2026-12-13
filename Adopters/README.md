# WoT Adopters page

A static page listing organizations and projects that use the Web of Things.
Live at https://w3c.github.io/wot-cg/adopters/, deployed by [adopters-deploy.yml](../.github/workflows/adopters-deploy.yml) when this folder changes on `main`.

## Files

- `data/`: one file per section (`industry.yaml`, `standard-development-organizations.yaml`, `open-source.yaml`, `research.yaml`) and `bindings.yaml`
- `index.html`: page structure, section titles and "?" texts
- `styles.css`: layout and styling
- `app.js`: builds the page from `data/` and handles interaction
- `labels.js`: tile labels and initials
- `meetups.js`: loads meetup details
- `vendor/js-yaml.mjs`: YAML parser ([js-yaml](https://github.com/nodeca/js-yaml), MIT)

## Adding an adopter

Adopters can ask to be listed with the [adopter issue form](https://github.com/w3c-cg/wot-cg/issues/new?template=adopter.yml) ([source](../.github/ISSUE_TEMPLATE/adopter.yml)), linked from the page footer. To list them, add an entry to the matching file in `data/`: companies go in `industry.yaml`, universities and research institutes in `research.yaml`. Every entry is shown, so only add confirmed adopters. The "last updated" date in the footer is set on deploy from the last commit that changed `data/`, and is hidden when running locally.

```yaml
- name: Example Company                     # required
  description: Maker of building automation devices   # optional, one line under the name, at most 100 characters
  solutions:                                # industry.yaml: solutions and/or contributions
    - title: Example Building Platform      # required
      description: Onboards devices from their Thing Descriptions   # optional, shown under the title
      link: https://example.com/building-platform   # optional, the title links to it
  contributions:
    - title: Example WoT library
  meetups: [12]                             # optional, WoT CG meetup numbers
  presentations:                            # optional, other public talks
    - title: Example Conference talk        # required
      date: 2026-05                         # required, month of the talk
      link: https://example.com/talk        # required
  sources:                                  # optional, other evidence, shown as "Other sources"
    - label: Example Company blog post on WoT
      link: https://example.com/blog/wot
  verified: 2026-12                         # required, month the entry was last checked
```

Each file uses its own lists. Every item in them needs a `title` and may have a `description` and a `link` to its own page (product page, repository, specification or project page):

- `industry.yaml`: `solutions` for named commercial products, services and platforms (shown as "Products and solutions"; give each one its product page as `link`), and `contributions` for work given to the WoT ecosystem, such as open-source code or specifications. When in doubt, use `solutions`.
- `standard-development-organizations.yaml`: `standards` for standards and specifications that build on WoT, and `projects` for other work, such as software.
- `research.yaml`: `projects` only for named research projects, such as EU-funded ones, with their funding and years in the description (shown as "Research projects"), and `contributions` for everything else, such as open-source software and ontologies.
- `open-source.yaml`: `projects`, and a `kind` shown as a tag in the popup: `Implementation` (runtimes and frameworks to build WoT Things and apps with), `Tool` (helps write, test, visualise or program Thing Descriptions and Things) or `Built on WoT` (a system whose core uses Thing Descriptions).

Add `meetups`, `presentations`, `sources` or any combination as evidence. Meetups and presentations are shown together as "Public presentations", newest first. Meetup titles, dates and links are read from `Meetups/<nn>/metadata.yaml` on `main`, so new meetups need no extra work here. Don't use W3C implementation reports as sources.

Each entry may have a one-line `description` of the organization or project, shown under its name in the popup instead of its kind ("Company", "Research organization" and so on). Keep it neutral, e.g. based on the organization's own press kit, and at most 100 characters.

Every entry needs `verified`, the month you last checked it. It is shown in the popup, so update it whenever you recheck an entry.

A trailing acronym in the name is used as the tile label, e.g. `Industrial Digital Twin Association (IDTA)` shows as `IDTA`.

## Adding a binding

Add an entry to `data/bindings.yaml` with its `name` and the `link` to the binding document, taken from the Publications section of the [Binding Templates README](https://github.com/w3c/wot-binding-templates#publications). Bindings are shown in file order.

```yaml
- name: MQTT
  link: https://w3c.github.io/wot-binding-templates/bindings/protocols/mqtt/index.html
```

## Checking your changes

Check your changes with `node scripts/validate-adopters-yaml.js` (run `npm ci` in `scripts/` first). The same check runs on pull requests.

To preview the page, serve this folder, e.g. `python -m http.server` in `Adopters/`, and open http://localhost:8000. Add `?embed` to see the embedded view without an iframe. Opening `index.html` directly doesn't work because the browser blocks loading `data/`.

## Embedding

When embedded in an iframe, the page shows only the sections, without its title, description and footer. It posts its height to the parent window so the iframe can fit its content:

```html
<iframe id="wot-adopters" src="https://w3c.github.io/wot-cg/adopters/"
        title="Web of Things adopters" style="width:100%; border:0; height:1500px"></iframe>
<script>
  window.addEventListener('message', (e) => {
    if (e.origin !== 'https://w3c.github.io') return;
    if (e.data && e.data.type === 'wot-adopters:height') {
      document.getElementById('wot-adopters').style.height = e.data.height + 'px';
    }
  });
</script>
```

To embed only some sections, add `?sections=` with their names, separated by commas: `industry`, `sdo`, `oss`, `research` and `bindings`. For example, `https://w3c.github.io/wot-cg/adopters/?sections=industry` shows only the companies.

Without the script, the iframe keeps its fixed height and scrolls. For mobile, keep the iframe at `width: 100%` and make sure the host page has a viewport meta tag.
