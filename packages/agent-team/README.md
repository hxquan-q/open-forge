<!-- Copyright The Open Forge contributors. -->
# @vetta/agent-team

## Work item completion handoff

`TeamWorkItem.completionNotification` is an optional host-owned policy: omitted or `"initiator"` preserves the completion/status handoff of ordinary delegated work; `"none"` identifies work whose settlement must not generate another initiator notification. Desktop uses the latter for independent reactions to notifications after the original work is terminal, preventing reciprocal task/question acknowledgements from waking each other indefinitely.

The policy does not suppress public result publication, notification receipts, retry accounting or stop handling. Resuming still-open work preserves its policy; explicitly delegated new work uses ordinary defaults. Persist the policy with the work item and retain it during recovery. Legacy documents remain readable without migration; invalid policy values are rejected by `isTeamWorkItem`.

## Context Boundary

```yaml
purpose: Agent Team orchestration domain model: member scheduling, work items, recovery
provides:  
  - "@vetta/agent-team"
consumes:  []
internal_dependencies:
  - "@vetta/runtime-core"
```
