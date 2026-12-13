// PeakCut local editor. No media leaves the browser.
function peakCues(raw) {
  const stamp = t => t.replace(',', '.').split(':').reduce((v,n)=>v*60+Number(n),0);
  return raw.trim().split(/\r?\n\s*\n/).map(block=>{
    const lines=block.split(/\r?\n/), i=lines.findIndex(l=>l.includes('-->'));
    if(i<0) return null;
    const [start,end]=lines[i].split('-->').map(t=>stamp(t.trim()));
    return start>=0 && end>start && isFinite(end) ? {start,end,text:lines.slice(i+1).join(' ')} : null;
  }).filter(Boolean);
}
function peakCrop(w,h,x,y,width,height){
  const scale=Math.max(width/w,height/h);
  return [ (w-width/scale)/2,(h-height/scale)/2,width/scale,height/scale,x,y,width,height ];
}
function peakStudio(){
  const d=document.createElement('dialog');
  d.id='pc-editor';
  d.innerHTML=`<style>
  #pc-editor{background:var(--bg);color:var(--text);border:1px solid var(--line);border-radius:18px;width:min(950px,95vw);padding:22px;max-height:92vh;overflow:auto}
  #pc-editor::backdrop{background:#17120fc9}
  #pc-editor section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(300px,100%),1fr));gap:20px}
  #pc-editor label{display:block;margin:10px 0;font-weight:600}
  #pc-editor :is(input,textarea,select,button){padding:8px;color:inherit;background:var(--bg);border:1px solid var(--line);border-radius:8px;max-width:100%;font:inherit}
  #pc-editor button:hover{border-color:#ff6027}
  #pc-editor button{cursor:pointer}#pc-editor fieldset{border:0;padding:0;min-width:0}
  #pc-editor canvas{width:100%;max-height:58vh;object-fit:contain;background:#151211;border-radius:12px}
  #pc-editor textarea,#pc-editor input[type=range]{width:100%}
  #pc-editor output{display:block;margin:12px 0}
  </style><button id="closePC" style="float:right">Close</button><h2>Local studio</h2>
  <p>Use a video or make a text story. Media stays in this browser.</p>
  <section><fieldset>
  <label>Source video <input type="file" accept="video/*" id="source"></label>
  <label>Layout <select id="layout"><option value="fill">Center crop</option><option value="fit">Fit entire video</option><option value="cam">Facecam above gameplay</option><option value="story">Text story</option></select></label>
  <label>Frame <select id="size"><option>720x1280</option><option>720x720</option><option>1280x720</option></select></label>
  <label>Facecam video (optional for other layouts) <input type="file" accept="video/*" id="cam"></label>
  <label>Voiceover (replaces source audio) <input type="file" accept="audio/*" id="voice"></label>
  <label>Start (s) <input type="number" min="0" step=".1" value="0" id="start" style="width:90px"> End (s) <input type="number" min="0" step=".1" value="15" id="end" style="width:90px"></label>
  <label>Captions or story <input type="file" accept=".srt" id="sub"></label>
  <textarea rows="5" id="words" placeholder="Paste SRT or type one line per scene. Plain lines share the selected time equally."></textarea>
  <button id="srt">Save SRT</button>
  </fieldset><div><canvas></canvas><fieldset><input id="seek" aria-label="Playhead" type="range" min="0" max="15" step=".05" value="0">
  <button id="play">Preview</button> <button id="save" style="background:#f65a24;color:white">Export WebM</button></fieldset>
  <button hidden id="stop">Stop</button><output role="status">Export runs in real time. Keep this window visible.</output></div></section>`;
  document.body.append(d);
  const q=id=>d.querySelector('#'+id), c=d.querySelector('canvas'), ctx=c.getContext('2d'), status=d.querySelector('output');
  const media=['video','video','audio'].map(tag=>document.createElement(tag));
  const [video,cam,voice]=media;
  cam.muted=true;
  let busy=false, stop=false, cues=[], audio, nodes, frame, pos=0;
  const start=()=>+q('start').value,end=()=>+q('end').value,mode=()=>q('layout').value;
  function sync(){
    [c.width,c.height]=q('size').value.split('x').map(Number);
    const raw=q('words').value.trim(),lines=raw.split(/\r?\n/).filter(x=>x.trim()),step=(end()-start())/lines.length;
    cues=raw.includes('-->')?peakCues(raw):lines.map((text,i)=>({start:start()+i*step,end:start()+(i+1)*step,text}));
    q('seek').min=start();q('seek').max=end();
    seek(+q('seek').value);
  }
  function seek(t){
    pos=t;
    for(const m of media) if(m.readyState) m.currentTime=m===voice?t-start():t;
    draw(t);
  }
  function draw(t){
    const w=c.width,h=c.height;
    ctx.fillStyle='#171419';ctx.fillRect(0,0,w,h);
    function crop(m,y,height){
      if(m.readyState>=2)ctx.drawImage(m,...peakCrop(m.videoWidth,m.videoHeight,0,y,w,height));
    }
    if(mode()==='cam'){crop(cam,0,h*.32);crop(video,h*.32,h*.68)}
    else if(mode()==='fit'&&video.readyState>=2){
      const k=Math.min(w/video.videoWidth,h/video.videoHeight),a=video.videoWidth*k,b=video.videoHeight*k;
      ctx.drawImage(video,(w-a)/2,(h-b)/2,a,b);
    }else if(mode()==='fill')crop(video,0,h);
    const cue=cues.find(a=>a.start<=t&&a.end>t);
    if(!cue)return;
    const rows=[''];ctx.font='bold 44px sans-serif';ctx.textAlign='center';
    for(const word of cue.text.split(/\s+/)){
      const line=(rows.at(-1)+' '+word).trim();
      if(ctx.measureText(line).width>w*.86&&rows.at(-1))rows.push(word);
      else rows[rows.length-1]=line;
    }
    const y=(mode()==='story'?h/2:Math.min(h*.79,h-rows.length*27-20))-(rows.length-1)*27;
    ctx.lineWidth=8;ctx.strokeStyle='#100d10';ctx.fillStyle='#fff';
    rows.forEach((r,i)=>{ctx.strokeText(r,w/2,y+i*54,w*.9);ctx.fillText(r,w/2,y+i*54,w*.9)});
  }
  ['source','cam','voice'].forEach((id,i)=>{
    const m=media[i];
    q(id).onchange=()=>{
      if(m.src)URL.revokeObjectURL(m.src);
      m.removeAttribute('src');
      if(q(id).files.length)m.src=URL.createObjectURL(q(id).files[0]);
      m.load();
    };
    m.onloadedmetadata=()=>{if(!i&&isFinite(m.duration))q('end').value=Math.min(60,m.duration);sync()};
    m.onseeked=m.onloadeddata=()=>{if(!busy)draw(pos)};
    m.onerror=()=>status.textContent='Cannot decode this file. Try another format.';
  });
  q('sub').onchange=async()=>{if(q('sub').files.length){q('words').value=await q('sub').files[0].text();sync()}};
  for(const id of ['start','end','words','size','layout'])q(id).oninput=sync;
  q('seek').oninput=()=>seek(+q('seek').value);
  async function destination(ext){
    if(!window.showSaveFilePicker)throw Error('Open PeakCut on localhost in Chrome or Edge to choose a folder on E:.');
    return window.showSaveFilePicker({suggestedName:'PeakCut.'+ext,id:'peakcut'});
  }
  async function write(handle,data){
    const file=await handle.createWritable();
    try{await file.write(data);await file.close()}catch(e){await file.abort().catch(()=>{});throw e}
  }
  q('srt').onclick=async()=>{
    const stamp=s=>new Date(Math.round(s*1000)).toISOString().slice(11,23).replace('.',',');
    try{
      const rows=cues.filter(a=>a.start<end()&&a.end>start());
      if(!rows.length||end()<=start())throw Error('Enter captions within the selected time.');
      const data=rows.map((a,i)=>[i+1,stamp(Math.max(0,a.start-start()))+' --> '+stamp(Math.min(end(),a.end)-start()),a.text].join('\n')).join('\n\n');
      await write(await destination('srt'),data+'\n');status.textContent='Captions saved.';
    }catch(e){status.textContent=e.message}
  };
  async function run(save){
    if(busy)return;
    const story=mode()==='story', sound=voice.src?voice:story?null:video;
    const active=[...new Set([story?null:video,mode()==='cam'?cam:null,sound].filter(Boolean))];
    let stream,rec,output,failed;
    try{
      if(!(end()>start()&&start()>=0))throw Error('Check the start and end times.');
      if(story&&!cues.length)throw Error('Enter a story first.');
      if(active.some(m=>m.readyState<2||!m.src))throw Error('Load the required media first.');
      if(active.some(m=>m!==voice&&m.duration<end()))throw Error('Shorten the range to fit both videos.');
      if(save&&!window.MediaRecorder?.isTypeSupported('video/webm'))throw Error('WebM recording unavailable.');
      busy=true;stop=false;
      d.querySelectorAll('fieldset').forEach(f=>f.disabled=true);
      const handle=save?await destination('webm'):null;
      if(sound&&!audio){
        audio=new AudioContext();
        nodes=new Map([video,voice].map(m=>[m,audio.createMediaElementSource(m)]));
      }
      if(audio)await audio.resume();
      seek(start());
      await Promise.all(active.map(m=>!m.seeking?null:new Promise((resolve,reject)=>{
        const timer=setTimeout(()=>reject(Error('Seeking timed out.')),10000);
        m.addEventListener('seeked',()=>{clearTimeout(timer);resolve()},{once:true});
      })));
      if(save){
        stream=c.captureStream(30);
        if(sound){
          output=audio.createMediaStreamDestination();
          stream.addTrack(output.stream.getAudioTracks()[0]);
        }
        rec=new MediaRecorder(stream,{mimeType:'video/webm'});
      }
      if(sound)nodes.get(sound).connect(save?output:audio.destination);
      video.muted=sound!==video;
      const chunks=[];
      const done=rec&&new Promise(resolve=>{
        rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
        rec.onerror=()=>{failed=true;stop=true};
        rec.onstop=resolve;
      });
      q('stop').hidden=false;
      draw(start());
      if(rec)rec.start();
      await Promise.all(active.map(m=>m.play()));
      const clock=performance.now();
      await new Promise(resolve=>{
        function tick(){
          pos=story?start()+(performance.now()-clock)/1000:video.currentTime;
          q('seek').value=pos;draw(pos);
          status.textContent=(save?'Recording ':'Preview ')+pos.toFixed(1)+' s';
          if(stop||pos>=end()||(!story&&video.ended))resolve();
          else frame=requestAnimationFrame(tick);
        }
        tick();
      });
      media.forEach(m=>m.pause());
      if(rec){
        if(rec.state!=='inactive')rec.stop();
        await done;
        if(failed||!chunks.length)throw Error('Recording failed.');
        if(!stop)await write(handle,new Blob(chunks,{type:'video/webm'}));
      }
      status.textContent=stop?'Stopped.':save?'Video saved.':'Preview finished.';
    }catch(e){status.textContent=e.message}
    finally{
      if(rec&&rec.state!=='inactive')rec.stop();
      stream?.getTracks().forEach(t=>t.stop());
      nodes?.forEach(n=>n.disconnect());
      media.forEach(m=>m.pause());
      busy=false;q('stop').hidden=true;
      d.querySelectorAll('fieldset').forEach(f=>f.disabled=false);
    }
  }
  q('play').onclick=()=>run(false);q('save').onclick=()=>run(true);
  q('stop').onclick=()=>stop=true;
  d.oncancel=e=>{if(busy){e.preventDefault();stop=true}};
  q('closePC').onclick=()=>{if(busy)stop=true;else d.close()};
  d.onclose=()=>{
    cancelAnimationFrame(frame);
    media.forEach(m=>{if(m.src)URL.revokeObjectURL(m.src)});
    audio?.close();d.remove();
  };
  const panel=document.createElement('details');
  panel.innerHTML=`<summary style="cursor:pointer;font-weight:bold;padding:12px 0">Generate with five engines</summary>
    <fieldset>
      <label>Engine <select id="enginePC">
        <option value="kitty">Clips Kitty · highlights</option>
        <option value="mint">ClipMint · gaming shorts</option>
        <option value="chop">Chopify · semantic search</option>
        <option value="open">OpenShorts · vertical clips</option>
        <option value="purffle">PurffleShorts · narrated story</option>
      </select></label>
      <input id="inputPC" style="width:100%" placeholder="YouTube URL or video ID" maxlength="300">
      <input id="searchPC" style="width:100%" hidden placeholder="Optional topic to find" maxlength="200">
      <p>Use media you have permission to process. Engines can contact external AI and media services using their own settings. No automatic publishing.</p>
      <button id="runPC" disabled>Generate</button> <span id="engineStatus"></span>
      <output id="responsePC" role="status"></output>
      <div id="resultsPC" style="max-height:220px;overflow:auto"></div>
    </fieldset>`;
  d.querySelector('section').before(panel);
  const engine=q('enginePC'), runButton=q('runPC'), info=q('engineStatus'), notice=q('responsePC');
  const names=Object.fromEntries([...engine.options].map(o=>[o.value,o.text.split(' · ')[0]]));
  let snapshot, timer, loading=false;
  async function request(path='',body){
    const res=await fetch('/api/engines'+path,{method:body?'POST':'GET',cache:'no-store',
      headers:{'X-PeakCut':'studio','Content-Type':'application/json'},body:JSON.stringify(body)});
    if(!res.ok)throw Error((await res.json().catch(()=>({}))).detail||'Could not reach the engine service.');
    return path?res.blob():res.json();
  }
  function choice(){
    q('inputPC').placeholder=engine.value==='purffle'?'Describe your story':'YouTube URL or video ID';
    q('searchPC').hidden=engine.value!=='chop';
    const installed=snapshot?.ready[engine.value];
    runButton.disabled=!installed||snapshot.busy||loading;
    info.textContent=!snapshot?'Checking installation…':!installed?'Install with start-e.cmd engines':
      snapshot.busy?'A job is running.':'Installed';
  }
  engine.onchange=()=>{q('inputPC').value='';choice()};
  async function refresh(){
    clearTimeout(timer);
    if(!panel.open||!d.open)return;
    try{
      snapshot=await request();choice();
      const results=q('resultsPC');results.replaceChildren();
      for(const job of snapshot.runs){
        const line=document.createElement('p');
        line.textContent=names[job.engine]+' · '+job.status+' · '+job.id.slice(0,8)+' ';
        line.title='E:\\PeakCut\\runs\\'+job.id+'\\run.log';
        job.files.forEach((name,index)=>{
          const button=document.createElement('button');
          button.textContent='Edit '+name;
          button.onclick=async()=>{
            button.disabled=true;
            try{
              const blob=await request('/'+job.id+'/'+index);
              if(!d.open||busy)return;
              const transfer=new DataTransfer();
              transfer.items.add(new File([blob],name,{type:blob.type}));
              q('source').files=transfer.files;
              q('layout').value='fit';q('start').value=0;q('seek').value=0;
              q('source').onchange();panel.open=false;
              status.textContent='Loaded '+name;
            }catch(e){notice.textContent=e.message}
            finally{button.disabled=false}
          };
          line.append(button);
        });
        results.append(line);
      }
      if(snapshot.busy&&d.open&&panel.open)timer=setTimeout(refresh,3500);
    }catch(e){info.textContent=e.message;runButton.disabled=true}
  }
  panel.ontoggle=refresh;
  d.addEventListener('close',()=>clearTimeout(timer));
  runButton.onclick=async()=>{
    loading=true;choice();notice.textContent='';
    try{
      const result=await request('',{engine:engine.value,source:q('inputPC').value.trim(),search:engine.value==='chop'?q('searchPC').value.trim():''});
      notice.textContent='Job folder on E: · PeakCut\\runs\\'+result.id;
    }catch(e){notice.textContent=e.message}
    finally{loading=false;await refresh()}
  };
  sync();d.showModal();
}
document.addEventListener('click',e=>{
  if(e.target.closest('#pc-open')&&!document.querySelector('#pc-editor'))peakStudio();
});
