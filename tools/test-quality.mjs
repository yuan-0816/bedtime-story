import puppeteer from 'puppeteer-core';

const browser = await puppeteer.launch ({
    executablePath : 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    headless : 'new',
    args : [
        '--use-angle=swiftshader',
        '--enable-unsafe-swiftshader',
        '--no-sandbox'
    ]
});

async function check (label, url, viewport) {
    const page = await browser.newPage ();
    await page.setViewport (viewport);
    await page.goto (url, { waitUntil : 'networkidle2', timeout : 60000 });
    await page.waitForFunction (() => !document.querySelector ('.ov_progress'), { timeout : 60000 });
    const data = await page.evaluate (() => ({
        hash : window.location.hash,
        toggle : document.getElementById ('quality_toggle') ? document.getElementById ('quality_toggle').textContent : null,
        href : document.getElementById ('quality_toggle') ? document.getElementById ('quality_toggle').getAttribute ('href') : null
    }));
    console.log (label, JSON.stringify (data));
    await page.close ();
}

const desktop = { width : 1440, height : 900, deviceScaleFactor : 1 };
const phone = { width : 390, height : 844, deviceScaleFactor : 2, hasTouch : true, isMobile : true };

await check ('desktop default', 'http://localhost:8080/', desktop);
await check ('desktop hd=0', 'http://localhost:8080/?hd=0', desktop);
await check ('phone default', 'http://localhost:8080/', phone);
await check ('phone hd=1', 'http://localhost:8080/?hd=1', phone);

await browser.close ();
