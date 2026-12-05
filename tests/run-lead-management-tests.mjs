import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import 'fake-indexeddb/auto'
import { createServer } from 'vite'

const server = await createServer({
  appType: 'custom',
  configFile: false,
  logLevel: 'error',
  server: { middlewareMode: true },
})

const timestamp = '2026-12-01T10:00:00.000Z'
const evidence = {
  sourceType: 'visible-text',
  sourceLocation: 'article.listing-card',
  reference: 'fixture:lead-1',
  evidence: 'Seeking a WordPress redesign for an independent business.',
}

function createLead(overrides = {}) {
  return {
    leadId: 'scan:fixture-lead',
    name: 'Northwind Studio redesign',
    platform: 'northwind.example',
    sourceUrl: 'https://northwind.example/projects',
    originalUrl: 'https://northwind.example/projects/redesign?utm_source=test#details',
    businessName: 'Northwind Studio',
    businessType: 'Design studio',
    industry: 'Professional services',
    requirement: 'Seeking a WordPress redesign',
    description: 'A business is looking for a new WordPress website.',
    budget: '$5,000',
    location: 'Dublin',
    publicEmails: ['hello@northwind.example'],
    publicPhones: ['+15550100123'],
    publicWhatsApp: '+15550100123',
    publicSocialProfiles: [],
    contactProvenance: [{
      type: 'email',
      value: 'hello@northwind.example',
      sourceUrl: 'https://northwind.example/projects',
      extractionMethod: 'visible-text',
      sourceType: 'visible-text',
      sourceLocation: 'article.listing-card',
      evidenceReference: 'fixture:lead-1:email',
      evidence: [evidence],
      confidence: 0.9,
      discoveredAt: timestamp,
    }],
    websiteUrl: 'https://northwind.example',
    category: 'potential-website-client',
    opportunityClassification: 'wordpress',
    leadScore: 85,
    scoreReasons: ['Service evidence: wordpress (+30)'],
    confidence: 0.8,
    evidence: [evidence],
    discoveredAt: timestamp,
    dedupeKey: 'untrusted-source-supplied-key',
    ...overrides,
  }
}

function createDatabase(LeadDatabase, LeadRepository, name = `LeadScopeTest-${randomUUID()}`, now = () => timestamp) {
  const database = new LeadDatabase(name)
  const repository = new LeadRepository(database, now, () => `saved:${randomUUID()}`)
  return { database, repository, name }
}

async function check(name, run) {
  await run()
  console.log(`PASS ${name}`)
}

