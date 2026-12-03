import {type DatabaseSync} from 'node:sqlite';

import {type AdapterWatchPlanType} from '@codeindex/adapter-sdk';

import {
	type BuildLeaseType,
	type BuildStatType,
	type GenerationRowType,
	type IndexedDependencyBindingType,
	type SourceFileType,
	type StoredDependencyEdgeType,
	type SymbolSummaryType,
	type WorkingCopyIdentityType,
} from '../model.ts';
import {debugFor} from '../logging/debug.ts';
import {
	countContentVersions,
	countExtractionArtifacts as countStoredExtractionArtifacts,
	countReferences as countStoredReferences,
	databaseSizeBytes as readDatabaseSizeBytes,
	getExtractionArtifact,
	hasExtractionArtifact,
	insertContents,
	listContentHashes as listStoredContentHashes,
	listFiles as listStoredFiles,
	putExtractionArtifact,
	putExtractionArtifacts,
	pruneDeadArtifacts as pruneStoredDeadArtifacts,
	readFile,
	readFileAdapter,
	type ExtractionArtifactKeyType,
} from './databaseContent.ts';
import {
	findDependencyEdgesByTargetIdentifier,
	findDependencyEdgesByTargets,
	listDependencyBindings as listStoredDependencyBindings,
} from './databaseDependency.ts';
import {countGenerationRows, insertGenerationFacts, type GenerationFactCountsType, type GenerationFactsInputType} from './databaseFacts.ts';
import {
	commitAdapters,
	commitGeneration,
	type GenerationCommitInputType,
	type GenerationCommitType,
	type MultiGenerationCommitInputType,
} from './databaseCommit.ts';
import {publishNewGeneration} from './databasePublish.ts';
import {readWorkingCopy, type DatabaseOpenContextType} from './databaseIdentity.ts';
import {acquireLease, readLease, releaseLease, renewLease} from './databaseLease.ts';
import {explainQueryPlan, openIndexStorage, openReadOnlyIndexReader, prepareBuildStorage} from './databaseOpen.ts';
import {checkpointWal, checkpointWalSafely, type WalCheckpointType} from './databaseWal.ts';
import {type ProcessOwnerType} from './processOwnership.ts';
import {findReusableGeneration as findStoredReusableGeneration, readGeneration, readGenerationAdapters, readPublishedGeneration} from './databaseRead.ts';
import {asNumber} from './databaseRows.ts';
import {verifyDatabaseIntegrity} from './databaseIntegrity.ts';
import {readBuildStats} from './databaseFactStats.ts';
import {readWatchPlans, writeWatchPlans} from './databaseWatchPlans.ts';
import {
	listProjectContextEntries as listStoredProjectContextEntries,
	listProjectContextNames as listStoredProjectContextNames,
} from './databaseContextQueries.ts';
import {
	bindingBelongsToSymbol,
	bindingContextsFor,
	bindingDetailsForSymbols,
	bindingExposure,
	bindingSitesFor,
	busiestSymbolPath,
	definitionCountsBySymbol,
	definitionSiteById,
	definitionSitesForSymbol,
	definitionSitesForSymbols,
	findBindingCandidates,
	exactNamePresence,
	externalAliasGroup,
	outlineReexports as readOutlineReexports,
	outlineSymbols as readOutlineSymbols,
	referenceCoverage,
	referenceGroupContexts,
	referenceGroupRows,
	referenceRows,
	referenceTotals,
	symbolAncestors,
	symbolSummariesByIds,
	symbolSummaryById,
	symbolsAtPosition,
} from './databasePublicationQueries.ts';
import {IndexReader} from './databaseSnapshot.ts';
import {runSqliteOperation} from './sqliteFailure.ts';

const debug = debugFor('database');

export type {DatabaseOpenContextType} from './databaseIdentity.ts';
export type {
	GenerationCommitInputType,
	GenerationCommitType,
	AdapterCommitType,
	AdapterCommitCountsType,
	MultiGenerationCommitInputType,
} from './databaseCommit.ts';
export {BUILD_LEASE_TTL_MS} from './databaseLease.ts';
export type {WalCheckpointType} from './databaseWal.ts';

