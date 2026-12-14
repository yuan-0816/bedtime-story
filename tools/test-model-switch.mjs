import puppeteer from 'puppeteer-core';

const browser = await puppeteer.launch ({
    executablePath : 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    headless : 'new',
    args : [ '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox' ]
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

async function WaitForHashModel (modelId) {
    await page.waitForFunction ((id) => {
        return window.location.hash.indexOf (`models/${id}/`) !== -1 && !document.querySelector ('.ov_progress');
    }, { timeout : 60000 }, modelId);
    await new Promise ((resolve) => setTimeout (resolve, 1200));
}

async function ReadState (label) {
    const state = await page.evaluate (() => {
        const website = window.O3DV_WEBSITE;
        return {
            hash : window.location.hash,
            select : document.getElementById ('model_select').value,
            sectionButton : document.getElementById ('section_toggle').textContent,
            sectionEnabled : website && website.IsSectionCutEnabled (),
            quality : {
                text : document.getElementById ('quality_toggle').textContent,
                href : document.getElementById ('quality_toggle').getAttribute ('href')
            },
            measureActive : website && website.measureTool ? website.measureTool.IsActive () : null
        };
    });
    console.log (label, JSON.stringify (state));
}

await page.goto ('http://localhost:8080/?hd=0', { waitUntil : 'networkidle2', timeout : 60000 });
await WaitForHashModel ('1');
await ReadState ('model 1');
await page.screenshot ({ path : process.env.TEMP + '\\switch-model1.png' });

await page.select ('#model_select', '2');
await WaitForHashModel ('2');
await ReadState ('model 2');
await page.screenshot ({ path : process.env.TEMP + '\\switch-model2.png' });

await page.select ('#model_select', '1');
await WaitForHashModel ('1');
await ReadState ('back to model 1');

await browser.close ();
console.log ('done');
