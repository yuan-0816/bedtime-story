import puppeteer from 'puppeteer-core';
import path from 'node:path';

const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const baseUrl = process.env.VIEWER_URL || 'http://localhost:8080/?hd=0';
const outDir = process.env.TEMP || '.';
const sleep = (ms) => new Promise((resolve) => setTimeout (resolve, ms));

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
await page.setViewport ({ width : 390, height : 844, deviceScaleFactor : 2, hasTouch : true, isMobile : true });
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
await page.screenshot ({ path : path.join (outDir, 'mobile-home.png') });

const info = await page.evaluate (() => {
    const measureButton = document.querySelector ('[alt="測量"]');
    const canvas = document.querySelector ('#main_viewer canvas');
    const measureRect = measureButton ? measureButton.getBoundingClientRect () : null;
    const canvasRect = canvas ? canvas.getBoundingClientRect () : null;
    return {
        measureVisible : !!measureButton && getComputedStyle (measureButton).display !== 'none' && measureRect.width > 0,
        measureRect : measureRect ? { x : measureRect.x, y : measureRect.y, width : measureRect.width, height : measureRect.height } : null,
        canvasRect : canvasRect ? { x : canvasRect.x, y : canvasRect.y, width : canvasRect.width, height : canvasRect.height } : null,
        bodyScrollWidth : document.body.scrollWidth,
        windowWidth : window.innerWidth
    };
});
console.log (JSON.stringify (info, null, 2));

await page.tap ('[alt="測量"]');
await page.waitForSelector ('.ov_measure_panel', { timeout : 10000 });
console.log ('prompt:', JSON.stringify (await page.$eval ('.ov_measure_panel', (element) => element.innerText)));

const canvas = info.canvasRect;
const points = [
    [0.64, 0.41],
    [0.51, 0.58],
    [0.62, 0.55],
    [0.45, 0.55]
];
for (const [fx, fy] of points) {
    const x = canvas.x + canvas.width * fx;
    const y = canvas.y + canvas.height * fy;
    await page.touchscreen.tap (x, y);
    await sleep (300);
    const text = await page.$eval ('.ov_measure_panel', (element) => element.innerText);
    console.log (`tap ${fx},${fy}:`, JSON.stringify (text));
    if (text.includes ('兩點距離') || text.includes ('平行面距離')) {
        break;
    }
}

await page.screenshot ({ path : path.join (outDir, 'mobile-measure.png') });

const sectionBefore = await page.evaluate (() => {
    return {
        text : document.getElementById ('section_toggle').textContent,
        enabled : window.O3DV_WEBSITE.IsSectionCutEnabled ()
    };
});
await page.tap ('#section_toggle');
await sleep (400);
const sectionAfter = await page.evaluate (() => {
    return {
        text : document.getElementById ('section_toggle').textContent,
        enabled : window.O3DV_WEBSITE.IsSectionCutEnabled ()
    };
});
console.log ('section toggle:', JSON.stringify ({ before : sectionBefore, after : sectionAfter }));

await page.select ('#model_select', '2');
await page.waitForFunction (() => {
    return window.location.hash.indexOf ('models/2/') !== -1 && !document.querySelector ('.ov_progress');
}, { timeout : 60000 });
await sleep (1200);
const model2State = await page.evaluate (() => {
    return {
        hash : window.location.hash,
        select : document.getElementById ('model_select').value,
        section : document.getElementById ('section_toggle').textContent,
        enabled : window.O3DV_WEBSITE.IsSectionCutEnabled ()
    };
});
console.log ('mobile model 2:', JSON.stringify (model2State));
await page.screenshot ({ path : path.join (outDir, 'mobile-model2.png') });

await browser.close ();
console.log ('done');
