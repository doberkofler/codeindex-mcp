import {Box, LinearProgress, Stack, Typography} from '@mui/material';
import {type IndexStatusType} from '../../../core/model.ts';
import {indexUpdateOf} from '../indexUpdate.ts';

type IndexUpdateBannerPropsType = Readonly<{status: IndexStatusType}>;

export const IndexUpdateBanner = ({status}: IndexUpdateBannerPropsType) => {
	const update = indexUpdateOf(status);
	const {activity} = status;

	return (
		<Box role="status">
			{update === null ? null : (
				<Box sx={{px: {xs: 2, sm: 3, lg: 4}, pt: 2, maxWidth: 1_600, mx: 'auto'}}>
					<Box sx={{p: 1.5, border: '1px solid', borderColor: 'divider', borderRadius: 2, bgcolor: 'background.paper'}}>
						<Stack direction="row" sx={{columnGap: 1, flexWrap: 'wrap', justifyContent: 'space-between'}}>
							<Typography variant="body2" sx={{fontWeight: 700, overflowWrap: 'anywhere'}}>
								{update.label}
							</Typography>
							{activity === null ? null : (
								<Typography variant="caption" color="text.secondary">
									{activity.force ? 'Forced rebuild' : activity.reason}
								</Typography>
							)}
						</Stack>
						<Typography variant="caption" color="text.secondary">
							No action needed.
						</Typography>
						{update.running ? (
							<LinearProgress aria-label="Index update in progress" sx={{mt: 1, '@media (prefers-reduced-motion: reduce)': {display: 'none'}}} />
						) : null}
					</Box>
				</Box>
			)}
		</Box>
	);
};
