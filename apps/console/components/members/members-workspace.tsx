'use client';

import { ShieldAlert, UserPlus, UserX } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { type FormEvent, useState } from 'react';
import { toast } from 'sonner';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { displayName, isElevation, type Member, type ProjectRef, projectRoleRequest } from '@/lib/members/model';
import { AgentError, callFunction } from '@/lib/report/api';
import type { OrgRole, ProjectRole } from '@/lib/roles';

interface Props {
  members: Member[];
  projects: ProjectRef[];
  /** userId → projectId → role, as plain objects (server → client). */
  matrix: Record<string, Record<string, ProjectRole>>;
  currentUserId: string;
  currentOrgRole: OrgRole;
}

interface Pending {
  title: string;
  body: string;
  elevated: boolean;
  destructive?: boolean;
  request: Record<string, unknown>;
  success: string;
}

const ORG_ROLES: OrgRole[] = ['member', 'admin', 'owner'];
const PROJECT_ROLES: Array<ProjectRole | 'none'> = ['none', 'viewer', 'analyst', 'project_admin'];

export function MembersWorkspace({ members, projects, matrix, currentUserId, currentOrgRole }: Props) {
  const t = useTranslations('members');
  const tu = useTranslations('user.orgRoles');
  const tp = useTranslations('project.roles');
  const te = useTranslations('errors');
  const router = useRouter();
  const [pending, setPending] = useState<Pending | null>(null);
  const [busy, setBusy] = useState(false);
  // Only owners may create or change owners (the admin function enforces the same rule).
  const assignable = currentOrgRole === 'owner' ? ORG_ROLES : ORG_ROLES.filter((r) => r !== 'owner');
  const projectLabel = (r: ProjectRole | 'none') => (r === 'none' ? t('noAccess') : tp(r));

  const run = async (request: Record<string, unknown>, success: string) => {
    setBusy(true);
    try {
      await callFunction('admin', request);
      toast.success(success);
      router.refresh();
      return true;
    } catch (error) {
      const code = error instanceof AgentError ? error.code : 'internal';
      toast.error(code === 'conflict' || code === 'forbidden' ? t(`errors.${code}`) : te(code));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const confirm = async () => {
    if (!pending) return;
    if (await run(pending.request, pending.success)) setPending(null);
  };

  return (
    <div className="space-y-10">
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-medium">{t('orgTitle')}</h2>
          <InviteDialog roles={assignable} onInvite={(req, email) => run(req, t('invited', { email }))} busy={busy} />
        </div>
        <div className="overflow-x-auto rounded-card border border-border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-muted-foreground">
              <tr>
                <th scope="col" className="px-4 py-2.5 font-medium">{t('name')}</th>
                <th scope="col" className="px-4 py-2.5 font-medium">{t('orgRole')}</th>
                <th scope="col" className="px-4 py-2.5 font-medium">{t('status')}</th>
                <th scope="col" className="px-4 py-2.5"><span className="sr-only">{t('deactivate')}</span></th>
              </tr>
            </thead>
            <tbody>
              {members.map((m) => {
                const self = m.id === currentUserId;
                const editable = !self && m.isActive && (currentOrgRole === 'owner' || m.orgRole !== 'owner');
                return (
                  <tr key={m.id} className="border-t border-border">
                    <td className="px-4 py-3">
                      <p className="font-medium">{displayName(m)} {self && <span className="text-xs text-muted-foreground">({t('you')})</span>}</p>
                      <p className="text-xs text-muted-foreground">{m.email}</p>
                    </td>
                    <td className="px-4 py-3">
                      {editable
                        ? (
                          <Select
                            value={m.orgRole}
                            onValueChange={(to) =>
                              setPending({
                                title: t('changeOrgRoleTitle'),
                                body: t('changeOrgRoleBody', { name: displayName(m), from: tu(m.orgRole), to: tu(to) }),
                                elevated: isElevation(m.orgRole, to as OrgRole),
                                request: { action: 'set_org_role', userId: m.id, orgRole: to },
                                success: t('updated'),
                              })}
                          >
                            <SelectTrigger size="sm" className="w-36" aria-label={`${displayName(m)} ${t('orgRole')}`}><SelectValue /></SelectTrigger>
                            <SelectContent>
                              {assignable.map((r) => <SelectItem key={r} value={r}>{tu(r)}</SelectItem>)}
                            </SelectContent>
                          </Select>
                        )
                        : <span>{tu(m.orgRole)}</span>}
                    </td>
                    <td className="px-4 py-3">
                      {m.isActive ? <Badge variant="secondary">{t('active')}</Badge> : <Badge variant="outline">{t('inactive')}</Badge>}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {editable && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-destructive hover:text-destructive"
                          onClick={() =>
                            setPending({
                              title: t('deactivateTitle', { name: displayName(m) }),
                              body: t('deactivateBody'),
                              elevated: false,
                              destructive: true,
                              request: { action: 'deactivate_user', userId: m.id },
                              success: t('deactivated', { name: displayName(m) }),
                            })}
                        >
                          <UserX className="size-4" aria-hidden />
                          {t('deactivate')}
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="font-medium">{t('matrixTitle')}</h2>
          <p className="text-sm text-muted-foreground">{t('matrixHint')}</p>
        </div>
        {projects.length === 0
          ? <p className="text-sm text-muted-foreground">{t('noProjects')}</p>
          : (
            <div className="overflow-x-auto rounded-card border border-border">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 text-left text-muted-foreground">
                  <tr>
                    <th scope="col" className="px-4 py-2.5 font-medium">{t('name')}</th>
                    {projects.map((p) => <th key={p.id} scope="col" className="px-4 py-2.5 font-medium whitespace-nowrap">{p.name}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {members.filter((m) => m.isActive).map((m) => {
                    const orgAdmin = m.orgRole === 'admin' || m.orgRole === 'owner';
                    return (
                      <tr key={m.id} className="border-t border-border">
                        <th scope="row" className="px-4 py-3 text-left font-medium">{displayName(m)}</th>
                        {orgAdmin
                          ? <td colSpan={projects.length} className="px-4 py-3 text-muted-foreground">{t('allProjects')}</td>
                          : projects.map((p) => {
                            const from = matrix[m.id]?.[p.id] ?? 'none';
                            return (
                              <td key={p.id} className="px-4 py-2">
                                <Select
                                  value={from}
                                  onValueChange={(value) => {
                                    const to = value as ProjectRole | 'none';
                                    setPending({
                                      title: t('changeProjectRoleTitle'),
                                      body: t('changeProjectRoleBody', { name: displayName(m), project: p.name, from: projectLabel(from), to: projectLabel(to) }),
                                      elevated: isElevation(from, to),
                                      destructive: to === 'none',
                                      request: projectRoleRequest(m.id, p.id, to),
                                      success: t('updated'),
                                    });
                                  }}
                                >
                                  <SelectTrigger size="sm" className="w-40" aria-label={`${displayName(m)} · ${p.name}`}><SelectValue /></SelectTrigger>
                                  <SelectContent>
                                    {PROJECT_ROLES.map((r) => <SelectItem key={r} value={r}>{projectLabel(r)}</SelectItem>)}
                                  </SelectContent>
                                </Select>
                              </td>
                            );
                          })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
      </section>

      <Dialog open={pending !== null} onOpenChange={(open) => !open && !busy && setPending(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{pending?.title}</DialogTitle>
            <DialogDescription>{pending?.body}</DialogDescription>
          </DialogHeader>
          {pending?.elevated && (
            <Alert>
              <ShieldAlert className="size-4" aria-hidden />
              <AlertDescription>{t('elevated')}</AlertDescription>
            </Alert>
          )}
          <DialogFooter>
            <Button variant="ghost" disabled={busy} onClick={() => setPending(null)}>{t('cancel')}</Button>
            <Button variant={pending?.destructive ? 'destructive' : 'default'} disabled={busy} onClick={() => void confirm()}>{t('confirm')}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function InviteDialog(
  { roles, onInvite, busy }: { roles: OrgRole[]; onInvite: (request: Record<string, unknown>, email: string) => Promise<boolean>; busy: boolean },
) {
  const t = useTranslations('members');
  const tu = useTranslations('user.orgRoles');
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [orgRole, setOrgRole] = useState<OrgRole>('member');

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const ok = await onInvite(
      { action: 'invite_user', email: email.trim(), orgRole, ...(fullName.trim() ? { fullName: fullName.trim() } : {}) },
      email.trim(),
    );
    if (ok) {
      setOpen(false);
      setEmail('');
      setFullName('');
      setOrgRole('member');
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button><UserPlus className="size-4" aria-hidden />{t('invite')}</Button>
      </DialogTrigger>
      <DialogContent>
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>{t('inviteTitle')}</DialogTitle>
            <DialogDescription>{t('inviteBody')}</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="invite-email">{t('email')}</Label>
            <Input id="invite-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="off" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="invite-name">{t('fullName')}</Label>
            <Input id="invite-name" value={fullName} onChange={(e) => setFullName(e.target.value)} maxLength={200} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="invite-role">{t('orgRole')}</Label>
            <Select value={orgRole} onValueChange={(v) => setOrgRole(v as OrgRole)}>
              <SelectTrigger id="invite-role" className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>{roles.map((r) => <SelectItem key={r} value={r}>{tu(r)}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button type="submit" disabled={busy}>{t('send')}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
