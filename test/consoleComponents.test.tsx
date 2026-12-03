// @vitest-environment jsdom
import {cleanup, screen} from '@testing-library/react';
import {userEvent} from '@testing-library/user-event';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {BarList} from '../src/ui/console/components/BarList.tsx';
import {MetricCard} from '../src/ui/console/components/MetricCard.tsx';
import {StatusChip} from '../src/ui/console/components/StatusChip.tsx';
import {TimeSeriesChart} from '../src/ui/console/components/TimeSeriesChart.tsx';
import {ToolDialog} from '../src/ui/console/components/ToolDialog.tsx';
import {createConsoleTheme} from '../src/ui/console/theme.ts';
import {installBrowserStubs, renderWithProviders, statusOf, timestamp, toolOf} from './helpers/consoleUi.tsx';

const {restoreOverlayTrigger} = vi.hoisted(() => ({restoreOverlayTrigger: vi.fn<() => void>()}));

vi.mock(import('../src/ui/console/overlayFocus.ts'), () => ({
	rememberOverlayTrigger: vi.fn<(fallback?: Element | null) => void>(),
	restoreOverlayTrigger,
}));

const chartSeries = [
	{
		label: 'Tool calls',
		color: '#14b8a6',
		points: [
			{x: Date.parse('2026-10-24T10:00:00.000Z'), y: 2},
			{x: Date.parse('2026-10-24T10:15:00.000Z'), y: 5},
		],
		fill: true,
	},
	{
		label: 'Errors',
		color: '#ef4444',
		points: [{x: Date.parse('2026-10-24T10:15:00.000Z'), y: 1}],
	},
];

const {freshness, scope} = statusOf();
const updatingFreshness = {...freshness, state: 'updating'} as const;
const dirtyScope = {
	...scope,
	adapters: scope.adapters.map((adapter) => ({...adapter, freshness: {...adapter.freshness, state: 'updating' as const}})),
};
const activity = {reason: 'change', force: false, adapterIds: ['typescript'], adapterId: 'typescript', startedAt: timestamp} as const;

describe('console presentational components', () => {
	afterEach(cleanup);

	it('renders bar rows and both empty labels', () => {
		const {rerender} = renderWithProviders(<BarList items={[]} />);
		expect(screen.getByText('No data')).not.toBeNull();

		rerender(<BarList items={[]} emptyLabel="Nothing measured" />);
		expect(screen.getByText('Nothing measured')).not.toBeNull();

		rerender(
			<BarList
				items={[
					{label: 'scan', value: 10, display: '10 ms', color: 'secondary'},
					{label: 'extract', value: 5, display: '5 ms'},
				]}
			/>,
		);
		expect(screen.getByText('scan')).not.toBeNull();
		expect(screen.getByText('extract')).not.toBeNull();
		expect(screen.getAllByRole('progressbar')).toHaveLength(2);
	});

	it('renders metric cards with and without hints', () => {
		const {rerender} = renderWithProviders(<MetricCard label="Files" value="12" icon={<span>icon</span>} />);
		expect(screen.getByText('Files')).not.toBeNull();
		expect(screen.getByText('12')).not.toBeNull();
		expect(screen.queryByText('hint')).toBeNull();

		rerender(<MetricCard label="Symbols" value="34" hint="hint" icon={<span>icon</span>} accent="secondary" />);
		expect(screen.getByText('hint')).not.toBeNull();
	});

	it.each([
		['Live and current', statusOf(), false],
		['Update queued', statusOf({freshness: updatingFreshness}), false],
		['Update queued · TypeScript / JavaScript', statusOf({freshness: updatingFreshness, scope: dirtyScope}), false],
		['Update queued · TypeScript / JavaScript', statusOf({building: true, activity: {...activity, phase: 'waiting', adapterId: null}}), false],
		['Update queued · workspace', statusOf({activity: {...activity, phase: 'waiting', adapterId: null, adapterIds: null}}), false],
		['Update queued · 2 adapters', statusOf({activity: {...activity, phase: 'waiting', adapterId: null, adapterIds: ['typescript', 'oracle']}}), false],
		['Scanning TypeScript / JavaScript', statusOf({activity: {...activity, phase: 'scanning'}}), true],
		['Indexing oracle', statusOf({activity: {...activity, phase: 'building', adapterId: 'oracle'}}), true],
		['Publishing workspace index', statusOf({activity: {...activity, phase: 'publishing', adapterId: null}}), true],
		['Update in progress', statusOf({state: 'building', building: true}), true],
		['Stale', statusOf({freshness: {...freshness, state: 'stale'}}), false],
		['Index unavailable', statusOf({state: 'absent', freshness: {...freshness, state: 'unknown'}}), false],
	] as const)('renders the status chip "%s" with a spinner only for active work', (label, status, running) => {
		renderWithProviders(<StatusChip status={status} />);

		expect(screen.getByText(label)).not.toBeNull();
		expect(screen.queryAllByRole('progressbar', {hidden: true})).toHaveLength(running ? 1 : 0);
	});

	it('renders empty and populated time series charts', () => {
		const {rerender} = renderWithProviders(<TimeSeriesChart series={[]} />);
		expect(screen.getByText('No data in this window')).not.toBeNull();

		rerender(<TimeSeriesChart series={[]} emptyLabel="No build events" />);
		expect(screen.getByText('No build events')).not.toBeNull();

		rerender(<TimeSeriesChart series={chartSeries} />);
		expect(screen.getByRole('img', {name: 'Time series chart'})).not.toBeNull();
		expect(screen.getByText('Tool calls')).not.toBeNull();
		expect(screen.getByText('Errors')).not.toBeNull();
		expect([...globalThis.document.querySelectorAll('title')].some((title) => title.textContent.startsWith('Tool calls: 5 at'))).toBe(true);
	});

	it('renders the tool dialog closed and restores its trigger when open and closed', async () => {
		installBrowserStubs();
		const onClose = vi.fn<() => void>();
		const tool = toolOf();
		restoreOverlayTrigger.mockClear();

		const {rerender} = renderWithProviders(<ToolDialog tool={null} onClose={onClose} />);
		expect(screen.queryByText(tool.name)).toBeNull();

		rerender(<ToolDialog tool={tool} onClose={onClose} />);
		expect(screen.getByText(tool.name)).not.toBeNull();
		expect(screen.getAllByText('Calls').length).toBeGreaterThan(0);
		expect(screen.getByText('Latency distribution')).not.toBeNull();

		await userEvent.click(screen.getByRole('button', {name: 'Close'}));
		// oxlint-disable-next-line vitest/prefer-to-have-length -- Assert the exact call count without the conflicting mock-call rules.
		expect(onClose.mock.calls.length).toBe(1);
		// oxlint-disable-next-line vitest/prefer-to-have-length -- Assert the exact call count without the conflicting mock-call rules.
		expect(restoreOverlayTrigger.mock.calls.length).toBe(1);
	});

	it('builds light and dark themes with semantic palette tokens', () => {
		const light = createConsoleTheme('light');
		const dark = createConsoleTheme('dark');

		expect(light.palette.mode).toBe('light');
		expect(dark.palette.mode).toBe('dark');
		expect(light.palette.background.default).not.toBe(dark.palette.background.default);
		expect(light.palette.text.primary).not.toBe(dark.palette.text.primary);
		expect(light.palette.divider).not.toBe(dark.palette.divider);
		expect(light.components?.MuiCard?.styleOverrides?.root).toMatchObject({borderColor: 'divider'});
		expect(dark.components?.MuiCard?.styleOverrides?.root).toMatchObject({borderColor: 'divider'});
	});
});
