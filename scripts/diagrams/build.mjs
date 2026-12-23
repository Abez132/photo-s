/**
 * Builds every design diagram used by the report, README and slides.
 *
 * Each module exports a builder that returns one diagram model from lib.mjs.
 * emitDiagram writes three artefacts per figure:
 *
 *   docs/diagrams/<id>.svg      vector image embedded in the report and slides
 *   docs/diagrams/<id>.drawio   editable source (diagrams.net / draw.io)
 *   docs/diagrams/png/<id>.png  2x raster for Word/PowerPoint
 *
 * Run with: npm run diagrams
 */
import { mkdirSync } from 'node:fs';
import { emitDiagram } from './lib.mjs';
import { buildComponentDiagram } from './component.mjs';
import { buildBusinessProcess } from './workflows.mjs';
import { buildComponentInteraction } from './interaction.mjs';
import { buildDataFlow } from './dataflow.mjs';
import { buildDeploymentCicd } from './deployment.mjs';
import { buildDeploymentDiagram } from './deployment-uml.mjs';

const outDir = 'docs/diagrams';
mkdirSync(outDir, { recursive: true });

const builders = [
  ['component-diagram', buildComponentDiagram],
  ['workflow-1-business-process', buildBusinessProcess],
  ['workflow-2-component-interaction', buildComponentInteraction],
  ['workflow-3-data-flow', buildDataFlow],
  ['workflow-4-deployment-cicd', buildDeploymentCicd],
  ['deployment-diagram', buildDeploymentDiagram],
];

for (const [name, build] of builders) {
  const diagram = build();
  const files = await emitDiagram(diagram, outDir);
  console.log(`${name.padEnd(34)} ${diagram.width}x${diagram.height}  ${files.map((f) => f.replace(/\\/g, '/')).join('  ')}`);
}

console.log(`\n${builders.length} diagrams written to ${outDir}/ and ${outDir}/png/`);