export class IndexDatabase {
	readonly #indexReader: IndexReader;
	readonly #writer: DatabaseSync | null;
	readonly #projectId: string;
	readonly #owner: ProcessOwnerType | null;
	readonly #context: DatabaseOpenContextType;
	private constructor(reader: IndexReader, writer: DatabaseSync | null, context: DatabaseOpenContextType, owner: ProcessOwnerType | null) {
		this.#indexReader = reader;
		this.#writer = writer;
		this.#projectId = context.projectId ?? 'default';
		this.#owner = owner;
		this.#context = context;
	}
	get #reader(): DatabaseSync {
		return this.#indexReader.connection;
	}
	/** Opens an index, recreating an incompatible cache.
	 * @param databasePath - SQLite file path, or `:memory:` for one connection.
	 * @param context - Working-copy and project identity.
	 * @returns The opened database.
	 */
	public static open(databasePath: string, context: DatabaseOpenContextType = {}): IndexDatabase {
		const {reader, writer, owner} = openIndexStorage(databasePath, context);
		return new IndexDatabase(new IndexReader(reader), writer, context, owner);
	}
	/**
	 * Opens a build contender without running write-side housekeeping on current storage.
	 * @param databasePath - Path of the derived index.
	 * @param context - Working-copy and project identity.
	 * @param quickCheck - Verify existing storage, recovering on corruption.
	 * @returns The opened database.
	 */
	public static openForBuild(databasePath: string, context: DatabaseOpenContextType, quickCheck = false): IndexDatabase {
		const {reader, writer, owner} = openIndexStorage(databasePath, context, {quickCheck});
		return new IndexDatabase(new IndexReader(reader), writer, context, owner);
	}
	/** Runs steady-state housekeeping after the caller has acquired the build lease. */
	public prepareBuildStorage(): void {
		prepareBuildStorage({reader: this.#reader, writer: this.#writeConnection()}, this.#context);
	}
	/** Opens an initialized index without write ownership.
	 * @param databasePath - Existing file-backed SQLite index.
	 * @param context - Workspace identity used to reject a foreign checkout.
	 * @returns Query-only database facade.
	 */
	public static openReadOnly(databasePath: string, context: DatabaseOpenContextType = {}): IndexDatabase {
		return new IndexDatabase(openReadOnlyIndexReader(databasePath, context.rootDir), null, context, null);
	}
	#writeConnection(): DatabaseSync {
		if (this.#writer === null) {
			throw new Error('Index database is read-only in this process');
		}

		return this.#writer;
	}
	public getWorkingCopy(): WorkingCopyIdentityType | null {
		return readWorkingCopy(this.#reader);
	}
	public getGeneration(id: string): GenerationRowType | null {
		return readGeneration(this.#reader, id);
	}
	public getPublishedGeneration(): GenerationRowType | null {
		return readPublishedGeneration(this.#reader);
	}
	public getWatchPlans(): readonly AdapterWatchPlanType[] {
		return readWatchPlans(this.#reader);
	}
	public putWatchPlans(plans: readonly AdapterWatchPlanType[]): void {
		runSqliteOperation('database-maintenance', () => {
			writeWatchPlans(this.#writeConnection(), plans);
		});
	}
	/**
	 * Reads per-adapter provenance for one generation.
	 *
	 * @param generationId - Candidate or published generation.
	 * @returns Adapter rows ordered by adapter identifier.
	 */
	public getGenerationAdapters(generationId: string): ReturnType<typeof readGenerationAdapters> {
		return readGenerationAdapters(this.#reader, generationId);
	}
	public findReusableGeneration(sourceHash: string, configHash: string, inputHash: string = configHash): GenerationRowType | null {
		return findStoredReusableGeneration(this.#reader, sourceHash, configHash, inputHash);
	}
	public createGeneration(
		input: Readonly<{
			id: string;
			sourceHash: string;
			configHash: string;
			inputHash?: string;
		}>,
	): void {
		runSqliteOperation('insert-facts', () => {
			this.#writeConnection()
				.prepare(
					`insert into generation (id, state, source_hash, config_hash, input_hash, started_at)
					 values (?, 'building', ?, ?, ?, ?)`,
				)
				.run(input.id, input.sourceHash, input.configHash, input.inputHash ?? input.configHash, new Date().toISOString());
		});
	}
	/**
	 * Inserts immutable content versions keyed by raw SHA-256.
	 *
	 * @param files - Authored files to read and store.
	 * @returns The number of content rows inserted.
	 */
	public insertContents(files: readonly SourceFileType[]): number {
		const inserted = insertContents(this.#writeConnection(), files);
		debug('contents inserted', {files: files.length, inserted});
		return inserted;
	}
	/**
	 * Persists one complete finalized fact set for a building generation.
	 *
	 * This is the single generation-fact storage operation. It owns FK-safe
	 * insertion order, count checks, and pre-publication validation.
	 *
	 * @param input - Files, finalized facts, dependencies, diagnostics, and hashes.
	 * @returns Persisted row counts.
	 * @throws {@link Error} When the generation is not building or validation fails.
	 */
	public insertGenerationFacts(input: GenerationFactsInputType): GenerationFactCountsType {
		debug('insert generation facts', {generationId: input.generationId, symbols: input.facts.symbols.length});
		const counts = insertGenerationFacts(this.#writeConnection(), this.#reader, input);
		debug('generation facts inserted', {generationId: input.generationId, counts});
		return counts;
	}
	public putExtractionArtifact(input: ExtractionArtifactKeyType & Readonly<{artifactJson: string}>): void {
		putExtractionArtifact(this.#writeConnection(), input);
	}
	public putExtractionArtifacts(entries: readonly (ExtractionArtifactKeyType & Readonly<{artifactJson: string}>)[]): void {
		putExtractionArtifacts(this.#writeConnection(), entries);
	}
	public getExtractionArtifact(input: ExtractionArtifactKeyType): string | null {
		return getExtractionArtifact(this.#reader, input);
	}
	public hasExtractionArtifact(input: ExtractionArtifactKeyType): boolean {
		return hasExtractionArtifact(this.#reader, input);
	}
	public pruneDeadArtifacts(): ReturnType<typeof pruneStoredDeadArtifacts> {
		return pruneStoredDeadArtifacts(this.#writeConnection());
	}
	public countRows(
		generationId: string,
		table:
			| 'file'
			| 'symbol'
			| 'symbol_name'
			| 'symbol_name_context'
			| 'symbol_name_site'
			| 'surface_binding_origin'
			| 'occurrence'
			| 'definition_site'
			| 'dependency_edge'
			| 'dependency_binding'
			| 'diagnostic'
			| 'build_stats',
	): number {
		return countGenerationRows(this.#reader, generationId, table);
	}
	public getBuildLease(): BuildLeaseType | null {
		return readLease(this.#reader, this.#projectId);
	}
	public tryAcquireBuildLease(ownerId: string, processId: number, ttlMs: number): boolean {
		return acquireLease(this.#writeConnection(), {projectId: this.#projectId, ownerId, processId, ttlMs});
	}
	public renewBuildLease(ownerId: string, ttlMs: number): boolean {
		return renewLease(this.#writeConnection(), {projectId: this.#projectId, ownerId, ttlMs});
	}
	public releaseBuildLease(ownerId: string): void {
		releaseLease(this.#writeConnection(), this.#projectId, ownerId);
	}
	/**
	 * Applies one refresh to the published generation in a single transaction.
	 *
	 * @param input - Scan manifest, facts, stages, and optional lease owner.
	 * @returns Measured stages, persisted counts, and written row groups.
	 */
	public commitGeneration(input: GenerationCommitInputType): GenerationCommitType {
		return commitGeneration({writer: this.#writeConnection(), projectId: this.#projectId}, input);
	}
	/**
	 * Applies one multi-adapter refresh to the published generation.
	 *
	 * @param input - Per-adapter contributions, combined hashes, and optional lease owner.
	 * @returns Measured stages, persisted counts, and written row groups.
	 */
	public commitAdapters(input: MultiGenerationCommitInputType): GenerationCommitType {
		return commitAdapters({writer: this.#writeConnection(), projectId: this.#projectId}, input);
	}
	public publish(
		generationId: string,
		diagnosticCount?: number,
		stages?: Readonly<{scanMs: number; compilerMs: number; extractionMs: number; insertionMs: number; verificationMs: number}>,
		ownerId?: string,
	): number {
		return publishNewGeneration(
			{writer: this.#writeConnection(), projectId: this.#projectId},
			{
				generationId,
				...(diagnosticCount === undefined ? {} : {diagnosticCount}),
				...(stages === undefined ? {} : {stages}),
				...(ownerId === undefined ? {} : {ownerId}),
			},
		);
	}
	public markFailed(generationId: string, message: string): void {
		this.#writeConnection()
			.prepare("update generation set state = 'failed', completed_at = ?, error = ? where id = ?")
			.run(new Date().toISOString(), message, generationId);
	}
	/**
	 * Deletes an unpublished candidate whose snapshot drifted during validation.
	 *
	 * Only `building` rows are removed; a published generation is never touched.
	 *
	 * @param generationId - Candidate generation identifier.
	 */
	public discardBuildingGeneration(generationId: string): void {
		this.#writeConnection().prepare("delete from generation where id = ? and state = 'building'").run(generationId);
	}
	public verifyIntegrity(): void {
		verifyDatabaseIntegrity(this.#reader);
	}
	/**
	 * Runs one read against a single WAL snapshot.
	 *
	 * @param action - Read-only work over the reader connection.
	 * @returns The action's value.
	 */
	public readSnapshot<ValueType>(action: () => ValueType): ValueType {
		return this.#indexReader.snapshot(this.#writer, action);
	}
	public listBuildStats(generationId: string): readonly BuildStatType[] {
		return readBuildStats(this.#reader, generationId);
	}
	public getFile(generationId: string, filePath: string): SourceFileType | null {
		return readFile(this.#reader, generationId, filePath);
	}
	public fileAdapter(generationId: string, filePath: string): string | null {
		return readFileAdapter(this.#reader, generationId, filePath);
	}
	public listFiles(generationId: string, adapterId?: string): readonly Readonly<{path: string; sha256: string}>[] {
		return listStoredFiles(this.#reader, generationId, adapterId);
	}
	public busiestSymbolPath(generationId: string): string | null {
		return busiestSymbolPath(this.#reader, generationId);
	}
	public listProjectContextNames(generationId: string): readonly string[] {
		return listStoredProjectContextNames(this.#reader, generationId);
	}
	public listProjectContextEntries(generationId: string): ReturnType<typeof listStoredProjectContextEntries> {
		return listStoredProjectContextEntries(this.#reader, generationId);
	}
	public getSymbol(generationId: string, id: string): SymbolSummaryType | null {
		return symbolSummaryById(this.#reader, generationId, id);
	}
	public symbolAncestors(generationId: string, id: string): readonly SymbolSummaryType[] {
		return symbolAncestors(this.#reader, generationId, id);
	}
	public symbolsAtPosition(input: Readonly<{generationId: string; path: string; line: number; column: number | null}>): ReturnType<typeof symbolsAtPosition> {
		return symbolsAtPosition(this.#reader, input);
	}
	public findBindingCandidates(input: Parameters<typeof findBindingCandidates>[1]): ReturnType<typeof findBindingCandidates> {
		return findBindingCandidates(this.#reader, input);
	}
	public exactNamePresence(input: Parameters<typeof exactNamePresence>[1]): ReturnType<typeof exactNamePresence> {
		return exactNamePresence(this.#reader, input);
	}
	public bindingDetails(input: Parameters<typeof bindingDetailsForSymbols>[1]): ReturnType<typeof bindingDetailsForSymbols> {
		return bindingDetailsForSymbols(this.#reader, input);
	}
	public symbolSummaries(generationId: string, symbolIds: readonly string[]): ReturnType<typeof symbolSummariesByIds> {
		return symbolSummariesByIds(this.#reader, generationId, symbolIds);
	}
	public bindingContexts(generationId: string, bindingIds: readonly string[]): ReturnType<typeof bindingContextsFor> {
		return bindingContextsFor(this.#reader, generationId, bindingIds);
	}
	public bindingSites(generationId: string, bindingIds: readonly string[]): ReturnType<typeof bindingSitesFor> {
		return bindingSitesFor(this.#reader, generationId, bindingIds);
	}
	public definitionSites(input: Parameters<typeof definitionSitesForSymbols>[1]): ReturnType<typeof definitionSitesForSymbols> {
		return definitionSitesForSymbols(this.#reader, input);
	}
	public definitionSitesForSymbol(generationId: string, symbolId: string): ReturnType<typeof definitionSitesForSymbol> {
		return definitionSitesForSymbol(this.#reader, generationId, symbolId);
	}
	public definitionSite(generationId: string, symbolId: string, siteId: string): ReturnType<typeof definitionSiteById> {
		return definitionSiteById(this.#reader, generationId, symbolId, siteId);
	}
	public bindingBelongsToSymbol(generationId: string, symbolId: string, bindingId: string): boolean {
		return bindingBelongsToSymbol(this.#reader, generationId, symbolId, bindingId);
	}
	public bindingExposure(generationId: string, bindingId: string, context?: string): ReturnType<typeof bindingExposure> {
		return bindingExposure(this.#reader, generationId, bindingId, context);
	}
	public outlineSymbols(input: Parameters<typeof readOutlineSymbols>[1]): ReturnType<typeof readOutlineSymbols> {
		debug('list outline', {generationId: input.generationId, path: input.path, kinds: input.kinds, limit: input.limit, offset: input.offset});
		return readOutlineSymbols(this.#reader, input);
	}
	public outlineReexports(generationId: string, pathName: string): ReturnType<typeof readOutlineReexports> {
		return readOutlineReexports(this.#reader, generationId, pathName);
	}
	public findReferenceRows(input: Parameters<typeof referenceRows>[1]): ReturnType<typeof referenceRows> {
		return referenceRows(this.#reader, input);
	}
	public referenceCoverage(input: Parameters<typeof referenceCoverage>[1]): ReturnType<typeof referenceCoverage> {
		return referenceCoverage(this.#reader, input);
	}
	public referenceTotals(input: Parameters<typeof referenceTotals>[1]): ReturnType<typeof referenceTotals> {
		return referenceTotals(this.#reader, input);
	}
	public referenceGroupRows(input: Parameters<typeof referenceGroupRows>[1]): ReturnType<typeof referenceGroupRows> {
		return referenceGroupRows(this.#reader, input);
	}
	public referenceGroupContexts(input: Parameters<typeof referenceGroupContexts>[1]): ReturnType<typeof referenceGroupContexts> {
		return referenceGroupContexts(this.#reader, input);
	}
	public definitionCountsBySymbol(generationId: string, symbolIds: readonly string[]): ReturnType<typeof definitionCountsBySymbol> {
		return definitionCountsBySymbol(this.#reader, generationId, symbolIds);
	}
	public externalAliasGroup(generationId: string, symbolId: string, adapter?: string): ReturnType<typeof externalAliasGroup> {
		return externalAliasGroup(this.#reader, generationId, symbolId, adapter);
	}
	public findDependencyEdgesByTargetIdentifier(
		generationId: string,
		targetIdentifier: string,
		filter: Parameters<typeof findDependencyEdgesByTargetIdentifier>[3] = {},
	): readonly StoredDependencyEdgeType[] {
		return findDependencyEdgesByTargetIdentifier(this.#reader, generationId, targetIdentifier, filter);
	}
	public findDependencyEdgesByTargets(
		generationId: string,
		targetPaths: readonly string[],
		filter: Parameters<typeof findDependencyEdgesByTargets>[3] = {},
	): readonly StoredDependencyEdgeType[] {
		return findDependencyEdgesByTargets(this.#reader, generationId, targetPaths, filter);
	}
	public listDependencyBindings(generationId: string, edgeIds: readonly string[]): readonly IndexedDependencyBindingType[] {
		return listStoredDependencyBindings(this.#reader, generationId, edgeIds);
	}
	public countReferences(generationId: string, symbolId: string): number {
		return countStoredReferences(this.#reader, generationId, symbolId);
	}
	public explainQueryPlan(sql: string, parameters: readonly (string | number)[] = []): readonly string[] {
		return explainQueryPlan(this.#reader, sql, parameters);
	}
	public databaseSizeBytes(): number {
		return readDatabaseSizeBytes(this.#reader);
	}
	/**
	 * Applies the declared WAL policy and reclaims the write-ahead log.
	 *
	 * @returns The measured passive or truncating checkpoint state.
	 */
	public checkpoint(): WalCheckpointType {
		const state = checkpointWal(this.#writeConnection());
		debug('wal checkpoint', state);
		return state;
	}
	/** @returns A non-throwing bounded WAL checkpoint result. */
	public tryCheckpoint(): ReturnType<typeof checkpointWalSafely> {
		return checkpointWalSafely(() => this.checkpoint());
	}
	public contentVersionCount(): number {
		return countContentVersions(this.#reader);
	}
	public contentHashes(): readonly string[] {
		return listStoredContentHashes(this.#reader);
	}
	public extractionArtifactCount(): number {
		return countStoredExtractionArtifacts(this.#reader);
	}
	/** @returns Retained published and superseded generation rows. */
	public generationCount(): number {
		const row = this.#reader.prepare('select count(*) as total from generation').get();
		return row === undefined ? 0 : asNumber(row, 'total');
	}
	public close(): void {
		debug('close database');
		try {
			if (this.#writer === null || this.#reader !== this.#writer) {
				this.#reader.close();
			}
			if (this.#writer !== null) {
				try {
					this.checkpoint();
				} catch (error) {
					debug('wal checkpoint on close failed', {message: error instanceof Error ? error.message : String(error)});
				}
				this.#writer.close();
			}
		} finally {
			this.#owner?.release();
		}
	}
}
