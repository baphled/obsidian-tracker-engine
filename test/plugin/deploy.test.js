import { describe, it, expect } from 'vitest';
import { execSync } from 'child_process';

describe('deploy script', () => {
  it('dry-run shows copy plan', () => {
    const output = execSync('VAULT_PATH=/tmp/test-vault bash scripts/deploy.sh --dry-run', {
      encoding: 'utf-8',
      cwd: process.cwd(),
    });
    expect(output).toContain('[DRY RUN]');
    expect(output).toContain('main.js');
    expect(output).toContain('manifest.json');
  });

  it('missing VAULT_PATH shows error', () => {
    expect(() => {
      execSync('bash scripts/deploy.sh', { encoding: 'utf-8' });
    }).toThrow();
  });
});
