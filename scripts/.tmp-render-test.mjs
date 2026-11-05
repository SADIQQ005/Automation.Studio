import path from 'node:path';
import fs from 'node:fs';
import { bundle } from '@remotion/bundler';
import { openBrowser, renderFrames, selectComposition } from '@remotion/renderer';

const root='/Users/dicco/Documents/Automation.Studio';
const project=JSON.parse(fs.readFileSync('/var/folders/j1/cg84qcn17bvcbhlmdc6wfh8c0000gn/T/opencode/motion-props.json','utf8'));
const frames=process.argv.slice(2).map(Number);
const outDir='/var/folders/j1/cg84qcn17bvcbhlmdc6wfh8c0000gn/T/opencode/render-test-out';
fs.rmSync(outDir,{recursive:true,force:true});fs.mkdirSync(outDir,{recursive:true});
const serveUrl=await bundle({entryPoint:path.join(root,'src/engine/index.ts'),publicDir:null,onProgress:()=>{}});
const composition=await selectComposition({serveUrl,id:'MotionScene',inputProps:project,chromeMode:'chrome-for-testing',chromiumOptions:{gl:'angle'},timeoutInMilliseconds:180000});
console.log('composition',composition.durationInFrames,composition.fps);
const browser=await openBrowser('chrome',{chromiumOptions:{gl:'angle'},chromeMode:'chrome-for-testing'});
await renderFrames({composition:{...composition,durationInFrames:345,fps:30,width:1920,height:1080},serveUrl,inputProps:project,outputDir:outDir,frames,imageFormat:'png',chromeMode:'chrome-for-testing',chromiumOptions:{gl:'angle'},timeoutInMilliseconds:180000,puppeteerInstance:browser,concurrency:1,logLevel:'warn',onStart:()=>{},onFrameUpdate:()=>{}});
await browser.close({silent:true});
console.log(fs.readdirSync(outDir));
