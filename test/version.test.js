import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

describe('version', () => {
    it('package.json matches the latest release in CHANGELOG.md', () => {
        const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf-8'));
        const changelog = readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf-8');
        const latest = changelog.match(/^## \[(\d+\.\d+\.\d+)\]/m);
        expect(latest?.[1]).toBe(version);
    });
});
