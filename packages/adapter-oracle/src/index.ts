import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {
	ADAPTER_PROTOCOL_VERSION,
	type AdapterConfigType,
	type AdapterExecutionContextType,
	defineAdapter,
	type AdapterStatType,
	type ExtractedBindingContextType,
	type ExtractedBindingSiteType,
	type ExtractedBindingType,
	type ExtractedPublicationFactsType,
	type ExtractedSurfaceOriginType,
	debugFor,
	type DiagnosticType,
	type IndexedDependencyEdgeType,
	type IndexedOccurrenceType,
	type IndexedSymbolType,
	type ScanResultType,
	type AdapterArtifactCacheType,
	type AdapterBuildType,
	type AdapterFactReuseInputType,
	type AdapterType,
} from '@codeindex/adapter-sdk';
import {extractOracleDependencies} from './extractDependencies.ts';
import {extractOracleSymbols, type OracleContextSymbolsType, type OracleParsedFileType} from './extractSymbols.ts';
import {mergeAdapterStats, oraclePublicationStats} from './publicationStats.ts';
import {oracleInputKind, readOracleManifest, type OracleManifestFileType} from './manifest.ts';
import {buildObjectTypeHierarchy, objectTypeSpecsOf, readObjectTypeSpecs, type ObjectTypeSpecType} from './objectTypeHierarchy.ts';
import {assertOracleParserBinding, structuralOracleParserBinding, type OracleParserBindingType} from './parserBinding.ts';
import {normalizeOracleQueryName} from './queryNames.ts';
import {resolveOracleReferences} from './resolveReferences.ts';
import {ORACLE_EXTRACTOR_ID, ORACLE_EXTRACTOR_VERSION, scanOracleProject} from './scanProject.ts';
import {createOracleWatchPlan} from './watchPlan.ts';

const debug = debugFor('oracle');

/**
 * Artifact kind prefix for the digest of one file's parser output.
 *
 * The digest proves that a changed file produced identical parser facts, which
 * lets the published facts survive a content-only edit. The context suffix keeps
 * per-context parse results (different default schemas) distinct.
 */
const PARSE_DIGEST_KIND = 'oracle-parse-digest';

const parseDigestOf = (parse: OracleParsedFileType['parse'], typeSpecs: readonly ObjectTypeSpecType[]): string =>
	createHash('sha256').update(JSON.stringify({parse, typeSpecs})).digest('hex');

const parseDigestKindOf = (context: string): string => `${PARSE_DIGEST_KIND}:${context}`;

const LIMITATIONS: readonly string[] = [
	'Oracle 19c static source only; no live database or catalogue indexing',
	'package specifications, package bodies, standalone procedures/functions, tables, table columns, and views are indexed',
	'object types, triggers, synonyms, database links, and inferred view columns are not indexed',
	'dynamic SQL, wrapped source, and conditional-compilation branches are outside O1 scope',
	'table and SQL object lineage is deferred; only package dependencies are emitted',
	'no cross-language edges, embeddings, or full-text search',
];

const DISCOVERY_TEXT =
	'The selected Oracle extractor indexes packages, procedures, and functions from package specifications (.pks), package bodies (.pkb), and configured standalone SQL / PL/SQL files. It also indexes tables, table columns, and views from configured SQL files. Unquoted names are case-insensitive. For qualified lookup pass match qualified with a natural name such as LAS_SQL_JPos.reorderPos or LAS_JPos.POS_ID; the owner and module display prefixes are optional.';

type ContextResultType = Readonly<{
	symbols: OracleContextSymbolsType;
	occurrences: readonly IndexedOccurrenceType[];
	edges: readonly IndexedDependencyEdgeType[];
	diagnostics: readonly DiagnosticType[];
	adapterStats: readonly AdapterStatType[];
	parseMs: number;
}>;

const addressKey = (segments: ExtractedBindingType['segments']): string => JSON.stringify(segments);

