/** Writes src/data/wellnessIndex.ts from the guides: npx vite-node scripts/build-wellness-index.ts */
import { writeFileSync } from 'node:fs';
import { GUIDES, indexOf } from '../api/_lib/wellness/index.js';

writeFileSync('src/data/wellnessIndex.ts', `// Made by scripts/build-wellness-index.ts. Titles only: the guides themselves are on the server.
import type { GuideInfo } from '@/lib/wellness';

export const WELLNESS: GuideInfo[] = [
${GUIDES.map((g) => `  ${JSON.stringify(indexOf(g))},`).join('\n')}
];
`);
