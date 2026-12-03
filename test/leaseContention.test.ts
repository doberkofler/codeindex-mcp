import {cpSync, existsSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {setTimeout as delay} from 'node:timers/promises';
import {Client} from '@modelcontextprotocol/client';
import {afterEach, describe, expect, it} from 'vitest';
import {verifyPublishedIndex} from '../src/core/generation/verifyIndex.ts';
import {IndexDatabase} from '../src/core/storage/database.ts';
import {BUILD_LEASE_TTL_MS} from '../src/core/storage/databaseLease.ts';
import {type EnvelopeType, textOf} from './helpers/mcpConnection.ts';
import {type ProcessExitType, TappedStdioTransport} from './helpers/tappedStdioTransport.ts';

const DIST_ENTRY = path.resolve(import.meta.dirname, '..', 'dist', 'mcp.mjs');
const POLL_INTERVAL_MS = 20;
const WAIT_TIMEOUT_MS = 30_000;
const EXTENDED_LEASE_MS = 60_000;
const LEGACY_OBSERVER_WINDOW_MS = 15_500;
const WRITER_TIMEOUT_WINDOW_MS = 5500;
const FIXTURE_FILE_COUNT = 1200;
const SOURCE_FILES = 4;
const CONTENTION_SYMBOL = 'leaseContention1199';
const TAKEOVER_SYMBOL = 'afterLeaseTakeover';

type LeaseType = Readonly<{
	ownerId: string;
	processId: number;
	acquiredAt: string;
	heartbeatAt: string;
	expiresAt: string;
}>;

type StatusType = Readonly<{
	ready: boolean;
	state: string;
	refresh: string;
	generationId: string | null;
	revision: number | null;
	counts: Readonly<{files: number; symbols: number}>;
	lease: LeaseType | null;
}>;

type StatusEnvelopeType = EnvelopeType & Readonly<{data: StatusType}>;
type SymbolItemType = Readonly<{symbolId: string; name: string; path: string}>;
type SymbolEnvelopeType = EnvelopeType & Readonly<{data: {items: readonly SymbolItemType[]}}>;

type WorkspaceType = Readonly<{root: string; database: string; cleanup: () => void}>;

type ProcessType = Readonly<{
	client: Client;
	transport: TappedStdioTransport;
	stop: () => Promise<ProcessExitType>;
}>;

type GenerationStateType = Readonly<{id: string; state: string}>;

type LiveBuildType = Readonly<{owner: ProcessType; pid: number; lease: LeaseType}>;
type PublicationSeedType = Readonly<{generationId: string; revision: number; symbolId: string}>;

const envelopeOf = (result: Readonly<{content: readonly {type: string; text?: string}[]}>): EnvelopeType => JSON.parse(textOf(result)) as EnvelopeType;

const waitFor = async <T>(label: string, attempt: () => Promise<T | null> | T | null, startedAt = Date.now()): Promise<T> => {
	const value = await attempt();

	if (value !== null) {
		return value;
	}

	if (Date.now() - startedAt >= WAIT_TIMEOUT_MS) {
		throw new Error(`Timed out waiting for ${label}`);
	}

	await delay(POLL_INTERVAL_MS);
	return waitFor(label, attempt, startedAt);
};

const createWorkspace = (): WorkspaceType => {
	const temporaryRoot = mkdtempSync(path.join(tmpdir(), 'code-index-lease-'));
	const root = path.join(temporaryRoot, 'workspace');

	cpSync(path.join(import.meta.dirname, 'fixtures', 'simple-project'), root, {recursive: true});

	return {
		root,
		database: path.join(temporaryRoot, 'index.sqlite'),
		cleanup: (): void => {
			rmSync(temporaryRoot, {recursive: true, force: true});
		},
	};
};

const processEnvironmentOf = (workspace: WorkspaceType): Record<string, string> => {
	const {PATH, HOME} = process.env;

	return {
		PATH: PATH ?? '',
		HOME: HOME ?? '',
		CODE_INDEX_ROOT: workspace.root,
		CODE_INDEX_PROJECT_FILE: path.join(workspace.root, 'tsconfig.json'),
		CODE_INDEX_DATABASE: workspace.database,
		CODE_INDEX_ANALYTICS: 'false',
		CODE_INDEX_ANALYTICS_PATH: path.join(path.dirname(workspace.database), 'analytics', 'events.jsonl'),
		CODE_INDEX_LOG_LEVEL: 'info',
	};
};

const openProcess = async (workspace: WorkspaceType, configPath?: string): Promise<ProcessType> => {
	if (!existsSync(DIST_ENTRY)) {
		throw new Error(`Built MCP entry is missing: ${DIST_ENTRY}. Run pnpm build first.`);
	}

	const transport = new TappedStdioTransport({
		command: process.execPath,
		args: configPath === undefined ? [DIST_ENTRY] : [DIST_ENTRY, '--config', configPath],
		env: processEnvironmentOf(workspace),
		cwd: workspace.root,
	});
	const client = new Client({name: 'code-index-lease-test', version: '0.1.0'});

	await client.connect(transport);

	return {
		client,
		transport,
		stop: async (): Promise<ProcessExitType> => {
			await client.close();
			return transport.exit;
		},
	};
};

const statusOf = async (client: Client): Promise<StatusType> => {
	const envelope = envelopeOf(await client.callTool({name: 'index_status', arguments: {detail: 'full'}}));

	if (!envelope.ok) {
		throw new Error(`index_status failed: ${envelope.error?.code ?? 'unknown'}`);
	}

	return (envelope as StatusEnvelopeType).data;
};

const waitForStatus = async (client: Client, predicate: (status: StatusType) => boolean, label: string): Promise<StatusType> => {
	const status = await waitFor(label, async () => {
		try {
			const current = await statusOf(client);

			return predicate(current) ? current : null;
		} catch {
			return null;
		}
	});

	return status;
};

const symbolsOf = async (client: Client, query: string): Promise<readonly SymbolItemType[]> => {
	const envelope = envelopeOf(await client.callTool({name: 'find_symbol', arguments: {query, limit: 20}}));

	if (!envelope.ok) {
		throw new Error(`find_symbol failed: ${envelope.error?.code ?? 'unknown'}`);
	}

	return (envelope as SymbolEnvelopeType).data.items;
};

const inspectorOf = (workspace: WorkspaceType): DatabaseSync => {
	const database = new DatabaseSync(workspace.database);

	database.exec('pragma busy_timeout = 5000');
	return database;
};

const leaseRows = (inspector: DatabaseSync): readonly LeaseType[] =>
	inspector
		.prepare('select owner_id, process_id, acquired_at, heartbeat_at, expires_at from build_lease')
		.all()
		.map((row) => ({
			ownerId: String(row['owner_id']),
			processId: Number(row['process_id']),
			acquiredAt: String(row['acquired_at']),
			heartbeatAt: String(row['heartbeat_at']),
			expiresAt: String(row['expires_at']),
		}));

const generationRows = (inspector: DatabaseSync): readonly GenerationStateType[] =>
	inspector
		.prepare('select id, state from generation order by started_at')
		.all()
		.map((row) => ({id: String(row['id']), state: String(row['state'])}));

const onlyLease = (inspector: DatabaseSync): LeaseType => {
	const leases = leaseRows(inspector);
	const lease = leases.at(0);
	if (leases.length !== 1 || lease === undefined) {
		throw new Error('Expected exactly one build lease');
	}
	return lease;
};

const assertPublishedGenerationConsistent = (inspector: DatabaseSync, generationId: string): void => {
	const databasePath = inspector.location();
	if (databasePath === null) {
		throw new Error('Expected file-backed storage');
	}

	const database = IndexDatabase.openReadOnly(databasePath);
	try {
		const published = database.getPublishedGeneration();
		if (published === null) {
			throw new Error('Expected a published generation');
		}
		expect(verifyPublishedIndex(database, published)).toMatchObject({generationId, integrity: 'ok', metadataMatches: true});
	} finally {
		database.close();
	}
};

const writeContentionSources = (workspace: WorkspaceType): void => {
	for (let index = 0; index < FIXTURE_FILE_COUNT; index += 1) {
		const name = `leaseContention${String(index)}`;
		const source = `export interface ${name} { value: string }\nexport const ${name} = (value: string): string => value;\nexport type ${name}Type = ${name};\n`;

		writeFileSync(path.join(workspace.root, 'src', `lease-contention-${String(index)}.ts`), source);
	}
};

const seedPublication = async (workspace: WorkspaceType, configPath?: string): Promise<PublicationSeedType> => {
	const process = await openProcess(workspace, configPath);

	try {
		const status = await waitForStatus(process.client, (current) => current.ready && current.refresh === 'current', 'seed publication');
		const symbols = await symbolsOf(process.client, 'formatUser');
		const symbol = symbols.at(0);

		if (status.generationId === null || status.revision === null || symbol === undefined) {
			throw new Error('Seed publication did not expose the anchor generation and symbol');
		}

		return {generationId: status.generationId, revision: status.revision, symbolId: symbol.symbolId};
	} finally {
		await process.stop();
	}
};

const createExtractionGate = (workspace: WorkspaceType): string => {
	const directory = path.dirname(workspace.database);
	const configPath = path.join(directory, 'codeindex.json');
	writeFileSync(configPath, JSON.stringify({extractor: {id: 'typescript', module: './gatedAdapter.mjs'}}));
	writeFileSync(
		path.join(directory, 'gatedAdapter.mjs'),
		`
			import {existsSync, writeFileSync} from 'node:fs';
			import {codeIndexAdapter as typescript} from ${JSON.stringify(import.meta.resolve('@codeindex/adapter-typescript'))};

			export const codeIndexAdapter = {
				manifest: typescript.manifest,
				create() {
					const adapter = typescript.create();
					return {
						...adapter,
						build(...args) {
							const gate = new URL('./hold-extraction', import.meta.url);
							if (existsSync(gate)) {
								writeFileSync(new URL('./extracting-' + process.pid, import.meta.url), '');
								const signal = new Int32Array(new SharedArrayBuffer(4));
								while (existsSync(gate)) {
									Atomics.wait(signal, 0, 0, 20);
								}
							}
							return adapter.build(...args);
						},
					};
				},
			};
		`,
	);
	return configPath;
};

const assertContenderReadsUntilCommit = async (reader: ProcessType, seed: PublicationSeedType, transactionStartedAt: number): Promise<void> => {
	const waiting = await waitForStatus(
		reader.client,
		(status) => status.refresh === 'building' && status.lease?.ownerId === 'publication-owner',
		'contender reading during publication',
	);
	expect(waiting).toMatchObject({ready: true, generationId: seed.generationId, revision: seed.revision});
	const symbols = await symbolsOf(reader.client, 'formatUser');
	expect(symbols.map(({symbolId}) => symbolId)).toContain(seed.symbolId);
	await delay(Math.max(0, WRITER_TIMEOUT_WINDOW_MS - (performance.now() - transactionStartedAt)));
	await expect(statusOf(reader.client)).resolves.toMatchObject({refresh: 'building', revision: seed.revision});
};

const startFrozenOwner = async (workspace: WorkspaceType, inspector: DatabaseSync): Promise<LiveBuildType> => {
	const owner = await openProcess(workspace);
	const {pid} = owner.transport;

	try {
		if (pid === null) {
			throw new Error('Owner process did not start');
		}

		const lease = await waitFor('owner build', () => {
			const leases = leaseRows(inspector);
			const current = leases.at(0);

			if (leases.length !== 1 || current === undefined || current.processId !== pid) {
				return null;
			}

			return current;
		});

		// Revisions are applied in one transaction, so there is no partial
		// generation to observe. Freeze the owner while it is still extracting.
		await delay(300);

		if (!owner.transport.signal('SIGSTOP')) {
			throw new Error('Could not stop the owner process');
		}

		return {owner, pid, lease};
	} catch (error) {
		owner.transport.signal('SIGKILL');
		await owner.stop();
		throw error;
	}
};

const assertReaderServesPublishedGeneration = async (
	reader: ProcessType,
	inspector: DatabaseSync,
	live: LiveBuildType,
	generationId: string,
): Promise<void> => {
	const status = await waitForStatus(
		reader.client,
		(current) => current.refresh === 'building' && current.lease?.ownerId === live.lease.ownerId,
		'reader waiting on the owner lease',
	);
	const anchorSymbols = await symbolsOf(reader.client, 'formatUser');
	const unpublishedSymbols = await symbolsOf(reader.client, CONTENTION_SYMBOL);

	expect(status).toMatchObject({ready: true, generationId, counts: {files: SOURCE_FILES}});
	expect(status.lease).toMatchObject({ownerId: live.lease.ownerId, processId: live.pid});
	expect(anchorSymbols.map((item) => item.name)).toContain('formatUser');
	expect(unpublishedSymbols).toStrictEqual([]);
	expect(leaseRows(inspector)).toHaveLength(1);
};

const assertBlockedReader = async (reader: ProcessType, inspector: DatabaseSync, lease: LeaseType, seed: PublicationSeedType): Promise<void> => {
	await waitForStatus(reader.client, (status) => status.refresh === 'building' && status.lease?.ownerId === lease.ownerId, 'initial lease');

	// The gate holds the extraction event loop until the test explicitly releases it.
	await delay(BUILD_LEASE_TTL_MS);
	const renewed = onlyLease(inspector);
	expect(renewed).toMatchObject({ownerId: lease.ownerId, processId: lease.processId});
	expect(renewed.heartbeatAt).not.toBe(lease.heartbeatAt);
	await expect(statusOf(reader.client)).resolves.toMatchObject({ready: true, refresh: 'building', revision: seed.revision});
	await expect(symbolsOf(reader.client, 'formatUser')).resolves.toContainEqual(expect.objectContaining({symbolId: seed.symbolId}));
	await expect(symbolsOf(reader.client, TAKEOVER_SYMBOL)).resolves.toStrictEqual([]);
};

const assertDeadOwnerTakeover = async (reader: ProcessType, inspector: DatabaseSync, lease: LeaseType, seed: PublicationSeedType): Promise<void> => {
	const deadLease = onlyLease(inspector);
	expect(deadLease.ownerId).toBe(lease.ownerId);
	const databasePath = inspector.location();
	if (databasePath === null) {
		throw new Error('Expected file-backed storage');
	}
	const marker = path.join(path.dirname(databasePath), `extracting-${String(reader.transport.pid)}`);
	await waitFor('reader entering extraction after lease expiration', () => (existsSync(marker) ? true : null));
	const successor = onlyLease(inspector);
	expect(successor.processId).toBe(reader.transport.pid);
	expect(Date.parse(successor.acquiredAt)).toBeGreaterThanOrEqual(Date.parse(deadLease.expiresAt));
	expect(generationRows(inspector)).toStrictEqual([{id: seed.generationId, state: 'published'}]);
	await expect(statusOf(reader.client)).resolves.toMatchObject({ready: true, refresh: 'building', revision: seed.revision});
};

const assertTakeoverPublished = async (reader: ProcessType, inspector: DatabaseSync, seed: PublicationSeedType): Promise<void> => {
	await waitForStatus(reader.client, (status) => status.refresh === 'current' && status.revision === seed.revision + 1, 'takeover publication');
	await expect(symbolsOf(reader.client, TAKEOVER_SYMBOL)).resolves.toContainEqual(expect.objectContaining({name: TAKEOVER_SYMBOL}));
	expect(leaseRows(inspector)).toStrictEqual([]);
	assertPublishedGenerationConsistent(inspector, seed.generationId);
};

describe('build lease contention', () => {
	let workspace: WorkspaceType | undefined;
	let inspector: DatabaseSync | undefined;
	let owner: ProcessType | undefined;
	let reader: ProcessType | undefined;

	afterEach(async () => {
		owner?.transport.signal('SIGKILL');
		await owner?.stop();
		await reader?.stop();
		inspector?.close();
		workspace?.cleanup();
		owner = undefined;
		reader = undefined;
		inspector = undefined;
		workspace = undefined;
	});

	it('starts a contender and serves the published revision while the owner holds the writer lock', async () => {
		workspace = createWorkspace();
		const seed = await seedPublication(workspace);
		const database = inspectorOf(workspace);
		inspector = database;
		const heldAt = new Date();
		database.prepare('insert into build_lease values (?, ?, ?, ?, ?, ?)').run(
			// Use the same project identity the MCP configuration derives.
			String(database.prepare('select id from indexed_project').get()?.['id']),
			'publication-owner',
			process.pid,
			heldAt.toISOString(),
			heldAt.toISOString(),
			new Date(heldAt.getTime() + WRITER_TIMEOUT_WINDOW_MS / 2).toISOString(),
		);
		database.exec('begin immediate');

		try {
			const transactionStartedAt = performance.now();
			database.prepare('update generation set revision = revision + 1 where id = ?').run(seed.generationId);
			database.exec('update generation_adapter set revision = revision + 1');
			reader = await openProcess(workspace);
			await assertContenderReadsUntilCommit(reader, seed, transactionStartedAt);
			database.exec('commit');
		} finally {
			if (database.isTransaction) {
				database.exec('rollback');
			}
		}

		await waitForStatus(reader.client, (status) => status.refresh === 'current' && status.revision === seed.revision + 1, 'contender observing publication');
		expect(reader.transport.stderr).not.toContain('refresh_failed');
	});

	it('keeps a synchronously blocked extractor exclusive past the lease TTL and takes over after owner exit', async () => {
		workspace = createWorkspace();
		const directory = path.dirname(workspace.database);
		const configPath = createExtractionGate(workspace);
		const seed = await seedPublication(workspace, configPath);
		const database = inspectorOf(workspace);
		inspector = database;
		const gatePath = path.join(directory, 'hold-extraction');
		writeFileSync(gatePath, '');
		writeFileSync(path.join(workspace.root, 'src', 'lease-takeover.ts'), `export const ${TAKEOVER_SYMBOL} = 1;\n`);

		owner = await openProcess(workspace, configPath);
		const ownerMarker = path.join(directory, `extracting-${String(owner.transport.pid)}`);
		await waitFor('owner entering synchronous extraction', () => (existsSync(ownerMarker) ? true : null));
		const lease = onlyLease(database);
		expect(lease.processId).toBe(owner.transport.pid);

		reader = await openProcess(workspace, configPath);
		await assertBlockedReader(reader, database, lease, seed);
		expect(existsSync(path.join(directory, `extracting-${String(reader.transport.pid)}`))).toBe(false);

		await owner.transport.terminate('SIGKILL');
		await assertDeadOwnerTakeover(reader, database, lease, seed);
		rmSync(gatePath);
		await assertTakeoverPublished(reader, database, seed);
	});

	it('observes one in-place publication after a valid lease outlives the legacy deadline', async () => {
		workspace = createWorkspace();
		const seed = await seedPublication(workspace);
		writeContentionSources(workspace);

		const database = inspectorOf(workspace);
		inspector = database;

		const live = await startFrozenOwner(workspace, database);
		({owner} = live);
		reader = await openProcess(workspace);
		await assertReaderServesPublishedGeneration(reader, database, live, seed.generationId);

		database
			.prepare('update build_lease set expires_at = ? where owner_id = ?')
			.run(new Date(Date.now() + EXTENDED_LEASE_MS).toISOString(), live.lease.ownerId);
		await delay(LEGACY_OBSERVER_WINDOW_MS);

		const waiting = await statusOf(reader.client);
		expect(waiting).toMatchObject({refresh: 'building', generationId: seed.generationId, revision: seed.revision});
		expect(leaseRows(database)).toHaveLength(1);
		expect(reader.transport.stderr).not.toContain('refresh_failed');

		expect(owner.transport.signal('SIGCONT')).toBe(true);
		const published = await waitForStatus(
			reader.client,
			(status) => status.refresh === 'current' && status.revision === seed.revision + 1,
			'external publication',
		);
		expect(published).toMatchObject({generationId: seed.generationId, counts: {files: SOURCE_FILES + FIXTURE_FILE_COUNT}});
		expect(generationRows(database)).toStrictEqual([{id: seed.generationId, state: 'published'}]);
		await waitFor('owner lease release', () => (leaseRows(database).length === 0 ? true : null));
		expect(reader.transport.stderr).not.toContain('refresh_failed');
		assertPublishedGenerationConsistent(database, seed.generationId);
	});
});
