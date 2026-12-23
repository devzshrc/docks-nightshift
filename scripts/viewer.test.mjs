import test from 'node:test'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {render} from './viewer.mjs'
test('offline report preserves failure and renders untrusted evidence as text',async()=>{
 const browser=await chromium.launch(process.env.SD_CHROME?{channel:'chrome'}:{})
 try{
 const page=await browser.newPage({viewport:{width:390,height:844}})
 const injection='<script>window.leak=true</script>'
 await page.setContent(render({runId:'demo',requirements:[
 {id:'R-07',quote:injection,status:'Failed',checks:[{name:'Member export',baseline:'Pass',current:'Fail',candidate:'Pass',evidence:injection}]},
 {id:'R-05',quote:'Fast?',status:'Blocked',checks:[]}
 ]}))
 assert.equal(await page.locator('h1').innerText(),'Hold this release')
 assert.equal(await page.evaluate(()=>window.leak),undefined)
 assert.equal(await page.evaluate(()=>document.body.scrollWidth),390)
 await page.locator('article:visible .trial > summary').first().click()
 await page.getByText("Replay command and raw evidence").click()
 assert.equal((await page.locator('article pre').innerText()).trim().endsWith(injection),true)
 await page.getByRole('button',{name:/Review/}).click()
 assert.equal(await page.locator('article:visible h2').innerText(),'Fast?')
 }finally{await browser.close()}
})
