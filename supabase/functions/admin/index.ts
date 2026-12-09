import { logEvent } from '../_shared/audit.ts';
import { handle } from '../_shared/auth.ts';
import { AppError, jsonResponse } from '../_shared/errors.ts';
import { getInternalPool } from '../_shared/executor.ts';
import { readJson } from '../_shared/request.ts';
import { AdminRequest } from '../_shared/schemas.ts';
import { runAction } from './actions.ts';
import { assertMfa, assertOrgAdmin, auditAction } from './rules.ts';
import { adminMfaRequired, loadMember } from './store.ts';

Deno.serve(handle(['user'], async ({ req, caller, admin, env }) => {
  if (caller.mode !== 'user') throw new AppError('forbidden', 'This action needs a signed-in user');
  const body = await readJson(req, AdminRequest);
  const pool = getInternalPool(env.SUPABASE_DB_URL);
  const actor = await loadMember(pool, caller.userId);
  try {
    assertOrgAdmin(actor);
    assertMfa(caller.aal, await adminMfaRequired(pool));
  } catch (error) {
    await logEvent(admin, {
      action: 'permission.denied',
      actorId: caller.userId,
      projectId: null,
      entity: 'admin',
      entityId: body.action,
      details: { reason: error instanceof AppError ? error.message : 'unknown', aal: caller.aal ?? null },
    });
    throw error;
  }

  const result = await runAction({ pool, auth: admin.auth.admin, redirectTo: env.CONSOLE_ORIGIN }, actor, body);
  await logEvent(admin, {
    action: auditAction(body),
    actorId: actor.id,
    projectId: result.audit.projectId ?? null,
    entity: result.audit.entity,
    entityId: result.audit.entityId,
    details: result.audit.details,
  });
  return jsonResponse(result.body);
}));
