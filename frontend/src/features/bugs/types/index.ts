export type {
  BugDetail,
  BugListQuery,
  BugSeverity,
  BugSortBy,
  BugStatus,
  BugSummary,
  BugUserRef,
  CreateBugFromResultRequest,
  CreateBugRequest,
  TransitionBugRequest,
  UpdateBugRequest,
} from "@spectrace/shared";
export {
  ALLOWED_BUG_TRANSITIONS,
  BUG_TRANSITION_ROLES,
  canTransitionBug,
  getAllowedBugTransitionsForRole,
} from "@spectrace/shared";
