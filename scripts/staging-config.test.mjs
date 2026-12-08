import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

const base = {
  ...process.env, WEB_ORIGIN: 'https://example.onrender.com', JWT_SECRET: 'a'.repeat(40), PLATFORM_JWT_SECRET: 'b'.repeat(40),
  PLATFORM_ADMIN_EMAIL: 'admin@example.test', PLATFORM_ADMIN_PASSWORD: 'Synthetic-admin-123', DATABASE_URL: 'postgresql://unused:unused@127.0.0.1:5432/unused',
  STAGING_DEMO_ENABLED: 'true', DEMO_OWNER_EMAIL: 'demo@example.test', DEMO_OWNER_PASSWORD: 'Synthetic-owner-123',
  WHATSAPP_PILOT_ENABLED: 'false', WHATSAPP_DEMO_REMINDERS_ENABLED: 'false', WHATSAPP_CUSTOMER_ONBOARDING_ENABLED: 'false',
};
function check(overrides = {}) {
  return spawnSync(process.execPath, ['scripts/start-staging.mjs', '--check'], { env: { ...base, ...overrides }, encoding: 'utf8' });
}
test('valid staging settings validate without connecting to the unused database', () => {
  const result = check(); assert.equal(result.status, 0); assert.match(result.stdout, /no commands executed/);
});
for (const flag of ['WHATSAPP_PILOT_ENABLED', 'WHATSAPP_DEMO_REMINDERS_ENABLED', 'WHATSAPP_CUSTOMER_ONBOARDING_ENABLED']) {
  test(`initial staging refuses enabled ${flag}`, () => { assert.notEqual(check({ [flag]: 'true' }).status, 0); });
}
test('staging refuses weak or shared signing secrets', () => {
  assert.notEqual(check({ JWT_SECRET: 'short' }).status, 0);
  assert.notEqual(check({ PLATFORM_JWT_SECRET: base.JWT_SECRET }).status, 0);
});
test('staging requires HTTPS and separate strong account credentials', () => {
  assert.notEqual(check({ WEB_ORIGIN: 'http://example.test' }).status, 0);
  assert.notEqual(check({ DEMO_OWNER_PASSWORD: base.PLATFORM_ADMIN_PASSWORD }).status, 0);
  assert.notEqual(check({ PLATFORM_ADMIN_EMAIL: 'invalid' }).status, 0);
  assert.notEqual(check({ DEMO_OWNER_PASSWORD: 'short' }).status, 0);
});
