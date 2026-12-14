import puppeteer from 'puppeteer-core';
import path from 'node:path';

const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const baseUrl = process.env.VIEWER_URL || 'http://localhost:8080/?hd=1';
const outDir = process.env.TEMP || '.';
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const browser = await puppeteer.launch ({
    executablePath : chromePath,
    headless : 'new',
    args : [
        '--use-angle=swiftshader',
        '--enable-unsafe-swiftshader',
        '--hide-scrollbars',
        '--no-sandbox'
    ]
});

const page = await browser.newPage ();
await page.setViewport ({ width : 1440, height : 900, deviceScaleFactor : 1 });
page.on ('console', (message) => {
    if (message.type () === 'error') {
        console.log ('[console]', message.text ());
    }
});
page.on ('pageerror', (error) => {
    console.log ('[pageerror]', error.message);
});

await page.goto (baseUrl, { waitUntil : 'networkidle2', timeout : 60000 });
await page.waitForFunction (() => !document.querySelector ('.ov_progress'), { timeout : 60000 });
await sleep (1500);
await page.screenshot ({ path : path.join (outDir, 'test-desktop.png') });

const panelPrompt = await page.evaluate (() => {
    const measureButton = document.querySelector ('[alt="測量"]');
    return measureButton ? measureButton.textContent : 'missing';
});
console.log ('measure button:', JSON.stringify (panelPrompt));

await page.click ('[alt="測量"]');
await page.waitForSelector ('.ov_measure_panel', { timeout : 10000 });
console.log ('prompt:', await page.$eval ('.ov_measure_panel', (element) => element.innerText));

const canvasBox = await page.$eval ('#main_viewer canvas', (canvas) => {
    const rect = canvas.getBoundingClientRect ();
    return { x : rect.x, y : rect.y, width : rect.width, height : rect.height };
});

const points = [
    [0.42, 0.55],
    [0.56, 0.42],
    [0.45, 0.60],
    [0.58, 0.55]
];
for (const [fx, fy] of points) {
    const x = canvasBox.x + canvasBox.width * fx;
    const y = canvasBox.y + canvasBox.height * fy;
    await page.mouse.click (x, y);
    await sleep (250);
    const text = await page.$eval ('.ov_measure_panel', (element) => element.innerText);
    console.log (`click ${fx},${fy}:`, JSON.stringify (text));
    if (text.includes ('兩點距離') || text.includes ('平行面距離')) {
        break;
    }
}

await page.screenshot ({ path : path.join (outDir, 'test-measure.png') });

const hasSelect = await page.$ ('.ov_measure_unit_select');
if (hasSelect) {
    for (const unit of ['cm', 'mm', 'm']) {
        await page.select ('.ov_measure_unit_select', unit);
        await sleep (200);
        console.log (`unit ${unit}:`, JSON.stringify (await page.$eval ('.ov_measure_panel', (element) => element.innerText)));
    }
    await page.screenshot ({ path : path.join (outDir, 'test-measure-units.png') });
}

await browser.close ();
console.log ('done');
