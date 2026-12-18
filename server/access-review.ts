import { z } from 'zod'
import { Platform, check } from './platform.ts'
import { mayWork, people, canApprove, visibleFields } from '../shared/model.ts'
import { participantActions, isExternal, matchesPath } from '../shared/participation.ts'
import type { Person } from '../shared/model.ts'
import type { Profile } from '../shared/participation.ts'
export async function inspectAccess(app: Platform, input: unknown) {
  app.admin()
  const { name, id } = z
    .object({
      name: z.string().trim().min(1).max(100),
      id: z
        .string()
        .trim()
        .max(64)
        .regex(/^[A-Z]{2,8}[0-9]+$/),
    })
    .strict()
    .parse(input)
  const r = await app.require(id)
  let person: Person | undefined
  if (app.user.managed) {
    const [p] = await app.q<Person & { profile: Profile }>(
      'SELECT account AS name,team AS "group",role,models,profile FROM galactique_principals WHERE active AND account=$1',
      [name],
    )
    if (p)
      person = {
        name: p.name,
        role: p.role,
        models: p.models || undefined,
        group: p.group,
        managed: true,
        ...p.profile,
      }
  } else person = people.find((p) => p.name === name)
  check(person, 'No active account', 404)
  const subject = person
  const org = subject.external?.organization
  const active =
    !org ||
    !!(
      await app.q("SELECT 1 FROM galactique_records WHERE id=$1 AND entity=$2 AND lifecycle='Active'", [
        org,
        subject.external?.kind === 'supplier' ? 'supplier' : 'account',
      ])
    ).length
  const model = app.schema(r.table)
  const viewer = new Platform(app.q, subject)
  viewer.schemas = app.schemas
  const staff = active && mayWork(model, subject)
  const read = active && viewer.readable(r)
  const eligible = read && canApprove(model, subject)
  const independent = eligible && (await viewer.independent(r))
  const paths = viewer
    .paths()
    .filter((p) => matchesPath(r, [p]))
    .map((p) =>
      p.tests
        .map(
          (t) =>
            ({
              account: 'organization',
              requester: 'recipient',
              owner: 'assignment',
              state: 'stage',
              supplier: 'supplier',
              audience: 'audience',
              id: 'organization',
              buyer: 'named buyer',
              delegatedBy: 'delegation',
            })[t.key],
        )
        .join(' + '),
    )
  const reason = !active
    ? 'Organization inactive'
    : staff
      ? subject.role === 'admin'
        ? 'Administrator'
        : 'Staff grant and team policy'
      : read
        ? paths.join(' or ')
        : isExternal(subject)
          ? 'No matching portal relationship or eligible stage'
          : model.private && model.group !== subject.group
            ? 'Private team restriction and no matching participant relationship'
            : 'No matching staff grant or participant relationship'
  await app.log('', 'Access review', app.user.name + ' reviewed ' + name + ' on ' + id, true)
  return {
    name,
    id,
    role: subject.role,
    read,
    staff,
    reason,
    fields: read ? visibleFields(model, subject).map((f) => f.label) : [],
    approve: !!independent && r.approval === 'Pending',
    approvalReason: !eligible
      ? 'No approval grant'
      : r.approval !== 'Pending'
        ? 'No pending decision'
        : independent
          ? 'Independent reviewer'
          : 'Requester or contributor',
    actions: read ? participantActions(r, subject) : [],
  }
}
