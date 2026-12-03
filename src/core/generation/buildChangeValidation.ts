import {type RefreshChangesType} from '../freshness/refreshChanges.ts';
import {type GenerationRowType} from '../model.ts';
import {type AdapterScanPlanType, type AdapterTargetType} from './adapterBuild.ts';
import {type AdapterContributionType} from './adapterCommit.ts';
import {runBuildStage} from './buildFailure.ts';
import {type BuildPreparationInputType, scanPlansOf} from './buildPreparation.ts';

const sameInputs = (captured: AdapterScanPlanType, checked: AdapterScanPlanType, sourceHash: string | undefined): boolean =>
	captured.coverage === checked.coverage &&
	captured.absenceReason === checked.absenceReason &&
	(captured.scan === null ||
		(checked.scan !== null &&
			captured.scan.sourceHash === checked.scan.sourceHash &&
			(sourceHash === undefined || sourceHash === checked.scan.sourceHash) &&
			captured.scan.configHash === checked.scan.configHash &&
			(captured.scan.inputHash ?? captured.scan.configHash) === (checked.scan.inputHash ?? checked.scan.configHash) &&
			captured.scan.compilerVersion === checked.scan.compilerVersion));

const sourceChanged = (): never =>
	runBuildStage('validation', () => {
		throw new Error('Source changed during index build');
	});

/**
 * Rechecks only the scanned adapters that received hints. The final guard
 * rejects further changes during verification or the write transaction.
 *
 * @param input - Attempt inputs and the watcher counters shared with the host.
 * @param contributions - The facts and source fingerprints that would be published, if writing.
 * @returns A guard to run immediately before publication.
 */
export const validateBuildChanges = async (
	input: Pick<BuildPreparationInputType, 'config' | 'database' | 'executionContext'> &
		Readonly<{
			changes: RefreshChangesType | undefined;
			plans: readonly AdapterScanPlanType[];
			targets: readonly AdapterTargetType[];
			published: GenerationRowType | null;
		}>,
	contributions?: readonly AdapterContributionType[],
): Promise<() => void> => {
	const snapshots = (input.changes ?? []).map(({adapterId, counter}) => {
		const cell = new Int32Array(counter);
		return {adapterId, cell, epoch: Atomics.load(cell, 0)};
	});
	const changed = new Set(snapshots.filter(({epoch}) => epoch !== 0).map(({adapterId}) => adapterId));

	if (contributions?.some(({adapterId, requiresStableInputs}) => requiresStableInputs === true && changed.has(adapterId)) === true) {
		sourceChanged();
	}

	const capturedPlans = new Map(input.plans.map((plan) => [plan.adapterId, plan]));
	const targets = input.targets.filter(({adapter}) => changed.has(adapter.id) && capturedPlans.has(adapter.id));

	if (targets.length > 0) {
		const {config, database, executionContext, published} = input;
		const checkedPlans = await scanPlansOf({config, database, executionContext}, targets, published);

		for (const checked of checkedPlans) {
			const captured = capturedPlans.get(checked.adapterId);
			const contribution = contributions?.find((candidate) => candidate.adapterId === checked.adapterId);

			if (captured === undefined || !sameInputs(captured, checked, contribution?.sourceHash)) {
				sourceChanged();
			}
		}
	}

	const validatePublication = (): void => {
		if (snapshots.some(({cell, epoch}) => Atomics.load(cell, 0) !== epoch)) {
			sourceChanged();
		}
	};
	validatePublication();
	return validatePublication;
};