const mergePublicationFacts = (contexts: readonly ContextResultType[]): ExtractedPublicationFactsType => {
	const bindings = new Map<string, ExtractedBindingType>();
	const contextsByName = new Map<string, ExtractedBindingContextType>();
	const sites = new Map<string, ExtractedBindingSiteType>();
	const origins = new Map<string, ExtractedSurfaceOriginType>();

	for (const context of contexts) {
		const {publication} = context.symbols;

		for (const binding of publication.bindings) {
			const key = `${binding.symbolId}\u0000${addressKey(binding.segments)}`;
			bindings.set(key, binding);
		}

		for (const bindingContext of publication.bindingContexts) {
			const key = `${bindingContext.symbolId}\u0000${addressKey(bindingContext.segments)}\u0000${bindingContext.context}`;
			contextsByName.set(key, bindingContext);
		}

		for (const site of publication.bindingSites) {
			const key = `${site.symbolId}\u0000${addressKey(site.segments)}\u0000${site.kind}\u0000${site.path}\u0000${String(site.range.startOffset)}`;
			sites.set(key, site);
		}

		for (const origin of publication.surfaceOrigins) {
			const key = `${origin.symbolId}\u0000${addressKey(origin.segments)}\u0000${origin.context}`;
			origins.set(key, origin);
		}
	}

	return {
		bindings: [...bindings.values()].sort(
			(left, right) => left.symbolId.localeCompare(right.symbolId) || addressKey(left.segments).localeCompare(addressKey(right.segments)),
		),
		bindingContexts: [...contextsByName.values()].sort(
			(left, right) =>
				left.context.localeCompare(right.context) ||
				left.symbolId.localeCompare(right.symbolId) ||
				addressKey(left.segments).localeCompare(addressKey(right.segments)),
		),
		bindingSites: [...sites.values()].sort(
			(left, right) => left.path.localeCompare(right.path) || left.range.startOffset - right.range.startOffset || left.symbolId.localeCompare(right.symbolId),
		),
		surfaceOrigins: [...origins.values()].sort((left, right) => left.symbolId.localeCompare(right.symbolId) || left.context.localeCompare(right.context)),
	};
};

type ParsedContextInputsType = Readonly<{
	parsed: readonly OracleParsedFileType[];
	diagnostics: readonly DiagnosticType[];
	sources: ReadonlyMap<string, string>;
	typeSpecs: readonly ObjectTypeSpecType[];
}>;

const parseContextInputs = (
	input: Readonly<{
		context: string;
		manifest: OracleManifestFileType;
		scan: ScanResultType;
		parser: OracleParserBindingType['parser'];
		cache?: AdapterArtifactCacheType;
		executionContext?: AdapterExecutionContextType;
	}>,
): ParsedContextInputsType => {
	const {context, manifest, scan, parser, cache, executionContext} = input;
	const parsed: OracleParsedFileType[] = [];
	const diagnostics: DiagnosticType[] = [];
	const sources = new Map<string, string>();
	const digestKind = parseDigestKindOf(context);
	const typeSpecs: ObjectTypeSpecType[] = [];

	for (const file of scan.files) {
		const kind = oracleInputKind(file.path, manifest.manifest);

		if (kind === null) {
			continue;
		}

		executionContext?.throwIfCancellationRequested();

		if (kind !== 'source') {
			typeSpecs.push(...readObjectTypeSpecs(file, manifest.canonicalSchema));
			continue;
		}

		const source = readFileSync(file.absolutePath, 'utf8');
		const sourceSpecs = manifest.manifest.objectTypeSpecs === undefined ? objectTypeSpecsOf(source, file.path, manifest.canonicalSchema) : [];
		typeSpecs.push(...sourceSpecs);
		const parse = parser({source, path: file.path, defaultSchema: manifest.canonicalSchema});
		const artifact = {contentSha256: file.sha256, kind: digestKind};

		if (cache !== undefined && !cache.has(artifact)) {
			cache.write({...artifact, payload: parseDigestOf(parse, sourceSpecs)});
		}

		parsed.push({path: file.path, parse});
		sources.set(file.path, source);
		diagnostics.push(...parse.diagnostics);
	}

	return {parsed, diagnostics, sources, typeSpecs};
};

