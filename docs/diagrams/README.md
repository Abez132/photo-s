# Diagrams

Six design figures, generated from code so the report, README and slides never
drift from each other. Each figure exists in three formats:

| File | Use |
| --- | --- |
| `<name>.svg` | report, README and slide deck (crisp at any zoom) |
| `<name>.drawio` | editable source — open in [diagrams.net](https://app.diagrams.net) or the draw.io desktop app |
| `png/<name>.png` | 2× raster for Word, PowerPoint and the PDF export |

Regenerate everything with:

```bash
npm run diagrams
```

The generators live in `scripts/diagrams/`:

| Figure | Builder | What it shows |
| --- | --- | --- |
| `component-diagram` | `component.mjs` | UML component diagram: seven deployable components, four reused components, provided (ball) and required (socket) interfaces, the mediated event bus and the shared database with exclusive table ownership. |
| `workflow-1-business-process` | `workflows.mjs` | Business process (swimlane): owner publishes an album, guest opens a public page / expiring link / QR code, owner receives a notification and exports a report; administrator lane. |
| `workflow-2-component-interaction` | `interaction.mjs` | UML sequence diagram across seven lifelines: synchronous upload, asynchronous thumbnail processing, notification fan-out and thumbnail delivery, with the exact HTTP calls and queue names. |
| `workflow-3-data-flow` | `dataflow.mjs` | Data flow: sources → processing components → data stores → data products, including the synthetic dataset that feeds the Colab analysis. |
| `workflow-4-deployment-cicd` | `deployment.mjs` | CI/CD pipeline in GitHub Actions: quality → integration ∥ docker → green pipeline → `docker compose up --build`. |
| `deployment-diagram` | `deployment-uml.mjs` | UML deployment diagram: nodes, execution environment, containers, published ports, named volumes, CI runner and registry. |

## Editing in draw.io

The `.drawio` files are generated with absolute coordinates (no library
dependencies). Open one, edit the layout, and export an SVG if the change should
be reflected in the report — or change the builder in `scripts/diagrams/*.mjs`
and re-run `npm run diagrams` so the SVG, draw.io and PNG stay consistent.

## Conventions

- Blue = deployable component, teal/green = album or data store, amber = reused
  third-party component, purple = event / CI, slate = platform or infrastructure.
- Ball = provided interface, socket = required interface, dashed arrow =
  asynchronous event or optional flow.
- Every figure carries the course and project code (`SWEG5107 · P11`) in the
  bottom-right corner.