try {
  const [databaseModule, repositoryModule, identityModule, csvModule] = await Promise.all([
    server.ssrLoadModule('/src/data/lead-database.ts'),
    server.ssrLoadModule('/src/data/repositories/lead-repository.ts'),
    server.ssrLoadModule('/src/leads/lead-identity.ts'),
    server.ssrLoadModule('/src/leads/lead-csv.ts'),
  ])
  const { LeadDatabase } = databaseModule
  const { LeadRepository, filterAndSortSavedLeads } = repositoryModule
  const { createLeadIdentityKey } = identityModule
  const { serializeSavedLeadsCsv } = csvModule

  await check('identity normalizes tracking parameters and rejects mismatched or credentialed sources', async () => {
    assert.equal(
      createLeadIdentityKey(
        'northwind.example',
        'https://northwind.example/projects',
        'https://northwind.example/lead?id=7&utm_campaign=summer#contact',
      ),
      'northwind.example|https://northwind.example/lead?id=7',
    )
    assert.throws(
      () => createLeadIdentityKey('other.example', 'https://northwind.example/projects', 'https://northwind.example/lead'),
      /platform must match/i,
    )
    assert.throws(
      () => createLeadIdentityKey('user@northwind.example', 'https://user:pass@northwind.example/projects', 'https://northwind.example/lead'),
      /platform must match/i,
    )
    assert.throws(
      () => createLeadIdentityKey('northwind.example', 'https://northwind.example/projects', 'https://user:pass@northwind.example/lead'),
      /credential-free/i,
    )
  })

  await check('save validates records and duplicate saves update one row while retaining evidence and timestamps', async () => {
    const { database, repository, name } = createDatabase(LeadDatabase, LeadRepository)
    try {
      const first = await repository.saveOrUpdate(createLead())
      assert.equal(first.outcome, 'saved')
      assert.match(first.lead.leadId, /^saved:/)
      assert.equal(first.lead.dedupeKey, 'northwind.example|https://northwind.example/projects/redesign')
      assert.equal(first.lead.savedAt, timestamp)

      const nextTimestamp = '2026-12-02T10:00:00.000Z'
      const updatedRecord = createLead({
        leadId: 'scan:second-run',
        name: 'Northwind Studio website project',
        sourceUrl: 'https://northwind.example/contact',
        originalUrl: 'https://northwind.example/projects/redesign?utm_campaign=second#brief',
        requirement: 'Seeking a current WordPress website redesign',
        confidence: 0.7,
        discoveredAt: nextTimestamp,
        evidence: [
          evidence,
          { ...evidence, reference: 'fixture:lead-1:second', evidence: 'The project is still open.' },
        ],
        contactProvenance: [{
          ...createLead().contactProvenance[0],
          evidenceReference: 'fixture:lead-1:email-second',
          evidence: [{ ...evidence, reference: 'fixture:lead-1:email-second' }],
          discoveredAt: nextTimestamp,
        }],
      })
      const second = await repository.saveOrUpdate(updatedRecord)
      assert.equal(second.outcome, 'updated')
      assert.equal(second.lead.leadId, first.lead.leadId)
      assert.equal(second.lead.savedAt, timestamp)
      assert.equal(second.lead.discoveredAt, timestamp)
      assert.equal(second.lead.lastSeenAt, nextTimestamp)
      assert.equal(second.lead.confidence, 0.8)
      assert.equal(second.lead.sourceUrl, 'https://northwind.example/contact')
      assert.equal(second.lead.publicEmails[0], 'hello@northwind.example')
      assert.deepEqual(second.lead.sourceUrls, [
        'https://northwind.example/projects',
        'https://northwind.example/contact',
      ])
      assert.equal(second.lead.evidence.length, 2)
      assert.equal(second.lead.contactProvenance[0].evidence.length, 2)
      assert.equal((await repository.listSavedLeads()).length, 1)

      await assert.rejects(
        repository.saveOrUpdate(createLead({ publicEmails: ['not-an-email'] })),
        /Invalid email|email/i,
      )
      assert.equal((await repository.listSavedLeads()).length, 1)
    } finally {
      await database.delete()
    }
  })

  await check('saved lead update, filtering, sorting, and deletion operate on validated records', async () => {
    let clock = timestamp
    const { database, repository } = createDatabase(
      LeadDatabase,
      LeadRepository,
      `LeadScopeTest-${randomUUID()}`,
      () => clock,
    )
    try {
      const first = await repository.saveOrUpdate(createLead())
      const second = await repository.saveOrUpdate(createLead({
        leadId: 'scan:second-project',
        name: 'Harbor Cafe Shopify project',
        originalUrl: 'https://northwind.example/projects/shopify',
        category: 'project-opportunity',
        opportunityClassification: 'shopify',
        leadScore: 62,
        requirement: 'Need a Shopify storefront refresh',
        discoveredAt: '2026-12-03T10:00:00.000Z',
        dedupeKey: 'ignored',
      }))
      clock = '2026-12-04T10:00:00.000Z'
      await repository.saveOrUpdate(createLead({ discoveredAt: clock }))
      clock = '2026-12-05T10:00:00.000Z'
      const updated = await repository.updateSavedLead(first.lead.leadId, {
        ...createLead(),
        requirement: 'Updated and confirmed WordPress website requirement',
      })
      assert.equal(updated.requirement, 'Updated and confirmed WordPress website requirement')
      assert.equal(updated.savedAt, timestamp)
      assert.equal(updated.lastSeenAt, '2026-12-04T10:00:00.000Z')
      assert.equal(updated.updatedAt, clock)

      const filtered = await repository.listSavedLeads({
        query: 'confirmed WordPress',
        category: 'potential-website-client',
      })
      assert.equal(filtered.length, 1)
      assert.equal(filtered[0].leadId, first.lead.leadId)

      const byScore = filterAndSortSavedLeads(
        await repository.listSavedLeads(),
        { minScore: 60, maxScore: 79, sortBy: 'leadScore', sortDirection: 'desc' },
      )
      assert.deepEqual(byScore.map((lead) => lead.leadId), [second.lead.leadId])
      assert.equal(await repository.deleteSavedLead(second.lead.leadId), true)
      assert.equal(await repository.deleteSavedLead(second.lead.leadId), false)
      await assert.rejects(
        repository.updateSavedLead('missing-lead', createLead()),
        /was not found/i,
      )
      assert.equal((await repository.listSavedLeads()).length, 1)
    } finally {
      await database.delete()
    }
  })

  await check('saved records persist after closing and reopening the IndexedDB database', async () => {
    const name = `LeadScopeReloadTest-${randomUUID()}`
    const firstDatabase = new LeadDatabase(name)
    const firstRepository = new LeadRepository(firstDatabase, () => timestamp, () => `saved:${randomUUID()}`)
    await firstRepository.saveOrUpdate(createLead())
    firstDatabase.close()

    const reopenedDatabase = new LeadDatabase(name)
    try {
      const reopenedRepository = new LeadRepository(reopenedDatabase)
      const saved = await reopenedRepository.listSavedLeads()
      assert.equal(saved.length, 1)
      assert.equal(saved[0].name, 'Northwind Studio redesign')
      assert.equal(saved[0].evidence[0].reference, 'fixture:lead-1')
      assert.equal(saved[0].savedAt, timestamp)
    } finally {
      await reopenedDatabase.delete()
    }
  })

  await check('CSV preserves provenance and timestamps while escaping cells and neutralizing formulas', async () => {
    const { database, repository } = createDatabase(LeadDatabase, LeadRepository)
    try {
      const { lead } = await repository.saveOrUpdate(createLead({
        name: '=HYPERLINK("https://example.invalid","Open")',
        description: '=SUM(1,1)',
      }))
      const csv = serializeSavedLeadsCsv([lead])
      assert.ok(csv.startsWith('\uFEFF'))
      assert.ok(csv.includes('"\'=HYPERLINK(""https://example.invalid"",""Open"")"'))
      assert.ok(csv.includes('"\'=SUM(1,1)"'))
      assert.ok(csv.includes('"Contact provenance"'))
      assert.ok(csv.includes('"Source URLs"'))
      assert.ok(csv.includes('"Saved at"'))
      assert.ok(csv.includes('"Last seen at"'))
    } finally {
      await database.delete()
    }
  })
} finally {
  await server.close()
}