const parseContext = (
	input: Readonly<{
		config: AdapterConfigType;
		context: AdapterConfigType['projects'][number];
		scan: ScanResultType;
		parser: OracleParserBindingType['parser'];
		cache?: AdapterArtifactCacheType;
		executionContext?: AdapterExecutionContextType;
	}>,
): ContextResultType => {
	const {config, context, executionContext} = input;
	executionContext?.throwIfCancellationRequested();
	const startedAt = performance.now();
	const manifest = readOracleManifest(context.projectFilePath);
	const parseStartedAt = performance.now();
	const {parsed, diagnostics, sources, typeSpecs} = parseContextInputs({...input, context: context.name, manifest});
	const readParseMs = Math.round(performance.now() - parseStartedAt);
	executionContext?.throwIfCancellationRequested();
	const symbolsStartedAt = performance.now();
	const symbols = extractOracleSymbols({projectId: config.projectId, context: context.name, files: parsed, storedOnly: true});
	const symbolsMs = Math.round(performance.now() - symbolsStartedAt);
	executionContext?.throwIfCancellationRequested();
	const referencesStartedAt = performance.now();
	const useObjectTypes = typeSpecs.length > 0 || (manifest.manifest.objectTypeSpecs?.length ?? 0) > 0;
	const references = resolveOracleReferences({
		context: context.name,
		defaultSchema: manifest.canonicalSchema,
		files: symbols.analyses,
		packages: symbols.packages,
		...(useObjectTypes ? {objectTypes: buildObjectTypeHierarchy(typeSpecs)} : {}),
		storedOnly: true,
	});
	const referencesMs = Math.round(performance.now() - referencesStartedAt);
	executionContext?.throwIfCancellationRequested();
	const dependenciesStartedAt = performance.now();
	const dependencies = extractOracleDependencies({
		projectId: config.projectId,
		context: context.name,
		defaultSchema: manifest.canonicalSchema,
		files: symbols.analyses,
		packages: symbols.packages,
	});
	const dependenciesMs = Math.round(performance.now() - dependenciesStartedAt);
	executionContext?.throwIfCancellationRequested();
	debug('oracle context phases', {context: context.name, readParseMs, symbolsMs, referencesMs, dependenciesMs});
	const contextDiagnostics = [...diagnostics, ...symbols.diagnostics, ...references.diagnostics];

	return {
		symbols,
		occurrences: [...symbols.occurrences, ...references.occurrences],
		edges: dependencies.edges,
		diagnostics: contextDiagnostics,
		adapterStats: oraclePublicationStats({analyses: symbols.analyses, sources, diagnostics: contextDiagnostics}).stats,
		parseMs: Math.round(performance.now() - startedAt),
	};
};

const mergeSymbols = (contexts: readonly ContextResultType[]): readonly IndexedSymbolType[] => {
	const merged = new Map<string, IndexedSymbolType>();

	for (const symbol of contexts.flatMap((context) => context.symbols.symbols)) {
		const existing = merged.get(symbol.id);
		const contextsForSymbol = [...new Set([...(existing?.contexts ?? []), ...(symbol.contexts ?? [])])].sort();

		merged.set(symbol.id, {...(existing ?? symbol), contexts: contextsForSymbol});
	}

	return [...merged.values()].sort(
		(left, right) => left.path.localeCompare(right.path) || left.startOffset - right.startOffset || left.id.localeCompare(right.id),
	);
};

const occurrenceKey = (occurrence: IndexedOccurrenceType): string =>
	[occurrence.symbolId, occurrence.path, String(occurrence.startOffset), occurrence.role].join('\u0000');

const mergeOccurrences = (contexts: readonly ContextResultType[]): readonly IndexedOccurrenceType[] => {
	const merged = new Map<string, IndexedOccurrenceType>();

	for (const occurrence of contexts.flatMap((context) => context.occurrences)) {
		const key = occurrenceKey(occurrence);
		const existing = merged.get(key);
		const occurrenceContexts = [...new Set([...(existing?.contexts ?? []), ...(occurrence.contexts ?? [])])].sort();

		merged.set(key, {...(existing ?? occurrence), contexts: occurrenceContexts});
	}

	return [...merged.values()].sort(
		(left, right) =>
			left.path.localeCompare(right.path) ||
			left.startOffset - right.startOffset ||
			left.symbolId.localeCompare(right.symbolId) ||
			left.role.localeCompare(right.role),
	);
};

