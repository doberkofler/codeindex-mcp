import assert from 'node:assert/strict';
import {existsSync, readFileSync, readdirSync, statSync} from 'node:fs';
import path from 'node:path';
import {describe, it} from 'vitest';
import {declarationName, referenceFiles, referenceProgram} from './referenceProgram.ts';
import {caseOf, type CaseType} from './schema.ts';
import {loadSuite} from './suite.ts';

const HARNESS_ROOT = path.resolve(import.meta.dirname, '..');
const EVALUATION_ROOT = path.resolve(HARNESS_ROOT, '..');
const FIXTURE_ROOT = path.join(EVALUATION_ROOT, 'fixtures', 'controlled-typescript');
const FIXTURE_PREFIX = 'evaluation/fixtures/controlled-typescript';
const SOURCE_ROOT = path.join(FIXTURE_ROOT, 'src');

type TruthKindType = 'usages' | 'implementations';

type ProbeType = Readonly<{
	caseId: string;
	/** Fixture-relative declaration file. */
	file: string;
	/** Declared symbol name at that file. */
	name: string;
	/** Ground-truth query kind. */
	kind: TruthKindType;
	/** Identifiers a model-free text search could reasonably use. */
	grepIdentifiers: readonly string[];
}>;

const PROBES: readonly ProbeType[] = [
	{
		caseId: 'semantic-renamed-reexport',
		file: 'src/renamed/source.ts',
		name: 'createProfile',
		kind: 'usages',
		grepIdentifiers: ['createProfile', 'createIdentity'],
	},
	{
		caseId: 'semantic-barrel-chain',
		file: 'src/barrels/deep/value.ts',
		name: 'pipelineLimit',
		kind: 'usages',
		grepIdentifiers: ['pipelineLimit', 'maximumPipeline'],
	},
	{
		caseId: 'semantic-shadowed-name',
		file: 'src/shadow/first.ts',
		name: 'Node',
		kind: 'usages',
		grepIdentifiers: ['Node'],
	},
	{
		caseId: 'semantic-interface-implementations',
		file: 'src/contracts/gateway.ts',
		name: 'PaymentGateway',
		kind: 'implementations',
		grepIdentifiers: ['PaymentGateway'],
	},
	{
		caseId: 'semantic-type-only-import',
		file: 'src/types/model.ts',
		name: 'InvoiceId',
		kind: 'usages',
		grepIdentifiers: ['InvoiceId', 'DocumentId'],
	},
	{
		caseId: 'semantic-default-export',
		file: 'src/defaults/clock.ts',
		name: 'MonotonicClock',
		kind: 'usages',
		grepIdentifiers: ['MonotonicClock'],
	},
];

const posixRelativeOf = (absolute: string): string => path.relative(path.resolve(EVALUATION_ROOT, '..'), absolute).split(path.sep).join('/');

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

	return sourceFilesOf(SOURCE_ROOT)
		.filter((file) => pattern.test(readFileSync(file, 'utf8')))
		.map((file) => posixRelativeOf(file))
		.sort();
};

const caseOfId = (caseId: string): CaseType => {
	const file = path.join(EVALUATION_ROOT, 'cases', `${caseId}.json`);
	const parsed: unknown = JSON.parse(readFileSync(file, 'utf8'));
	const testCase = caseOf(parsed);

	assert.equal(testCase.id, caseId);

	return testCase;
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

const program = referenceProgram(FIXTURE_ROOT);

describe('semantic', () => {
	it('controlled TypeScript fixture compiles without diagnostics', () => {
		const diagnostics = [
			...program.getConfigFileParsingDiagnostics(),
			...program.getProgramDiagnostics(),
			...program.getGlobalDiagnostics(),
			...program.getSyntacticDiagnostics(),
			...program.getSemanticDiagnostics(),
		];

		assert.deepEqual(
			diagnostics.map((diagnostic) => diagnostic.text),
			[],
		);
	});

	it('controlled TypeScript fixture inherits the repository module metadata', () => {
		assert.equal(existsSync(path.join(FIXTURE_ROOT, 'package.json')), false);
		const metadata = program.getSourceFileMetadata(path.join(FIXTURE_ROOT, 'src', 'renamed', 'source.ts'));
		assert.ok(metadata);
		assert.equal(metadata.packageJsonType, 'module');
		assert.equal(path.resolve(metadata.packageJsonDirectory), path.resolve(EVALUATION_ROOT, '..'));
	});

	it('controlled semantic suite loads six semantic cases', () => {
		const {suite, cases} = loadSuite(path.join(EVALUATION_ROOT, 'suites', 'semantic.json'));

		assert.equal(suite.id, 'controlled-typescript-semantic');
		assert.equal(suite.status, 'draft');
		assert.equal(cases.length, 6);
		assert.deepEqual(
			cases.map((testCase) => testCase.class),
			Array.from({length: 6}, () => 'semantic'),
		);
	});

	it.each(PROBES)('$caseId matches the language service and admits no exact identifier grep', (probe) => {
		const testCase = caseOfId(probe.caseId);
		const expected = [...testCase.expectedFiles].sort();
		const name = declarationName(program, path.join(FIXTURE_ROOT, probe.file), probe.name);
		const truth = referenceFiles(program, name, probe.kind === 'implementations')
			.map((file) => posixRelativeOf(file))
			.sort();

		assert.equal(testCase.class, 'semantic');
		assert.deepEqual(testCase.scope, [`${FIXTURE_PREFIX}/src/**`]);
		assert.deepEqual(expected, truth);

		for (const file of [...expected, ...testCase.contextFiles, ...testCase.forbiddenFiles]) {
			assert.match(file, new RegExp(`^${FIXTURE_PREFIX}/`, 'u'));
		}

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
});
