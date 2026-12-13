import asyncio
from playwright.async_api import async_playwright
async def pin(pg, cifre):
    for c in cifre: await pg.click(f"#tastierino button:text-is('{c}')")
    await pg.click("#tastierino button.ok")
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); ctx=await b.new_context(viewport={"width":390,"height":844},device_scale_factor=2, locale="it-IT")
        pg=await ctx.new_page(); log=[]; pg.on("pageerror",lambda e:log.append(str(e)))
        await pg.goto("http://127.0.0.1:8765/index.html")
        await pg.set_input_files("#file","/tmp/busta-nov2025.pdf"); await pg.wait_for_selector("#risultato:not(.nascosto)")
        await pg.click("#p-crea"); await pin(pg,"1234"); await pin(pg,"1234"); await pg.wait_for_timeout(500)
        await pg.click("#nav button[data-tab=impostazioni]"); await pg.click("#imp-diario"); await pg.wait_for_timeout(300)
        await pg.fill("[data-k$='-03'] input[data-c=e]","08:30"); await pg.dispatch_event("[data-k$='-03'] input[data-c=e]","change")
        await pg.locator(".giorno-diario").nth(3).scroll_into_view_if_needed(); await pg.screenshot(path="/tmp/a8.png")
        print(log); await b.close()
asyncio.run(main())
