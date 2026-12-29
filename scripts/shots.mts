import { activityFixtureItems, addActivityFixture, pointerAway, setWindowViewport, startDemoConversation, windowTarget, type Page, type Pilot, type SceneContext } from '@miorin/dsh-plugin-shots'

const section = `document.querySelector('.dah')`
const heading = `document.querySelector('.dah-heading')`
const rows = `[...document.querySelectorAll('.dah-list .dah-row')].filter(row => row.getClientRects().length > 0)`

async function prepareActivityHub(page: Page, context: SceneContext) {
  await startDemoConversation(page, context.locale)
  await page.waitFor(`Boolean(${section}) && Boolean(${heading})`, 30_000)
  if (await page.eval(`(${heading})?.getAttribute('aria-expanded') === 'false'`)) {
    assertClick(await page.click(heading))
    await page.waitFor(`(${heading})?.getAttribute('aria-expanded') === 'true'`)
  }
  const fixture = activityFixtureItems(context.locale)
  const ordered = [
    ...fixture.filter(item => item.urgency === 'attention').sort((a, b) => a.timestamp - b.timestamp),
    ...fixture.filter(item => item.urgency !== 'attention').sort((a, b) => b.timestamp - a.timestamp),
  ]
  const expected = ordered.map(item => ({
    title: item.title, kind: item.kindLabel, source: item.subtitle, meta: item.meta,
  }))
  const witness = await page.waitFor(`(() => {
    const box = ${section}
    const button = ${heading}
    const items = ${rows}
    if (!box || !button || items.length !== ${expected.length}) return false
    const actual = items.map(row => ({
      title: row.querySelector('.dah-row-title')?.innerText.trim(),
      kind: row.querySelector('.dah-kind')?.innerText.trim(),
      source: row.querySelector('.dah-source')?.innerText.trim(),
      meta: row.querySelector('.dah-meta')?.innerText.trim(),
    }))
    if (JSON.stringify(actual) !== ${JSON.stringify(JSON.stringify(expected))}) return false
    return {
      title: button.querySelector('.dah-title')?.innerText.trim(),
      count: button.querySelector('.dah-count')?.innerText.trim(),
      expanded: button.getAttribute('aria-expanded'),
      rows: actual,
    }
  })()`, 30_000)
  await pointerAway(page)
  await page.eval('document.activeElement?.blur?.()')
  return witness
}

const pilot: Pilot = {
  locales: ['zh', 'en'],
  model: { modelName: 'DeepSeek' },
  async seed({ home }, context) {
    await addActivityFixture(home, context.locale)
  },
  scenes: [
    {
      id: 'main',
      async capture(page, context) {
        const witness = await prepareActivityHub(page, context)
        return { finder: section, padding: 10, witness }
      },
    },
    {
      id: 'window',
      explicit: true,
      async capture(page, context) {
        await setWindowViewport(page)
        const witness = await prepareActivityHub(page, context)
        return windowTarget(witness)
      },
    },
  ],
}

function assertClick(outcome: unknown) {
  if (typeof outcome !== 'object') throw new Error(`Could not expand the Activity hub: ${String(outcome)}`)
}

export default pilot
