import {findOverflow} from './overflow-check.mjs';
import { WIDTHS, discoverRoutes } from './launch-routes.mjs';
import { chromium } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
const root=process.cwd();
const routes=await discoverRoutes(root);
const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL || 'msedge'});
const errors=[];
const brightImage = '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><rect width="800" height="600" fill="#fff"/></svg>';
const galleryFixture = '<section aria-label="Gallery test fixture"><div class="gallery-masonry"><div class="gallery-item"><img src="/contrast-test.svg" width="800" height="600" alt="White test card"><div class="gallery-item-overlay"><div><div class="gallery-item-title">White test card</div><div class="gallery-item-meta">Test caption</div></div></div></div></div></section>';

async function checkGalleryFixture(context, width) {
 const page = await context.newPage();
 try {
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('https://ktp.test/gallery-contrast-fixture.html');
  const tile = page.getByRole('button',{name:'Open White test card in lightbox'});
  await tile.focus();
  // Tab back and forward so the overlay is exposed by real keyboard focus.
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  if (!await tile.evaluate(el=>el===document.activeElement&&el.matches(':focus-visible'))) {
   errors.push(`gallery fixture ${width}: tile did not take visible keyboard focus`);
  }
  const caption = page.locator('.gallery-item-meta');
  const hasBacking = await caption.evaluate(el=>{
   const layer = getComputedStyle(el.parentElement);
   return getComputedStyle(el).visibility==='visible' && /^rgb\(\d+, \d+, \d+\)$/.test(layer.backgroundColor);
  });
  if (!hasBacking) errors.push(`gallery fixture ${width}: caption has no opaque backing`);
  await page.keyboard.press('Enter');
  if (!await page.getByRole('button',{name:'Close image preview'}).evaluate(el=>el===document.activeElement)) {
   errors.push(`gallery fixture ${width}: reduced-motion lightbox did not take focus on open`);
  }
  await page.keyboard.press('Escape');
  if (!await tile.evaluate(el=>el===document.activeElement)) {
   errors.push(`gallery fixture ${width}: Escape did not return focus to the tile`);
  }
 } finally {
  await page.close();
 }
}
try {
 for(const width of WIDTHS) {
  const context=await browser.newContext({viewport:{width,height:900}});
  await context.addInitScript(()=>{window.__cspViolations=[];document.addEventListener('securitypolicyviolation',event=>window.__cspViolations.push(event.effectiveDirective));});
  await context.route('**/*',async route=>{
   const u=new URL(route.request().url());
   if(u.hostname!=='ktp.test')return route.abort();
   if(u.pathname==='/contrast-test.svg')return route.fulfill({body:brightImage,contentType:'image/svg+xml'});
   if(u.pathname==='/gallery-contrast-fixture.html') {
    const source=await fs.readFile(path.join(root,'gallery.html'),'utf8');
    return route.fulfill({body:source.replace('</main>',galleryFixture+'</main>'),contentType:'text/html'});
   }
   const name=decodeURIComponent(u.pathname)==='/'?'index.html':decodeURIComponent(u.pathname).slice(1);
   const file=path.resolve(root,name);
   if(!file.startsWith(root+path.sep))return route.abort();
   try {await route.fulfill({path:file,contentType:({'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.md':'text/plain'})[path.extname(file)]||'application/octet-stream'});}catch{await route.fulfill({status:404,body:'Not found'});}
  });
  for(const name of routes){
   const page=await context.newPage();
   await page.goto('https://ktp.test/'+name,{waitUntil:'networkidle'});
   await page.evaluate(()=>document.fonts.ready);
   if(await page.locator('main').count()!==1||await page.locator('h1').count()!==1)errors.push(name+' '+width+': one main and one h1 required');
   await page.keyboard.press('Tab');
   if(!await page.evaluate(()=>document.activeElement?.classList.contains('skip-link')))errors.push(name+' '+width+': first keyboard stop must be skip link');
   else { await page.keyboard.press('Enter'); if(!await page.evaluate(()=>document.activeElement?.id==='main-content'))errors.push(name+' '+width+': skip link did not move focus to main'); }
   const currentLink=page.locator('.main-nav a');
   for(const link of await currentLink.all()) {
    const href=await link.getAttribute('href');
    if(href===name && await link.getAttribute('aria-current')!=='page')errors.push(name+' '+width+': current page is not announced');
    if(href!==name && await link.getAttribute('aria-current')==='page')errors.push(name+' '+width+': wrong current-page marker');
   }
   const toggle=page.locator('#nav-toggle');
   if(width<=768 && await toggle.count() && await toggle.isVisible()) {
    await toggle.focus();await page.keyboard.press('Enter');
    if(await toggle.getAttribute('aria-expanded')!=='true'||!await page.evaluate(()=>document.querySelector('#nav')?.contains(document.activeElement)))errors.push(name+' '+width+': menu did not open with focus');
    if(await toggle.getAttribute('aria-label')!=='Close navigation')errors.push(name+' '+width+': close label missing');
    await page.keyboard.press('Shift+Tab');
    if(!await toggle.evaluate(el=>el===document.activeElement))errors.push(name+' '+width+': close button missing from focus cycle');
    await page.keyboard.press('Enter');
    if(await toggle.getAttribute('aria-expanded')!=='false'||await toggle.getAttribute('aria-label')!=='Open navigation')errors.push(name+' '+width+': keyboard close failed');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Escape');
    if(await toggle.getAttribute('aria-expanded')!=='false'||!await toggle.evaluate(el=>el===document.activeElement))errors.push(name+' '+width+': menu failed Escape/focus return');
   }
   // Check application events before axe's injected stylesheet-fetch helpers.
   const csp=await page.evaluate(()=>window.__cspViolations);
   if(csp.length)errors.push(name+' '+width+': CSP violations '+[...new Set(csp)].join(','));
   const axe=await new AxeBuilder({page}).analyze();
   const unknownContrast=axe.incomplete.filter(v=>v.id==='color-contrast').reduce((sum,v)=>sum+v.nodes.length,0);
   if(unknownContrast)console.log(name+' '+width+': '+unknownContrast+' contrast nodes require human review');
   const serious=axe.violations.filter(v=>['serious','critical'].includes(v.impact));
   if(serious.length)errors.push(`${name} ${width}: axe ${serious.map(v=>v.id).join(',')}`);
   const layout=await page.evaluate(()=>({images:[...document.images].filter(i=>!i.hasAttribute('alt')||!Number(i.getAttribute('width'))||!Number(i.getAttribute('height'))).map(i=>i.getAttribute('src'))}));
   const overflow=await page.evaluate(findOverflow);
   if(overflow.length)errors.push(`${name} ${width}: overflow or clipping ${JSON.stringify(overflow.slice(0,8))}`);
   if(layout.images.length)errors.push(`${name} ${width}: missing image alt/dimensions (${layout.images.length})`);
   await page.close();
  }
  await checkGalleryFixture(context,width);
  await context.close();
 }
}finally{await browser.close();}
assert.deepEqual(errors,[]);
console.log(`Launch browser checks passed: ${routes.length} routes at ${WIDTHS.join(", ")}px`);
