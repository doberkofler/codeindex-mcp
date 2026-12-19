import assert from 'node:assert/strict';
import {existsSync, readFileSync, readdirSync, statSync} from 'node:fs';
import path from 'node:path';
import {describe, it} from 'vitest';
import {declarationName, referenceFiles, referenceProgram} from './referenceProgram.ts';
import {caseOf, type CaseType} from './schema.ts';
import {currentPathOf, legacyPathOf} from './repositoryLayout.ts';
import {loadSuite} from './suite.ts';

const HARNESS_ROOT = path.resolve(import.meta.dirname, '..');
const EVALUATION_ROOT = path.resolve(HARNESS_ROOT, '..');
const SUBJECT_ROOT = path.resolve(EVALUATION_ROOT, '..');
const SOURCE_ROOT = path.join(SUBJECT_ROOT, 'src');

const SCOPE_PREFIX = 'src/';

type ReferenceProbeType = Readonly<{
	caseId: string;
	/** Repository-relative declaration file. */
	file: string;
	/** Declared symbol name, or the alias name for a renamed re-export. */
	name: string;
	/** How the declaration is reached from the file. */
	kind: 'declaration' | 'alias';
	/** Identifiers a model-free text search could reasonably use. */
	grepIdentifiers: readonly string[];
}>;

type LocateProbeType = Readonly<{
	caseId: string;
	file: string;
	/** Declared symbol that must exist in the file, or null for a literal marker. */
	name: string | null;
	/** Literal text that must occur in the file when name is null. */
	text: string | null;
}>;

const REFERENCE_PROBES: readonly ReferenceProbeType[] = [
	{
		caseId: 'impact-build-generation-references',
		file: 'src/core/generation/buildGeneration.ts',
		name: 'buildGeneration',
		kind: 'declaration',
		grepIdentifiers: ['buildGeneration'],
	},
	{
		caseId: 'impact-hash-content-references',
		file: 'src/core/generation/sourceFiles.ts',
		name: 'hashContent',
		kind: 'declaration',
		grepIdentifiers: ['hashContent'],
	},
	{
		caseId: 'impact-bounded-paged-result-references',
		file: 'src/core/query/querySupport.ts',
		name: 'boundedPagedResult',
		kind: 'declaration',
		grepIdentifiers: ['boundedPagedResult'],
	},
	{
		caseId: 'impact-schema-version-references',
		file: 'src/core/storage/schema.ts',
		name: 'SCHEMA_VERSION',
		kind: 'declaration',
		grepIdentifiers: ['SCHEMA_VERSION'],
	},
	{
		caseId: 'impact-config-load-references',
		file: 'src/core/config/config.ts',
		name: 'loadConfig',
		kind: 'declaration',
		grepIdentifiers: ['loadConfig'],
	},
	{
		caseId: 'impact-codeindex-error-references-v2',
		file: 'src/core/errors/codeIndexError.ts',
		name: 'CodeIndexError',
		kind: 'declaration',
		grepIdentifiers: ['CodeIndexError'],
	},
	{
		caseId: 'semantic-repo-shadowed-projection-depth',
		file: 'src/core/qualification/publication/projectionModel.ts',
		name: 'MAX_PROJECTION_DEPTH',
		kind: 'declaration',
		grepIdentifiers: ['MAX_PROJECTION_DEPTH'],
	},
	{
		caseId: 'semantic-repo-renamed-name-node',
		file: 'packages/adapter-typescript/src/extractSymbols.ts',
		name: 'candidateNameNode',
		kind: 'alias',
		grepIdentifiers: ['candidateNameNode', 'nameNodeOf'],
	},
];

const LOCATE_PROBES: readonly LocateProbeType[] = [
	{
		caseId: 'locate-schema-version',
		file: 'src/core/storage/schema.ts',
		name: 'SCHEMA_VERSION',
		text: null,
	},
	{
		caseId: 'locate-read-symbol-tool',
		file: 'src/transports/mcp/buildMcpServer.ts',
		name: null,
		text: 'read_symbol',
	},
	{
		caseId: 'locate-stale-file-error',
		file: 'src/core/errors/staleFileError.ts',
		name: 'StaleFileError',
		text: null,
	},
	{
		caseId: 'locate-result-size-guard',
		file: 'src/core/query/querySupport.ts',
		name: 'boundedPagedResult',
		text: null,
	},
];

const posixRelativeOf = (absolute: string): string => path.relative(SUBJECT_ROOT, absolute).split(path.sep).join('/');

const sourceFilesOf = (directory: string): readonly string[] =>
	readdirSync(directory)
		.sort()
		.flatMap((entry) => {
			const full = path.join(directory, entry);

			if (statSync(full).isDirectory()) {
				return sourceFilesOf(full);
			}

			return full.endsWith('.ts') ? [full] : [];
		});

const textSearchFilesOf = (identifier: string): readonly string[] => {
	const pattern = new RegExp(`\\b${identifier}\\b`, 'u');

	return [SOURCE_ROOT, path.join(SUBJECT_ROOT, 'packages')]
		.flatMap((root) => sourceFilesOf(root))
		.filter((file) => pattern.test(readFileSync(file, 'utf8')))
		.map((file) => legacyPathOf(posixRelativeOf(file)))
		.sort();
};

type GrepMeasurementType = Readonly<{
	identifier: string;
	matched: readonly string[];
	precision: number;
	missing: readonly string[];
}>;

const grepMeasurementOf = (identifier: string, expected: readonly string[]): GrepMeasurementType => {
	const matched = textSearchFilesOf(identifier);
	const expectedFiles = new Set(expected);
	const intersection = matched.filter((file) => expectedFiles.has(file));

	return {
		identifier,
		matched,
		precision: matched.length === 0 ? 0 : intersection.length / matched.length,
		missing: expected.filter((file) => !matched.includes(file)),
	};
};

