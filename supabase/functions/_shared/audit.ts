import type { SupabaseClient } from './deps.ts';

export interface AuditEvent {
  action: string;
  actorId: string | null;
  projectId?: string | null;
  entity?: string;
  entityId?: string;
  details?: Record<string, unknown>;
}

/** Appends an audit row through `log_event` (secret-key client only). */
export async function logEvent(admin: SupabaseClient, event: AuditEvent): Promise<void> {
  const { error } = await admin.rpc('log_event', {
    p_action: event.action,
    p_entity: event.entity ?? null,
    p_entity_id: event.entityId ?? null,
    p_project_id: event.projectId ?? null,
    p_details: event.details ?? {},
    p_actor_id: event.actorId,
  });
  if (error) throw new Error(`audit log failed for ${event.action}: ${error.message}`);
}
