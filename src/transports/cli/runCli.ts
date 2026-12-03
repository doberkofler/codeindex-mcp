import {Command} from 'commander';
import {loadConfiguredAdapters} from '../../adapters/loader.ts';
import {createAnalyticsRecorder} from '../../core/analytics/recorder.ts';
import {addMultiAdapterBenchmarkCommand} from '../../core/benchmark/multiAdapterCommand.ts';
import {addProductionBenchmarkComparisonCommand} from '../../core/benchmark/productionCommand.ts';
import {addBenchmarkCommand} from '../../core/benchmark/runBenchmark.ts';
import {addBenchmarkSuiteCommand} from '../../core/benchmark/suite.ts';
import {addBenchmarkPrepareCommand} from '../../core/benchmark/suitePrepare.ts';
import {addSoakCommand} from '../../core/benchmark/soakCommand.ts';
import {type CleanupRootsType} from '../../core/cleanup.ts';
import {configuredAdapters, indexRootDirectory, loadConfig} from '../../core/config/config.ts';
import {discoverOracleDescriptorPaths} from '../../core/retentionEvidence.ts';
import {discoverStorageAuditRoots} from '../../core/storageAuditRoots.ts';
import {isCodeIndexError} from '../../core/errors/errors.ts';
import {createCodeIndex, type CodeIndex, type CodeIndexOptionsType} from '../../core/generation/codeIndex.ts';
import {debugFor, enableDebug} from '../../core/logging/debug.ts';
import {createLogger} from '../../core/logging/logger.ts';
import {type BuildReportType, type IndexStatusType, type IndexVerificationType} from '../../core/model.ts';
import {IndexDatabase} from '../../core/storage/database.ts';
import {PROGRAM_NAME, PROGRAM_VERSION} from '../../core/version.ts';
import {readVcsProvenance} from '../../adapters/vcs/vcsProvenance.ts';
import {addAnalyticsCommand} from './analyticsCommand.ts';
import {addStorageAuditCommand} from './storageAuditCommand.ts';
import {messageOf, parseCommandAsync} from './commanderSupport.ts';

const debug = debugFor('cli');
const BANNER_COMMANDS: ReadonlySet<string> = new Set(['update', 'refresh', 'rebuild', 'status', 'verify']);

export type CliIoType = Readonly<{
	readonly stdout: (line: string) => void;
	readonly stderr: (line: string) => void;
}>;

type CommonOptionsType = Readonly<{
	readonly json?: boolean | undefined;
	readonly debug?: boolean | undefined;
	readonly config?: string | undefined;
	readonly root?: string | undefined;
	readonly extractor?: string | undefined;
	readonly projectFile?: string | undefined;
	readonly database?: string | undefined;
}>;

type CliContextType = Readonly<{
	readonly environment: NodeJS.ProcessEnv;
	readonly io: CliIoType;
	readonly workerEntry?: string;
}>;

/**
 * Resolves the roots that the `clean` command may target.
 *
 * `--all` is deliberately independent of the current configuration so it
 * always covers exactly the default managed storage root.
 *
 * @param all - Whether to target every managed project database.
 * @param environment - Environment used to resolve the current workspace.
 * @param cwd - Directory used to resolve the current workspace.
 * @returns Cleanup storage root and current database.
 */
export const cleanupRootsOf = (all: boolean, environment: NodeJS.ProcessEnv, cwd = process.cwd()): CleanupRootsType => {
	const discovered = discoverStorageAuditRoots({home: environment['HOME'] ?? cwd, repository: cwd, environment});
	const retentionRoots = {
		repository: discovered.repository,
		temporaryDirectory: discovered.temporaryDirectory,
		cacheRoots: discovered.cacheRoots,
		evidenceRoots: discovered.evidenceRoots,
		evaluationRoots: discovered.evaluationRoots,
		oracleBundleDescriptors: discoverOracleDescriptorPaths(discovered.repository),
	};

	if (all) {
		return {storage: indexRootDirectory(), databasePath: null, protectedPaths: [cwd], ...retentionRoots};
	}

	const config = loadConfig(environment, cwd);

	return {
		storage: config.storageDirectory,
		databasePath: config.databasePath,
		protectedPaths: [cwd, config.rootDir],
		...retentionRoots,
	};
};

