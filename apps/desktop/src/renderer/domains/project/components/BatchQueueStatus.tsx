// Modified by The Open Forge contributors.
import type { BatchProject } from "@shared/store/atoms";
import { BatchQueueStatusView } from "@vetta-org/theme-ui/project";
import { useTranslation } from "react-i18next";
import { useBatchQueueStatusModel } from "../hooks/useBatchQueueStatusModel";

interface BatchQueueStatusProps {
	project: BatchProject;
}

export function BatchQueueStatus({ project }: BatchQueueStatusProps): JSX.Element {
	const { t } = useTranslation("batch-tasks");
	const model = useBatchQueueStatusModel(project, t);
	return <BatchQueueStatusView {...model} />;
}