const diagnosticKey = (diagnostic: DiagnosticType): string =>
	[
		diagnostic.category,
		String(diagnostic.code),
		diagnostic.message,
		diagnostic.path ?? '',
		String(diagnostic.startLine ?? 0),
		String(diagnostic.startColumn ?? 0),
	].join('\u0000');

const mergeDiagnostics = (contexts: readonly ContextResultType[]): readonly DiagnosticType[] => {
	const merged = new Map<string, DiagnosticType>();

	for (const diagnostic of contexts.flatMap((context) => context.diagnostics)) {
		merged.set(diagnosticKey(diagnostic), diagnostic);
	}

	return [...merged.values()];
};

const build = (
	input: Readonly<{
		config: AdapterConfigType;
		scan: ScanResultType;
		parser: OracleParserBindingType['parser'];
		cache?: AdapterArtifactCacheType;
		executionContext?: AdapterExecutionContextType;
	}>,
): AdapterBuildType => {
	const {config, scan, parser, cache, executionContext} = input;
	const startedAt = performance.now();
	executionContext?.throwIfCancellationRequested();
	const contexts = config.projects.map((context) =>
		parseContext({
			config,
			context,
			scan,
			parser,
			...(cache === undefined ? {} : {cache}),
			...(executionContext === undefined ? {} : {executionContext}),
		}),
	);
	executionContext?.throwIfCancellationRequested();
	const compilerMs = contexts.reduce((total, context) => total + context.parseMs, 0);
	const extractionMs = Math.max(0, Math.round(performance.now() - startedAt) - compilerMs);
	const result = {
		files: scan.files,
		symbols: mergeSymbols(contexts),
		...mergePublicationFacts(contexts),
		occurrences: mergeOccurrences(contexts),
		dependencies: {
			edges: contexts
				.flatMap((context) => context.edges)
				.sort((left, right) => left.sourcePath.localeCompare(right.sourcePath) || left.startOffset - right.startOffset || left.id.localeCompare(right.id)),
			bindings: [],
		},
		adapterStats: mergeAdapterStats(contexts.map((context) => context.adapterStats)),
		diagnostics: mergeDiagnostics(contexts),
		compilerMs,
		extractionMs,
	};

	debug('oracle build complete', {
		files: result.files.length,
		symbols: result.symbols.length,
		occurrences: result.occurrences.length,
		dependencies: result.dependencies.edges.length,
		diagnostics: result.diagnostics.length,
		compilerMs,
		extractionMs,
	});

	return result;
};

/**
 * Proves that persisted Oracle facts still describe the current sources.
 *
 * A file whose parser output is unchanged contributes identical symbols,
 * occurrences, dependencies, and diagnostics. Cross-file resolution can only
 * differ when some parser output differs, so every changed file is re-parsed and
 * compared against the digest captured when its facts were published. Any doubt
 * returns false and forces a full extraction.
 *
 * @param input - Scan, published manifest, and artifact reader.
 * @param binding - Bound parser used to recompute changed source facts.
 * @returns True when every changed file produces its published parser output.
 */
