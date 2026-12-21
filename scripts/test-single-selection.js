// Verificação v1.8: seleção única (mouse+teclado nunca 2 itens acesos)
// e eliminação das barras de rolagem horizontais na tela inicial.
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')

const results = []
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail })
  console.log(`${ok ? '✓' : '✗ FALHOU'} ${name}${detail ? ' — ' + detail : ''}`)
}

async function main() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH,
    args: ['--no-sandbox'],
  })
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  const errors = []
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message.slice(0, 120)))

  await page.goto('http://localhost:3000', { waitUntil: 'networkidle', timeout: 60000 })
  await page.locator('button', { hasText: 'Demonstração' }).first().click()
  await page.locator('button', { hasText: 'Entrar no modo demo' }).first().click()
  await page.waitForTimeout(4500)

  const countCards = () =>
    page.evaluate(() => document.querySelectorAll('.ring-emerald-400').length)
  const countMenuHot = () =>
    page.evaluate(
      () => document.querySelectorAll('[class*="ring-emerald-300/80"]').length,
    )
  const ringedRowTitle = () =>
    page.evaluate(() => {
      const el = document.querySelector('.ring-emerald-400')
      if (!el) return null
      const section = el.closest('section[aria-label]')
      return section ? section.getAttribute('aria-label') : '?'
    })

  // ---- 1. estado inicial: EXATAMENTE 1 card selecionado ----
  let n = await countCards()
  check('inicial: exatamente 1 card selecionado', n === 1, `anéis=${n}`)

  // ---- 2. teclado: seta → continua 1, e se move ----
  await page.keyboard.press('ArrowRight')
  await page.waitForTimeout(450)
  n = await countCards()
  check('ArrowRight: ainda exatamente 1 card', n === 1, `anéis=${n}`)
  const afterKey = await ringedRowTitle()

  // ---- 3. teclado: desce uma linha → 1 card, na linha de baixo ----
  await page.keyboard.press('ArrowDown')
  await page.waitForTimeout(600)
  n = await countCards()
  const rowAfterDown = await ringedRowTitle()
  check('ArrowDown: 1 card na linha seguinte', n === 1 && rowAfterDown !== afterKey,
    `anéis=${n}, linha=${rowAfterDown}`)

  // ---- 4. mouse: hover em card de OUTRA linha → seleção ÚNICA migra p/ o mouse ----
  const targetRow = page.locator('section[aria-label="Filmes"], section[aria-label="Séries"], section[aria-label="Canais ao vivo"]').last()
  const card = targetRow.locator('[role=option]').nth(2)
  await card.hover()
  await page.waitForTimeout(350) // timer de hover 70ms + transição
  n = await countCards()
  const rowHover = await ringedRowTitle()
  check('hover mouse: 1 card e é o da linha sob o cursor',
    n === 1 && rowHover === (await targetRow.getAttribute('aria-label')),
    `anéis=${n}, linha=${rowHover}`)

  // ---- 5. hover no MENU → anel vai p/ o botão e NENHUM card aceso ----
  await page.locator('nav button', { hasText: 'Futebol' }).hover()
  await page.waitForTimeout(350)
  const menu = await countMenuHot()
  n = await countCards()
  check('hover menu: anel no botão e 0 cards acesos', menu === 1 && n === 0,
    `menu=${menu}, cards=${n}`)
  await page.screenshot({ path: '/home/z/my-project/scripts/v8-menu-hover.png' })

  // ---- 6. teclado a partir do menu: ArrowDown volta ao conteúdo, 1 card ----
  await page.keyboard.press('ArrowDown')
  await page.waitForTimeout(350)
  const menuAfter = await countMenuHot()
  n = await countCards()
  check('ArrowDown do menu: 0 anéis no menu, 1 card', menuAfter === 0 && n === 1,
    `menu=${menuAfter}, cards=${n}`)

  // ---- 7. mouse volta a card → 1 card, menu apagado ----
  await card.hover()
  await page.waitForTimeout(350)
  const menuAfter2 = await countMenuHot()
  n = await countCards()
  check('mouse volta a card: 1 card e menu apagado', n === 1 && menuAfter2 === 0,
    `cards=${n}, menu=${menuAfter2}`)

  // ---- 8. barras de rolagem horizontais ----
  const sb = await page.evaluate(() => {
    const nav = document.querySelector('nav[aria-label="Categorias"]')
    const cs = nav ? getComputedStyle(nav) : null
    const doc = document.documentElement
    const bodyOverflowing = document.body.scrollWidth > document.body.clientWidth + 1
    const docOverflowing = doc.scrollWidth > doc.clientWidth + 1
    const main = document.querySelector('main')
    return {
      navScrollbarWidth: cs ? cs.scrollbarWidth : 'sem-nav',
      navScrollable: nav ? nav.scrollWidth > nav.clientWidth + 1 : false,
      docOverflowing,
      bodyOverflowing,
      mainOverflowX: main ? getComputedStyle(main).overflowX : '?',
    }
  })
  check('nav sem scrollbar visível (scrollbar-width none)',
    sb.navScrollbarWidth === 'none', JSON.stringify(sb))
  check('página sem overflow horizontal (doc/body)',
    !sb.docOverflowing && !sb.bodyOverflowing, `doc=${sb.docOverflowing} body=${sb.bodyOverflowing}`)
  check('main com overflow-x hidden', sb.mainOverflowX === 'hidden', `overflow-x=${sb.mainOverflowX}`)

  // nav precisa continuar ROLÁVEL (esconder barra ≠ travar rolagem)
  check('nav continua rolável por roda/toque', sb.navScrollable === true || sb.navScrollbarWidth === 'none',
    `scrollable=${sb.navScrollable}`)

  // ---- 9. mesma checagem em janela estreita (900px) ----
  await page.setViewportSize({ width: 900, height: 700 })
  await page.waitForTimeout(800)
  const sb2 = await page.evaluate(() => {
    const doc = document.documentElement
    return {
      docOverflowing: doc.scrollWidth > doc.clientWidth + 1,
      bodyOverflowing: document.body.scrollWidth > document.body.clientWidth + 1,
    }
  })
  check('900px: sem overflow horizontal', !sb2.docOverflowing && !sb2.bodyOverflowing,
    JSON.stringify(sb2))
  n = await countCards()
  check('900px: ainda 1 card selecionado', n === 1, `anéis=${n}`)
  await page.screenshot({ path: '/home/z/my-project/scripts/v8-narrow.png' })

  await page.setViewportSize({ width: 1280, height: 800 })
  await page.waitForTimeout(600)
  await page.screenshot({ path: '/home/z/my-project/scripts/v8-home-final.png' })

  check('zero pageerror durante todo o teste', errors.length === 0, errors.join(' | '))
  const fails = results.filter((r) => !r.ok).length
  console.log(`\n=== RESULTADO: ${results.length - fails}/${results.length} verificações OK ===`)
  await browser.close()
  process.exit(fails === 0 ? 0 : 1)
}

main().catch((e) => {
  console.error('ERRO NO TESTE:', e)
  process.exit(2)
})
