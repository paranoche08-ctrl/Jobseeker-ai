const {chromium}=require('playwright');const {spawn}=require('child_process');const fs=require('fs');
(async()=>{
 const mode=process.argv[2]||'stills';
 const b=await chromium.launch();const p=await b.newPage({viewport:{width:1920,height:1080}});
 p.on('console',m=>console.log('PAGE',m.text()));p.on('pageerror',e=>console.log('ERR',e.message));
 await p.goto('file://'+__dirname+'/index.html');await p.evaluate(()=>document.fonts.ready);
 await p.evaluate(async()=>{for(const w of [200,500,600,700,800])await document.fonts.load(`${w} 40px IX`)});
 const grab=t=>p.evaluate(t=>{render(t);return document.getElementById('c').toDataURL('image/jpeg',0.93)},t);
 if(mode==='stills'){
  const ts=process.argv.slice(3).map(Number);
  for(const t of ts){const d=await grab(t);fs.writeFileSync(`still_${t}.jpg`,Buffer.from(d.split(',')[1],'base64'))}
 } else {
  const FPS=30,DUR=50,n=FPS*DUR;
  const ff=spawn('ffmpeg',['-y','-loglevel','error','-f','image2pipe','-framerate',''+FPS,'-c:v','mjpeg','-i','-','-i','music.wav',
   '-c:v','libx264','-preset','medium','-crf','17','-pix_fmt','yuv420p','-c:a','aac','-b:a','256k','-movflags','+faststart','-shortest','SKIE_Promo.mp4'],{stdio:['pipe','inherit','inherit']});
  const t0=Date.now();
  for(let i=0;i<n;i++){const d=await grab(i/FPS);const buf=Buffer.from(d.split(',')[1],'base64');
   if(!ff.stdin.write(buf))await new Promise(r=>ff.stdin.once('drain',r));
   if(i%150==0)console.log('frame',i,((Date.now()-t0)/1000).toFixed(0)+'s')}
  ff.stdin.end();await new Promise(r=>ff.on('close',r));
 }
 await b.close();
})();