const caseOfId = (caseId: string): CaseType => {
	const file = path.join(EVALUATION_ROOT, 'cases', `${caseId}.json`);
	const parsed: unknown = JSON.parse(readFileSync(file, 'utf8'));
	const testCase = caseOf(parsed);

	assert.equal(testCase.id, caseId);

	return testCase;
};

const program = referenceProgram(SUBJECT_ROOT);
const repositorySuite = loadSuite(path.join(EVALUATION_ROOT, 'suites', 'repository.json'));

describe('repository', () => {
	it('repository suite pins one CodeIndex revision and covers four task classes', () => {
		assert.equal(repositorySuite.suite.id, 'codeindex-repository');
		assert.equal(repositorySuite.suite.status, 'draft');
		assert.match(repositorySuite.suite.revision, /^[0-9a-f]{40}$/u);
		assert.equal(repositorySuite.cases.length, 14);

		const counts = new Map<string, number>();

		for (const testCase of repositorySuite.cases) {
			counts.set(testCase.class, (counts.get(testCase.class) ?? 0) + 1);
		}

		assert.deepEqual(Object.fromEntries([...counts.entries()].sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))), {
			impact: 6,
			implementation: 2,
			locate: 4,
			semantic: 2,
		});
	});

	it('every declared repository path exists at the pinned source tree', () => {
		for (const testCase of repositorySuite.cases) {
			for (const file of [...testCase.expectedFiles, ...testCase.contextFiles, ...testCase.forbiddenFiles]) {
				assert.ok(existsSync(path.join(SUBJECT_ROOT, currentPathOf(file))), `${testCase.id} references missing path ${file}`);
			}

			if (testCase.class !== 'implementation') {
				assert.deepEqual(testCase.scope, ['src/**']);
			}
		}
	});

	it('locate cases name the authoritative declaration or marker', () => {
		for (const probe of LOCATE_PROBES) {
			const testCase = caseOfId(probe.caseId);
			const text = readFileSync(path.join(SUBJECT_ROOT, probe.file), 'utf8');

			assert.equal(testCase.class, 'locate');
			assert.deepEqual(testCase.expectedFiles, [probe.file]);

			if (probe.name === null) {
				assert.ok(text.includes(probe.text ?? ''), `${probe.caseId} marker is missing from ${probe.file}`);
			} else {
				assert.doesNotThrow(() => declarationName(program, path.join(SUBJECT_ROOT, currentPathOf(probe.file)), probe.name ?? ''));
			}
		}
	});

	it('impact and repository semantic cases match the language service', () => {
		for (const probe of REFERENCE_PROBES) {
			const testCase = caseOfId(probe.caseId);
			const expected = [...testCase.expectedFiles].sort();
			const name = declarationName(program, path.join(SUBJECT_ROOT, currentPathOf(probe.file)), probe.name, probe.kind === 'alias');
			const truth = referenceFiles(program, name)
				.map((file) => legacyPathOf(posixRelativeOf(file)))
				.filter((file) => file.startsWith(SCOPE_PREFIX))
				.sort();

			assert.equal(testCase.class, probe.caseId.startsWith('semantic-') ? 'semantic' : 'impact', probe.caseId);
			assert.deepEqual(expected, truth, `${probe.caseId} expected file set differs from the language service`);
		}
	});

	it.each(REFERENCE_PROBES.filter((item) => item.caseId.startsWith('semantic-')))('$caseId admits no exact identifier grep', (probe) => {
		const testCase = caseOfId(probe.caseId);
		const expected = [...testCase.expectedFiles].sort();
		const measurements = probe.grepIdentifiers.map((identifier) => grepMeasurementOf(identifier, expected));
		const best = measurements.reduce((left, right) => {
			if (right.precision !== left.precision) {
				return right.precision > left.precision ? right : left;
			}

			return right.missing.length < left.missing.length ? right : left;
		});

		assert.ok(
			best.precision <= 0.5 || best.missing.length > 0,
			`${probe.caseId} admits identifier grep "${best.identifier}" with precision ${best.precision.toFixed(2)} and no missing expected file`,
		);
	});

	it('implementation cases declare exact changed files and deterministic checks', () => {
		for (const testCase of repositorySuite.cases.filter((item) => item.class === 'implementation')) {
			assert.ok(testCase.check !== null, `${testCase.id} declares no post-run check`);
			assert.ok(
				testCase.check.args.some((argument) => argument.startsWith('test/')),
				`${testCase.id} check does not run a test file`,
			);
			assert.ok(
				testCase.check.args.some((argument) => argument === '--coverage.enabled=false'),
				`${testCase.id} check must disable unrelated coverage thresholds`,
			);

			const testFile = testCase.check.args.find((argument) => argument.startsWith('test/'));

			assert.ok(testFile !== undefined);
			assert.ok(testCase.expectedFiles.includes(testFile), `${testCase.id} check test is outside the allowed changed-file set`);
			assert.ok(existsSync(path.join(SUBJECT_ROOT, testFile)), `${testCase.id} check test is missing`);

			const sourceFile = testCase.expectedFiles.find((file) => file.startsWith(SCOPE_PREFIX));

			assert.ok(sourceFile !== undefined, `${testCase.id} declares no source file`);
			assert.ok(existsSync(path.join(SUBJECT_ROOT, sourceFile)), `${testCase.id} source file is missing`);

			for (const file of testCase.expectedFiles) {
				assert.ok(testCase.prompt.includes(file), `${testCase.id} prompt does not name ${file}`);
			}
		}
	});
});
