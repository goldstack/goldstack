import fs from 'fs';
import path from 'path';

const EXCLUDED_DIRECTORIES = new Set([
  '.agent-tmp',
  '.git',
  '.next',
  '.yarn',
  'dist',
  'node_modules',
  'webDist',
]);

/**
 * Finds the repository root by walking up from the current source directory until a root package.json with workspaces is found.
 *
 * @returns The absolute path to the repository root.
 */
function findRepoRoot(): string {
  let directory = __dirname;
  while (true) {
    const manifestPath = path.join(directory, 'package.json');
    if (fs.existsSync(manifestPath)) {
      const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      if (Array.isArray(manifest.workspaces)) {
        return directory;
      }
    }
    const parent = path.dirname(directory);
    if (parent === directory) {
      throw new Error(`Could not find repository root starting from ${__dirname}`);
    }
    directory = parent;
  }
}

/**
 * Finds all Terraform variables.tf files located under infra directories in the repository.
 *
 * @param rootPath - Absolute path to the repository root.
 * @returns Absolute paths to all discovered variables.tf files.
 */
function findVariablesFiles(rootPath: string): string[] {
  const results: string[] = [];

  /**
   * Recursively visits a directory collecting variables.tf files below infra directories.
   *
   * @param directory - Directory to visit.
   * @param insideInfra - Whether an ancestor directory is named infra.
   */
  function visit(directory: string, insideInfra: boolean): void {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (EXCLUDED_DIRECTORIES.has(entry.name)) {
          continue;
        }
        visit(path.join(directory, entry.name), insideInfra || entry.name === 'infra');
      } else if (entry.isFile() && insideInfra && entry.name === 'variables.tf') {
        results.push(path.join(directory, entry.name));
      }
    }
  }

  visit(rootPath, false);
  return results.sort();
}

/**
 * Extracts Terraform variable names declared in a variables.tf file.
 *
 * @param source - Contents of the variables.tf file.
 * @returns Declared variable names.
 */
function parseDeclaredVariables(source: string): string[] {
  const names = new Set<string>();
  const declarationPattern = /^\s*variable\s+"([^"]+)"\s*\{/gm;
  let match: RegExpExecArray | null = declarationPattern.exec(source);
  while (match) {
    names.add(match[1]);
    match = declarationPattern.exec(source);
  }
  return [...names];
}

/**
 * Checks whether a Terraform variable is referenced as var.<name> in sibling .tf files.
 *
 * @param directory - Directory containing the variables.tf file.
 * @param variablesFile - Name of the variables.tf file.
 * @param variableName - Name of the variable to look for.
 * @returns True if a sibling .tf file references the variable.
 */
function isReferencedInSiblingFile(
  directory: string,
  variablesFile: string,
  variableName: string,
): boolean {
  const escapedName = variableName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const referencePattern = new RegExp(`\\bvar\\.${escapedName}\\b`);
  return fs
    .readdirSync(directory)
    .filter((name) => name.endsWith('.tf') && name !== variablesFile)
    .some((name) => referencePattern.test(fs.readFileSync(path.join(directory, name), 'utf8')));
}

describe('Terraform variables', () => {
  it('declares only variables that are referenced in sibling .tf files', () => {
    const rootPath = findRepoRoot();
    const variablesFiles = findVariablesFiles(rootPath);
    expect(variablesFiles.length).toBeGreaterThan(0);

    const unusedVariables: string[] = [];
    let declaredVariableCount = 0;

    for (const variablesFile of variablesFiles) {
      const directory = path.dirname(variablesFile);
      const fileName = path.basename(variablesFile);
      const declaredVariables = parseDeclaredVariables(fs.readFileSync(variablesFile, 'utf8'));
      declaredVariableCount += declaredVariables.length;

      for (const variableName of declaredVariables) {
        if (!isReferencedInSiblingFile(directory, fileName, variableName)) {
          unusedVariables.push(`${path.relative(rootPath, variablesFile)}: ${variableName}`);
        }
      }
    }

    expect(declaredVariableCount).toBeGreaterThan(0);
    expect(unusedVariables).toEqual([]);
  });
});
