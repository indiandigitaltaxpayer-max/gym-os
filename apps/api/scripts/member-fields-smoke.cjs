// Local-only integration check. Creates isolated synthetic gyms and removes its fixtures.
const assert = require('node:assert/strict');
const { randomUUID, randomBytes } = require('node:crypto');
const { hash } = require('argon2');
const { PrismaClient } = require('../../../packages/database/dist');
const base = 'http://127.0.0.1:4000/v1';
const origin = 'http://127.0.0.1:3001';
const prisma = new PrismaClient();
const tenantIds = [], roleIds = [];

async function main() {
  assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(new URL(process.env.DATABASE_URL).hostname), 'Local database only');
  const suffix = randomUUID().slice(0, 8);
  const password = randomBytes(24).toString('base64url');
  const passwordHash = await hash(password);
  async function gym(name) {
    const tenant = await prisma.tenant.create({ data: { name: `Custom fields smoke ${name}`, slug: `fields-smoke-${suffix}-${name}`, status: 'ACTIVE', accessOverrideUntil: new Date(Date.now() + 86400000) } });
    tenantIds.push(tenant.id);
    const branch = await prisma.branch.create({ data: { tenantId: tenant.id, name: 'Smoke branch', code: 'MAIN' } });
    const role = await prisma.role.create({ data: { tenantId: tenant.id, name: 'Owner', permissions: ['member.read', 'member.write', 'gym.configure'] } }); roleIds.push(role.id);
    const user = await prisma.user.create({ data: { tenantId: tenant.id, email: 'owner@smoke.invalid', name: 'Smoke Owner', status: 'ACTIVE', passwordHash, roles: { create: { roleId: role.id } }, branches: { create: { branchId: branch.id } } } });
    return { tenant, branch, user };
  }
  async function login(gym, email = 'owner@smoke.invalid') {
    const response = await fetch(`${base}/auth/login`, { method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body: JSON.stringify({ workspace: gym.tenant.slug, email, password }) });
    assert.equal(response.status, 201, 'Fixture sign-in');
    const cookie = response.headers.getSetCookie().map((value) => value.split(';')[0]).join('; ');
    return async function request(path, method = 'GET', data) {
      const result = await fetch(`${base}${path}`, { method, headers: { Origin: origin, Cookie: cookie, 'Content-Type': 'application/json' }, ...(data === undefined ? {} : { body: JSON.stringify(data) }) });
      const body = await result.json();
      return { status: result.status, body };
    };
  }
  const a = await gym('a'), b = await gym('b');
  const request = await login(a), foreign = await login(b);
  assert.equal((await fetch(`${base}/member-fields`)).status, 401);
  const staffRole = await prisma.role.create({ data: { tenantId: a.tenant.id, name: 'Manager', permissions: ['member.read', 'member.write', 'gym.configure'] } }); roleIds.push(staffRole.id);
  await prisma.user.create({ data: { tenantId: a.tenant.id, email: 'staff@smoke.invalid', name: 'Smoke Staff', status: 'ACTIVE', passwordHash, roles: { create: { roleId: staffRole.id } }, branches: { create: { branchId: a.branch.id } } } });
  const staff = await login(a, 'staff@smoke.invalid');
  const profile = { branchId: a.branch.id, firstName: 'Synthetic', lastName: 'Member', phone: '9000012345' };
  const old = await request('/members', 'POST', profile); assert.equal(old.status, 201);
  const definitions = [];
  for (const type of ['TEXT', 'LONG_TEXT', 'NUMBER', 'DATE', 'DROPDOWN', 'CHECKBOX']) {
    const response = await request('/member-fields', 'POST', { label: `Smoke ${type}`, type, required: type === 'TEXT', ...(type === 'DROPDOWN' ? { options: ['Strength', 'Fitness'] } : {}) });
    assert.equal(response.status, 201); definitions.push(response.body);
  }
  const [text, long, number, date, dropdown, checkbox] = definitions;
  assert.equal((await request('/member-fields', 'POST', { label: ' smoke text ', type: 'TEXT' })).status, 400);
  assert.equal((await staff('/member-fields', 'POST', { label: 'Forbidden', type: 'TEXT' })).status, 403);
  assert.equal((await staff(`/member-fields/${text.id}`, 'PATCH', { label: 'Forbidden' })).status, 403);
  assert.equal((await staff(`/member-fields/${text.id}/archive`, 'POST')).status, 403);
  assert.equal((await staff('/member-fields/order', 'PATCH', { ids: definitions.map((field) => field.id) })).status, 403);
  assert.equal((await staff('/member-fields?includeArchived=true')).status, 403);
  assert.ok(!(await staff('/member-fields')).body[0]._count);
  const before = await prisma.tenant.findUniqueOrThrow({ where: { id: a.tenant.id } });
  const invalid = await request('/members', 'POST', { ...profile, customFields: { [number.id]: 'invalid' } });
  assert.equal(invalid.status, 400); assert.ok(invalid.body.fieldErrors[text.id]); assert.ok(invalid.body.fieldErrors[number.id]);
  assert.equal(await prisma.member.count({ where: { tenantId: a.tenant.id } }), 1, 'Failed create rolled back');
  assert.equal((await prisma.tenant.findUniqueOrThrow({ where: { id: a.tenant.id } })).memberSequence, before.memberSequence, 'Sequence rolled back');
  assert.equal((await request(`/members/${old.body.member.id}`, 'PATCH', { firstName: 'Updated' })).status, 200, 'Old record tolerates new required fields');
  assert.equal((await request(`/members/${old.body.member.id}`, 'PATCH', { firstName: 'Must roll back', customFields: { [text.id]: '' } })).status, 400);
  assert.equal((await request(`/members/${old.body.member.id}`)).body.firstName, 'Updated');
  const answers = { [text.id]: 'Strength', [long.id]: 'Synthetic notes', [number.id]: 0, [date.id]: '2026-12-09', [dropdown.id]: 'Fitness', [checkbox.id]: false };
  const created = await staff('/members', 'POST', { ...profile, customFields: answers }); assert.equal(created.status, 201);
  const memberId = created.body.member.id;
  assert.deepEqual(Object.fromEntries((await request(`/members/${memberId}`)).body.customFieldValues.map((item) => [item.fieldId, item.value])), answers);
  assert.equal((await request(`/member-fields/${text.id}`, 'PATCH', { label: 'Renamed goal' })).status, 200);
  assert.equal((await request(`/members/${memberId}`)).body.customFieldValues.find((item) => item.fieldId === text.id).field.label, 'Renamed goal');
  assert.equal((await request(`/member-fields/${text.id}`, 'PATCH', { type: 'NUMBER' })).status, 400);
  assert.equal((await request(`/member-fields/${dropdown.id}`, 'PATCH', { options: ['Fitness'] })).status, 400);
  const foreignField = (await foreign('/member-fields', 'POST', { label: 'Other gym', type: 'TEXT' })).body;
  assert.equal((await request(`/member-fields/${foreignField.id}`, 'PATCH', { label: 'No access' })).status, 404);
  assert.equal((await foreign(`/members/${memberId}`)).status, 404);
  assert.equal((await request(`/members/${memberId}`, 'PATCH', { customFields: { [foreignField.id]: 'No access' } })).status, 400);
  await assert.rejects(prisma.memberCustomFieldValue.create({ data: { tenantId: a.tenant.id, memberId, fieldId: foreignField.id, value: 'Invalid cross-gym value' } }), (error) => error.code === 'P2003');
  const otherBranch = await prisma.branch.create({ data: { tenantId: a.tenant.id, name: 'Restricted branch', code: 'OTHER' } });
  const restricted = await request('/members', 'POST', { ...profile, branchId: otherBranch.id, customFields: answers }); assert.equal(restricted.status, 201);
  assert.equal((await staff(`/members/${restricted.body.member.id}`)).status, 404);
  const reversed = definitions.map((field) => field.id).reverse();
  assert.equal((await request('/member-fields/order', 'PATCH', { ids: reversed })).status, 200);
  assert.deepEqual((await request('/member-fields')).body.map((field) => field.id), reversed);
  assert.equal((await request(`/member-fields/${text.id}/archive`, 'POST')).status, 201);
  assert.ok(!(await staff('/member-fields')).body.some((field) => field.id === text.id));
  assert.ok((await request(`/members/${memberId}`)).body.customFieldValues.find((item) => item.fieldId === text.id).field.archivedAt);
  assert.equal((await request(`/members/${memberId}`, 'PATCH', { customFields: { [text.id]: 'Archived' } })).status, 400);
  assert.equal((await request(`/members/${memberId}`, 'PATCH', { customFields: { [long.id]: null } })).status, 200);
  assert.ok(!(await request(`/members/${memberId}`)).body.customFieldValues.some((item) => item.fieldId === long.id));
  for (let i = 0; i < 14; i++) assert.equal((await request('/member-fields', 'POST', { label: `Limit ${i}`, type: 'TEXT' })).status, 201);
  const race = await Promise.all(['a', 'b'].map((label) => request('/member-fields', 'POST', { label: `Race ${label}`, type: 'TEXT' })));
  assert.deepEqual(race.map((response) => response.status).sort(), [201, 400]);
  assert.equal((await request('/member-fields')).body.length, 20);
  await request('/auth/logout', 'POST'); await staff('/auth/logout', 'POST'); await foreign('/auth/logout', 'POST');
  console.log('PASS: six types, atomic saves/rollback, old-record updates, Owner-only config, staff entry, gym/branch isolation, composite FKs, rename/history, archive, clearing, order and concurrent 20-field limit.');
}

main().catch((error) => { console.error(error.name === 'AssertionError' ? error.stack : error.message); process.exitCode = 1; }).finally(async () => {
  try {
    // IDs belong only to synthetic fixtures created above; never touch existing gyms.
    if (tenantIds.length) {
      await prisma.memberCustomFieldValue.deleteMany({ where: { tenantId: { in: tenantIds } } });
      await prisma.auditEvent.deleteMany({ where: { tenantId: { in: tenantIds } } });
      await prisma.tenant.deleteMany({ where: { id: { in: tenantIds } } });
    }
    if (roleIds.length) await prisma.role.deleteMany({ where: { id: { in: roleIds } } });
  } finally { await prisma.$disconnect(); }
});
