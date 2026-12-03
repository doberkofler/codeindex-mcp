import {Chip, CircularProgress} from '@mui/material';
import {type IndexStatusType} from '../../../core/model.ts';
import {indexUpdateOf} from '../indexUpdate.ts';

type StatusChipPropsType = Readonly<{
	status: IndexStatusType;
}>;

export const StatusChip = ({status}: StatusChipPropsType) => {
	const update = indexUpdateOf(status);
	const healthy = update === null && status.state === 'published' && status.freshness.state === 'current';

	return (
		<Chip
			size="small"
			label={update?.label ?? (healthy ? 'Live and current' : status.freshness.state === 'stale' ? 'Stale' : 'Index unavailable')}
			color={healthy ? 'success' : update === null ? 'error' : 'warning'}
			variant={healthy ? 'filled' : 'outlined'}
			icon={
				update?.running === true ? (
					<CircularProgress
						aria-hidden="true"
						color="inherit"
						size={12}
						sx={{'@media (prefers-reduced-motion: reduce)': {animation: 'none', '& circle': {animation: 'none'}}}}
					/>
				) : undefined
			}
			sx={{fontWeight: 600, minWidth: 0, color: update === null ? undefined : 'text.primary'}}
		/>
	);
};
