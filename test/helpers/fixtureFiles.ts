import {copyFileSync, cpSync, mkdirSync, readdirSync} from 'node:fs';
import path from 'node:path';

const templateSuffix = '.fixture';
const manifestNames = new Set(['package.json', 'pnpm-lock.yaml', 'package-lock.json', 'npm-shrinkwrap.json', 'yarn.lock', 'bun.lock', 'bun.lockb']);

type FixtureFileType = Readonly<{name: string; relativePath: string}>;

const fixtureFilesOf = (root: string, relativeDirectory = ''): FixtureFileType[] => {
	const directory = path.join(root, relativeDirectory);
	const files: FixtureFileType[] = [];
	for (const entry of readdirSync(directory, {withFileTypes: true})) {
		const relativePath = path.join(relativeDirectory, entry.name);
		if (entry.isDirectory()) {
			files.push(...fixtureFilesOf(root, relativePath));
		} else if (entry.isFile()) {
			files.push({name: entry.name, relativePath});
		}
	}
	return files;
};

/**
 * Copies a test fixture into a workspace, materializing manifest templates.
 *
 * Dependency files are stored with a `.fixture` suffix so workspace tools do
 * not treat test inputs as maintained projects. A raw manifest or lockfile in
 * the source fixture is rejected so external tools cannot discover it.
 *
 * @param source - Committed fixture directory.
 * @param destination - Temporary workspace to create.
 * @throws {@link Error} When the source contains a raw manifest or lockfile.
 */
export const copyFixture = (source: string, destination: string): void => {
	const files = fixtureFilesOf(source);
	const rawManifest = files.find((file) => manifestNames.has(file.name));
	if (rawManifest !== undefined) {
		throw new Error(`Fixture manifest ${path.join(source, rawManifest.relativePath)} must use the ${templateSuffix} suffix.`);
	}
	const plainPaths = new Set(files.filter((entry) => !entry.name.endsWith(templateSuffix)).map((entry) => entry.relativePath));
	const templates = files.filter((entry) => entry.name.endsWith(templateSuffix));
	for (const file of templates) {
		const targetRelativePath = file.relativePath.slice(0, -templateSuffix.length);
		if (plainPaths.has(targetRelativePath)) {
			throw new Error(`Fixture template ${path.join(source, file.relativePath)} collides with an existing file.`);
		}
	}
	cpSync(source, destination, {recursive: true, filter: (entry) => !entry.endsWith(templateSuffix)});
	for (const file of templates) {
		const target = path.join(destination, file.relativePath.slice(0, -templateSuffix.length));
		mkdirSync(path.dirname(target), {recursive: true});
		copyFileSync(path.join(source, file.relativePath), target);
	}
};
