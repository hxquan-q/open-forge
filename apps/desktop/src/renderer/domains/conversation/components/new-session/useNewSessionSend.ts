// Modified by The Open Forge contributors.
import { hasAvailableModel } from "@shared/components/ModelSelect/useModelOptions";
import { perfSendBegin, perfSendMark } from "@shared/lib/perf-send";
import type { OpenSessionOptions, SendMessageOptions, SessionExecutionMode } from "@shared/store/atoms";
import {
	chatMessagesAtom,
	computerUseDraftChoicesAtom,
	missingModelDialogOpenAtom,
	pendingSessionSendAtom,
} from "@shared/store/atoms";
import { getDefaultStore } from "jotai";
import { useCallback, useRef } from "react";
import { startAssistantTurn } from "../../services/chat-service";
import { restoreStagedNewSessionSend, stageNewSessionSend } from "../../services/staged-new-session-send";
import type { SendInteractionContext } from "../input-bar/types";

interface NewSessionSendOptions {
	readonly cwd: string;
	readonly defaultConversationCwd?: string;
	readonly spaceId?: string;
	readonly draftKey?: string;
	readonly executionMode: SessionExecutionMode;
	/**
	 * 发送前必须先跑完的一步，返回真正的目标 cwd（新会话页用它把待创建的项目落盘）。
	 * 返回 null 表示放弃本次发送——重复发送闸门会随之释放，输入内容留在原地。
	 * 不传则直接用 {@link NewSessionSendOptions.cwd}。
	 */
	readonly prepareCwd?: () => Promise<string | null>;
	readonly openSession: (
		cwd: string,
		sessionPath?: string,
		executionMode?: SessionExecutionMode,
		options?: OpenSessionOptions,
	) => Promise<void>;
	readonly sendMessage: (overrideText?: string, options?: SendMessageOptions) => Promise<unknown>;
	/**
	 * 选中单个智能体时带上它的身份。只传身份不传能力：主进程按身份查表裁剪
	 * 技能 / MCP / 插件白名单，渲染层不经手任何能力字段。
	 */
	readonly agentProfileId?: string;
	/**
	 * 选中无主控团队时的委任身份（REQ-0034）：主进程解析成员集与委派指引，
	 * 会话保持默认驾驶。与 agentProfileId 互斥。
	 */
	readonly delegationTeamId?: string;
}

export function useNewSessionSend(options: NewSessionSendOptions): {
	readonly send: (overrideText?: string, context?: SendInteractionContext) => Promise<void>;
} {
	const sendingRef = useRef(false);
	const {
		cwd,
		defaultConversationCwd,
		spaceId,
		draftKey,
		executionMode,
		prepareCwd,
		openSession,
		sendMessage,
		agentProfileId,
		delegationTeamId,
	} = options;

	const send = useCallback(
		async (overrideText?: string, context?: SendInteractionContext): Promise<void> => {
			if (sendingRef.current) return;
			// 发送前置闸门:没有可用模型时绝不派发。否则建会话会抛「requires at least
			// one available model」,错误上屏后又被恢复逻辑清掉——用户只看到「闪一下」。
			// 真值与模型选择器同源(hasAvailableModel);命中即弹引导对话框,零会话副作用。
			if (!hasAvailableModel()) {
				getDefaultStore().set(missingModelDialogOpenAtom, true);
				return;
			}
			sendingRef.current = true;
			const computerUseChoice =
				draftKey && !delegationTeamId
					? getDefaultStore().get(computerUseDraftChoicesAtom).get(draftKey)
					: undefined;
			const interactionId = context?.interactionId ?? perfSendBegin("new-session-programmatic");
			perfSendMark("new-session-submit", interactionId);
			try {
				// 准备阶段也在闸门内：连点两下发送不会创建出两个项目。
				const targetCwd = prepareCwd ? await prepareCwd() : cwd;
				if (!targetCwd) return;
				const stagedInput = stageNewSessionSend(overrideText, interactionId);
				if (!stagedInput) return;
				const messageId = stagedInput.optimisticMessage.id;
				// pendingSessionSendAtom 是全局忙碌态；设置它的发起方必须负责收尾。
				// 打开被切走取代时 openSession 会静默返回，若没有这里的兜底，所有会话都会一直显示忙碌。
				const releasePending = (): void => {
					const store = getDefaultStore();
					if (store.get(pendingSessionSendAtom)?.messageId === messageId) store.set(pendingSessionSendAtom, null);
				};
				let settled = false;
				getDefaultStore().set(pendingSessionSendAtom, { messageId, interactionId });
				// 发送意图确认后立即建立 assistant 草稿，头像/名称与暂停按钮同帧出现；
				// 后续 session.create、订阅和 prompt 只负责让该草稿进入正式流式生命周期。
				getDefaultStore().set(chatMessagesAtom, (prev) => startAssistantTurn(prev, Date.now()));
				try {
					await openSession(targetCwd, undefined, executionMode, {
						interactionId,
						...(agentProfileId ? { agentProfileId } : {}),
						...(delegationTeamId ? { delegationTeamId } : {}),
						newSessionDraftKey: draftKey,
						...(computerUseChoice ? { newSessionComputerUseChoice: computerUseChoice } : {}),
						newConversationSpace: targetCwd === defaultConversationCwd ? spaceId : undefined,
						navigateBeforeCreate: true,
						preserveMessagesBeforeCreate: true,
						onCreateError: () => {
							settled = true;
							releasePending();
							restoreStagedNewSessionSend(stagedInput);
						},
						onPromptReady: async () => {
							settled = true;
							await sendMessage(undefined, { interactionId, stagedInput })
								.catch((error: unknown) => {
									console.error("[useNewSessionSend] prompt-ready send failed", error);
								})
								.finally(releasePending);
						},
					});
				} finally {
					// 打开被后来的切换取代时，首条消息从未派发：释放忙碌态并恢复到原新会话草稿。
					if (!settled) {
						releasePending();
						restoreStagedNewSessionSend(stagedInput);
					}
				}
			} finally {
				sendingRef.current = false;
			}
		},
		[
			agentProfileId,
			cwd,
			defaultConversationCwd,
			delegationTeamId,
			draftKey,
			spaceId,
			executionMode,
			prepareCwd,
			openSession,
			sendMessage,
		],
	);

	return { send };
}