const writeJson = (value: unknown, io: CliIoType): void => {
	io.stdout(JSON.stringify(value, null, 2));
};

const buildOutcomeLabel = (report: BuildReportType): string => {
	switch (report.outcome) {
		case 'reused': {
			return `Index already up to date: ${report.generationId}`;
		}
		case 'superseded': {
			return `Index update superseded by newer changes; retry scheduled: ${report.generationId}`;
		}
		case 'published': {
			return `Index rebuilt: ${report.generationId}`;
		}
		default: {
			return `Index updated: ${report.generationId}`;
		}
	}
};

const formatBuildReport = (report: BuildReportType): readonly string[] => [
	buildOutcomeLabel(report),
	`  duration: ${report.durationMs} ms`,
	`  files: ${report.fileCount}`,
	`  symbols: ${report.symbolCount}`,
	`  occurrences: ${report.occurrenceCount}`,
	`  dependency edges: ${report.dependencyEdgeCount}`,
	`  dependency bindings: ${report.dependencyBindingCount}`,
	`  diagnostics: ${report.diagnosticCount}`,
];

const extractorLineOf = (status: IndexStatusType): readonly string[] => {
	const {extractor} = status.scope;

	if (extractor !== undefined) {
		return [
			`extractor: ${extractor.id} ${extractor.version} (compiler ${extractor.compilerVersion}; declared ${extractor.declaredCompilerVersion ?? 'unknown'}${extractor.compilerDrift ? '; drift' : ''})`,
		];
	}

	return status.scope.adapters.map(
		(adapter) =>
			`adapter ${adapter.id} ${adapter.version}: ${adapter.coverage}${adapter.absenceReason === null ? '' : ` (${adapter.absenceReason})`} (compiler ${adapter.compilerVersion}; declared ${adapter.declaredCompilerVersion ?? 'unknown'}${adapter.compilerDrift ? '; drift' : ''})`,
	);
};

const formatStatus = (status: IndexStatusType): readonly string[] => [
	`state: ${status.state}${status.building ? ' (building)' : ''}`,
	`refresh: ${status.refresh}`,
	`freshness: ${status.freshness.state}${status.freshness.state === 'unknown' ? '' : ` (${status.freshness.dirtyFileCount ?? 'project-wide'} dirty)`}`,
	`generation: ${status.generationId ?? 'none'}`,
	`working copy: ${status.scope.workingCopyId ?? 'unavailable'}`,
	`project: ${status.scope.projectName} (${status.scope.projectId})`,
	`root: ${status.scope.root}`,
	`project file: ${status.scope.projectFile}`,
	...extractorLineOf(status),
	`files: ${status.counts.files}`,
	`symbols: ${status.counts.symbols}`,
	`occurrences: ${status.counts.occurrences}`,
	`dependency edges: ${status.counts.dependencyEdges}`,
	`dependency bindings: ${status.counts.dependencyBindings}`,
	`diagnostics: ${status.counts.diagnostics}`,
	`stale files: ${status.freshness.staleFiles ?? 'unknown'}`,
	`source changed: ${status.freshness.sourceChanged === null ? 'unknown' : String(status.freshness.sourceChanged)}`,
	`build stages: ${status.build.stages === null ? 'none' : JSON.stringify(status.build.stages)}`,
	`lease: ${status.lease === null ? 'none' : `${status.lease.ownerId} until ${status.lease.expiresAt}`}`,
	`last error: ${status.lastError ?? 'none'}`,
];

