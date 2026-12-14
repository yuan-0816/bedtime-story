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

await page.goto ('http://localhost:8080/?hd=0', { waitUntil : 'networkidle2', timeout : 60000 });
await page.waitForFunction (() => !document.querySelector ('.ov_progress'), { timeout : 60000 });
await new Promise ((resolve) => setTimeout (resolve, 1500));

async function SetView (azimuthDegrees, elevationDegrees) {
    return page.evaluate ((azimuth, elevation) => {
        const website = window.O3DV_WEBSITE;
        const camera = website.viewer.GetCamera ();
        const center = camera.center;
        const distance = 30;
        const az = azimuth * Math.PI / 180;
        const el = elevation * Math.PI / 180;
        camera.eye.x = center.x + distance * Math.cos (el) * Math.cos (az);
        camera.eye.y = center.y + distance * Math.sin (el);
        camera.eye.z = center.z + distance * Math.cos (el) * Math.sin (az);
        website.viewer.SetCamera (camera);
        return {
            state : website.GetSectionState (),
            planes : website.viewer.renderer.clippingPlanes.map ((plane) => ({
                normal : plane.normal.toArray ().map ((value) => Number (value.toFixed (3))),
                constant : Number (plane.constant.toFixed (3))
            }))
        };
    }, azimuthDegrees, elevationDegrees);
}

async function Capture (name, azimuth, elevation) {
    const result = await SetView (azimuth, elevation);
    await new Promise ((resolve) => setTimeout (resolve, 500));
    const button = await page.$eval ('#section_toggle', (element) => element.textContent);
    console.log (name, JSON.stringify (result.state), 'button:', button);
    await page.screenshot ({ path : `${process.env.TEMP}\\face-${name}.png` });
}

await Capture ('top', 45, 80);
await Capture ('front', 0, 40);
await Capture ('back', 270, 40);
await Capture ('diagonal', 45, 55);

const insideState = await page.evaluate (() => {
    const website = window.O3DV_WEBSITE;
    const camera = website.viewer.GetCamera ();
    camera.eye.x = camera.center.x + 0.3;
    camera.eye.y = camera.center.y + 0.2;
    camera.eye.z = camera.center.z + 0.3;
    website.viewer.SetCamera (camera);
    return website.GetSectionState ();
});
await new Promise ((resolve) => setTimeout (resolve, 500));
const insideButton = await page.$eval ('#section_toggle', (element) => element.textContent);
console.log ('inside', JSON.stringify (insideState), 'button:', insideButton);
await page.screenshot ({ path : process.env.TEMP + '\\face-inside.png' });

const outsideState = await SetView (45, 55);
await new Promise ((resolve) => setTimeout (resolve, 500));
const outsideButton = await page.$eval ('#section_toggle', (element) => element.textContent);
console.log ('outside', JSON.stringify (outsideState.state), 'button:', outsideButton);

await page.$eval ('#section_depth', (element) => {
    element.value = '8';
    element.dispatchEvent (new Event ('input', { bubbles : true }));
});
await new Promise ((resolve) => setTimeout (resolve, 500));
const depthValue = await page.$eval ('#section_depth_value', (element) => element.textContent);
const depthState = await page.evaluate (() => window.O3DV_WEBSITE.GetSectionState ());
console.log ('depth 8%', JSON.stringify (depthState), 'label:', depthValue);
await page.screenshot ({ path : process.env.TEMP + '\\face-depth-8.png' });

await browser.close ();
