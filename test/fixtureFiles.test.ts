import {existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {afterEach, describe, expect, it} from 'vitest';
import {copyFixture} from './helpers/fixtureFiles.ts';

describe('copyFixture', () => {
	let cleanup: (() => void) | undefined;

	afterEach(() => {
		cleanup?.();
		cleanup = undefined;
	});

	const sourceFixture = (): string => {
		const temporaryRoot = mkdtempSync(path.join(tmpdir(), 'code-index-fixture-files-'));
		const source = path.join(temporaryRoot, 'source');
		mkdirSync(source, {recursive: true});
		cleanup = (): void => {
			rmSync(temporaryRoot, {recursive: true, force: true});
		};
		return source;
	};

	it('materializes nested manifest and lockfile templates', () => {
		const source = sourceFixture();
		const destination = path.join(path.dirname(source), 'workspace');
		mkdirSync(path.join(source, 'vendor', 'package'), {recursive: true});
		writeFileSync(path.join(source, 'package.json.fixture'), '{"name":"fixture"}\n');
		writeFileSync(path.join(source, 'pnpm-lock.yaml.fixture'), "lockfileVersion: '9.0'\n");
		writeFileSync(path.join(source, 'vendor', 'package', 'package.json.fixture'), '{"name":"dependency"}\n');
		writeFileSync(path.join(source, 'tsconfig.json'), '{}\n');

		copyFixture(source, destination);

		expect(readFileSync(path.join(destination, 'package.json'), 'utf8')).toBe('{"name":"fixture"}\n');
		expect(readFileSync(path.join(destination, 'pnpm-lock.yaml'), 'utf8')).toBe("lockfileVersion: '9.0'\n");
		expect(readFileSync(path.join(destination, 'vendor', 'package', 'package.json'), 'utf8')).toBe('{"name":"dependency"}\n');
		expect(readFileSync(path.join(destination, 'tsconfig.json'), 'utf8')).toBe('{}\n');
		expect(existsSync(path.join(destination, 'package.json.fixture'))).toBe(false);
	});

	it('rejects a raw manifest or lockfile in the source fixture', () => {
		const source = sourceFixture();
		const destination = path.join(path.dirname(source), 'workspace');
		writeFileSync(path.join(source, 'package.json'), '{"name":"raw"}\n');

		expect(() => {
			copyFixture(source, destination);
		}).toThrow(/must use the \.fixture suffix/u);
	});

	it('rejects a template that collides with a plain file', () => {
		const source = sourceFixture();
		const destination = path.join(path.dirname(source), 'workspace');
		writeFileSync(path.join(source, 'notes.txt'), 'plain\n');
		writeFileSync(path.join(source, 'notes.txt.fixture'), 'template\n');

		expect(() => {
			copyFixture(source, destination);
		}).toThrow(/collides with an existing file/u);
	});
});