const formatVerification = (verification: IndexVerificationType): readonly string[] => [
	`integrity: ${verification.integrity}`,
	`generation: ${verification.generationId}`,
	`metadata counts: ${verification.metadataMatches ? 'match' : 'mismatch'}`,
	`files: ${verification.counts.files}`,
	`symbols: ${verification.counts.symbols}`,
	`occurrences: ${verification.counts.occurrences}`,
	`dependency edges: ${verification.counts.dependencyEdges}`,
	`dependency bindings: ${verification.counts.dependencyBindings}`,
	`diagnostics: ${verification.counts.diagnostics}`,
];

const writeResult = (value: unknown, json: boolean, format: () => readonly string[], io: CliIoType): void => {
	if (json) {
		writeJson(value, io);
		return;
	}

	io.stdout(format().join('\n'));
};

const toOverrides = (options: CommonOptionsType): Readonly<Record<string, string>> => {
	const overrides: Record<string, string> = {};
	const assignments: readonly (readonly [string, string | undefined])[] = [
		['CODE_INDEX_CONFIG', options.config],
		['CODE_INDEX_ROOT', options.root],
		['CODE_INDEX_EXTRACTOR', options.extractor],
		['CODE_INDEX_PROJECT_FILE', options.projectFile],
		['CODE_INDEX_DATABASE', options.database],
	];

	for (const [name, value] of assignments) {
		if (value !== undefined) {
			overrides[name] = value;
		}
	}

	return overrides;
};

const withIndex = async (
	context: CliContextType,
	options: CommonOptionsType,
	action: (index: CodeIndex, json: boolean) => void | Promise<void>,
): Promise<void> => {
	if (options.debug === true) {
		enableDebug();
		debug('debug tracing enabled');
	}

	const config = loadConfig({...context.environment, ...toOverrides(options)});
	const adapters = await loadConfiguredAdapters(config);
	debug('command starting', {
		rootDir: config.rootDir,
		projectFilePath: config.projectFilePath,
		extractorId: config.extractorId,
		databasePath: config.databasePath,
		json: options.json === true,
	});
	const logger = createLogger({minimumLevel: config.logLevel});
	const databaseContext = {
		rootDir: config.rootDir,
		projectId: config.projectId,
		projects: configuredAdapters(config).map((adapter) => ({
			adapterId: adapter.id,
			projectId: config.projectId,
			projectFilePath: adapter.projectFilePath,
		})),
		vcs: readVcsProvenance(config.rootDir),
	};
	const database = IndexDatabase.openForBuild(config.databasePath, databaseContext, true);
	const analytics = createAnalyticsRecorder({
		enabled: config.analyticsEnabled,
		path: config.analyticsPath,
		projectId: config.projectId,
		program: PROGRAM_NAME,
		programVersion: PROGRAM_VERSION,
		workingCopyId: database.getWorkingCopy()?.id ?? null,
	});
	const index = createCodeIndex(config, database, logger, {
		...(context.workerEntry === undefined ? {} : {workerEntry: context.workerEntry}),
		analytics,
		watch: false,
		databaseContext,
		adapters: adapters.adapters,
		adapterDescriptors: adapters.descriptors,
	});

	try {
		await action(index, options.json === true);
	} finally {
		await index.close();
	}
};

const addCommonOptions = (command: Command): Command =>
	command
		.option('--json', 'emit machine-readable JSON')
		.option('--debug', 'enable codeindex:* trace output')
		.option('--config <path>', 'load a JSON configuration file')
		.option('--root <path>', 'override the indexed workspace root')
		.option('--extractor <id>', 'override the selected extractor')
		.option('--project-file <path>', 'override the extractor project file')
		.option('--database <path>', 'override the index database path');

