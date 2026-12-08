const { PrismaClient } = require('../packages/database/dist');
if (process.env.STAGING_DEMO_ENABLED !== 'true' || process.env.NODE_ENV !== 'production') throw new Error('This command is only for the explicitly enabled hosted staging demo');
const prisma = new PrismaClient();
async function main() {
  const updated = await prisma.tenant.updateMany({
    where: { id: 'tenant_gymgrowthos_pilot_demo', slug: 'gymgrowthos-pilot-demo', subscriptionPlan: 'DEMO', trialEndsAt: null },
    data: { trialEndsAt: new Date(Date.now() + 30 * 86400000) },
  });
  console.log(updated.count ? 'Initialized the synthetic demo with a 30-day review trial.' : 'Existing demo trial retained.');
}
main().catch(() => { console.error('Could not initialize staging demo access.'); process.exitCode = 1; }).finally(() => prisma.$disconnect());