const canReusePublishedFacts = (input: AdapterFactReuseInputType, binding: OracleParserBindingType): boolean => {
	const previous = new Map(input.publishedFiles.map((file) => [file.path, file.sha256]));

	if (previous.size !== input.scan.files.length) {
		return false;
	}

	for (const file of input.scan.files) {
		const previousSha = previous.get(file.path);

		if (previousSha === undefined) {
			return false;
		}

		if (previousSha === file.sha256) {
			continue;
		}

		let matched = false;

		for (const context of input.config.projects) {
			const manifest = readOracleManifest(context.projectFilePath);
			const inputKind = oracleInputKind(file.path, manifest.manifest);

			if (inputKind === null) {
				continue;
			}

			if (inputKind !== 'source') {
				// These inputs affect resolution across the context and have no source parser digest.
				return false;
			}

			matched = true;
			const kind = parseDigestKindOf(context.name);
			const artifact = {contentSha256: previousSha, kind};
			const stored = input.read(artifact);

			if (stored === null) {
				return false;
			}

			const source = readFileSync(file.absolutePath, 'utf8');
			const parse = binding.parser({source, path: file.path, defaultSchema: manifest.canonicalSchema});
			const typeSpecs = manifest.manifest.objectTypeSpecs === undefined ? objectTypeSpecsOf(source, file.path, manifest.canonicalSchema) : [];
			const digest = parseDigestOf(parse, typeSpecs);

			if (digest !== stored) {
				return false;
			}

			input.write({contentSha256: file.sha256, kind, payload: digest});
		}

		if (!matched) {
			return false;
		}
	}

	return true;
};

export const createOracleExtractor = (binding: OracleParserBindingType): AdapterType => ({
	id: ORACLE_EXTRACTOR_ID,
	version: ORACLE_EXTRACTOR_VERSION,
	displayName: 'Oracle 19c SQL / PL/SQL',
	discoveryText: DISCOVERY_TEXT,
	normalizeQueryName: normalizeOracleQueryName,
	limitations: LIMITATIONS,
	createWatchPlan: createOracleWatchPlan,
	scan: (config, knownPaths, executionContext): ScanResultType => {
		assertOracleParserBinding(config, binding);
		return scanOracleProject(config, knownPaths, executionContext);
	},
	build: (config, scan, cache, executionContext): AdapterBuildType => {
		assertOracleParserBinding(config, binding);
		return build({
			config,
			scan,
			parser: binding.parser,
			...(cache === undefined ? {} : {cache}),
			...(executionContext === undefined ? {} : {executionContext}),
		});
	},
	canReusePublishedFacts: (input): boolean => {
		assertOracleParserBinding(input.config, binding);
		return canReusePublishedFacts(input, binding);
	},
});

/**
 * Production Oracle 19c SQL and PL/SQL extractor.
 *
 * The adapter is static: it never opens a database connection. ANTLR lexer
 * objects stay inside per-file tokenization and only serializable facts leave.
 */
export const oracleExtractor: AdapterType = createOracleExtractor(structuralOracleParserBinding);

/**
 * Scans the configured Oracle project with the static parser binding.
 *
 * @param config - Resolved adapter configuration.
 * @param knownPaths - Files already published for this adapter.
 * @returns The deterministic scan manifest.
 */
export const scanOracleFacts = (config: AdapterConfigType, knownPaths: readonly string[] = []): ScanResultType => {
	assertOracleParserBinding(config, structuralOracleParserBinding);
	return scanOracleProject(config, knownPaths);
};

/**
 * Extracts Oracle facts with the static parser binding.
 *
 * @param config - Resolved adapter configuration.
 * @param scan - Scan manifest produced for this configuration.
 * @param cache - Optional adapter artifact cache.
 * @returns Serializable Oracle facts.
 */
export const buildOracleFacts = (config: AdapterConfigType, scan: ScanResultType, cache?: AdapterArtifactCacheType): AdapterBuildType => {
	assertOracleParserBinding(config, structuralOracleParserBinding);
	return build({config, scan, parser: structuralOracleParserBinding.parser, ...(cache === undefined ? {} : {cache})});
};

/**
 * Explicit package module for the static Oracle adapter.
 *
 * @public
 */
export const codeIndexAdapter = defineAdapter({
	manifest: {
		protocolVersion: ADAPTER_PROTOCOL_VERSION,
		id: ORACLE_EXTRACTOR_ID,
		implementationVersion: ORACLE_EXTRACTOR_VERSION,
		displayName: oracleExtractor.displayName,
	},
	create: () => ({...oracleExtractor}),
});

export {oracleParserIdentityOf, parseOracleParserId, type OracleParserIdType, type OracleParserIdentityType} from './parserIdentity.ts';
export {configForOracleParser} from './parserBinding.ts';
