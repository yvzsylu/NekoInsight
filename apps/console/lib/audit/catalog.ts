/** Action families and actions offered in the filter (labels: messages audit.actions.*). */
export const ACTION_CATALOG: Record<string, string[]> = {
  report: ['create', 'refine', 'refine_block', 'revert', 'answer_clarification', 'run', 'export', 'save', 'unsave', 'failed'],
  schedule: ['insert', 'update', 'delete', 'delivered'],
  data_source: ['insert', 'ingest', 'profile', 'connect', 'update', 'delete'],
  dictionary: ['sensitive_change'],
  verified_query: ['insert', 'update', 'delete'],
  member: ['org_role_change', 'project_role_insert', 'project_role_update', 'project_role_delete'],
  admin: ['invite_user', 'set_org_role', 'grant_project_role', 'revoke_project_role', 'deactivate_user'],
  query: ['execute'],
  permission: ['denied'],
  audit: ['export'],
};