const buildProgram = (context: CliContextType): Command => {
	const program = new Command();

	program
		.name('codeindex-cli')
		.description('Operational commands for the local code index; use "mcp install|uninstall" to manage the project-local OpenCode server')
		.usage('<command> [options]')
		.version(PROGRAM_VERSION)
		.exitOverride()
		.showHelpAfterError()
		.configureOutput({
			writeOut: (text) => {
				context.io.stdout(text.trimEnd());
			},
			writeErr: (text) => {
				context.io.stderr(text.trimEnd());
			},
		})
		.hook('preAction', (_thisCommand, actionCommand) => {
			if (!BANNER_COMMANDS.has(actionCommand.name())) {
				return;
			}

			const options = actionCommand.opts<CommonOptionsType>();

			if (options.json !== true) {
				context.io.stdout(`${PROGRAM_NAME} ${PROGRAM_VERSION} (${actionCommand.name()})`);
			}
		});

	addCommonOptions(
		program
			.command('update')
			.description('Rebuild only when source or configuration changed')
			.action(async (options: CommonOptionsType) => {
				await withIndex(context, options, async (index, json) => {
					const report = await index.ensureReady();
					writeResult(report, json, () => formatBuildReport(report), context.io);
				});
			}),
	);

	addCommonOptions(
		program
			.command('refresh')
			.description('Alias for update: rebuild only when something changed')
			.action(async (options: CommonOptionsType) => {
				await withIndex(context, options, async (index, json) => {
					const report = await index.ensureReady();
					writeResult(report, json, () => formatBuildReport(report), context.io);
				});
			}),
	);

	addCommonOptions(
		program
			.command('rebuild')
			.description('Force a new generation even when nothing changed')
			.action(async (options: CommonOptionsType) => {
				await withIndex(context, options, async (index, json) => {
					const report = await index.ensureReady({force: true});
					writeResult(report, json, () => formatBuildReport(report), context.io);
				});
			}),
	);

	addCommonOptions(
		program
			.command('status')
			.description('Show generation, counts, and freshness')
			.action(async (options: CommonOptionsType) => {
				await withIndex(context, options, (index, json) => {
					const status = index.getStatus();
					writeResult(status, json, () => formatStatus(status), context.io);
				});
			}),
	);

	addCommonOptions(
		program
			.command('verify')
			.description('Check SQLite integrity and persisted row counts')
			.action(async (options: CommonOptionsType) => {
				await withIndex(context, options, (index, json) => {
					const verification = index.verify();
					writeResult(verification, json, () => formatVerification(verification), context.io);
				});
			}),
	);

	addAnalyticsCommand(program, context.environment, context.io);
	addStorageAuditCommand(program, context.environment, context.io);
	addBenchmarkCommand(program, context.environment, context.io);
	addBenchmarkSuiteCommand(program, context.environment, context.io, {cliPath: process.argv[1] ?? ''});
	addMultiAdapterBenchmarkCommand(program, context.io, {cwd: process.cwd(), workerEntry: context.workerEntry});
	addProductionBenchmarkComparisonCommand(program, context.io);
	addBenchmarkPrepareCommand(program, context.io);
	addSoakCommand(program, context.io, {
		workerEntry: context.workerEntry,
		configOf: () => loadConfig({...context.environment, CODE_INDEX_ANALYTICS: 'false'}),
	});

	return program;
};

const formatCommandError = (error: unknown): string => (isCodeIndexError(error) ? `${error.code}: ${error.message}` : messageOf(error));

/**
 * Runs one operational command against a real working copy.
 *
 * Commander owns argument parsing, subcommand help, and usage errors. The CLI
 * emits status to stdout and diagnostics to stderr; it never touches the MCP
 * transport.
 *
 * @param argv - Arguments after the executable name.
 * @param environment - Environment source validated by `loadConfig`.
 * @param io - Output sinks used by tests.
 * @param options - Runtime injection points, including the bundled worker entry.
 * @returns Process exit code.
 */
export const runCli = async (argv: readonly string[], environment: NodeJS.ProcessEnv, io: CliIoType, options: CodeIndexOptionsType = {}): Promise<number> => {
	const program = buildProgram({environment, io, ...options});
	debug('cli start', {argv: [...argv]});

	if (argv.length === 0) {
		io.stdout(program.helpInformation().trimEnd());
		return 0;
	}

	const code = await parseCommandAsync(program, argv, io, {usageExitCode: 2, formatError: formatCommandError});
	debug('cli complete', {result: code});
	return code;
};
