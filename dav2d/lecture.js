/* Enhancements for the dav2d article. The text, stills, original diagrams and
   benchmark output stay available without scripting. */
(() => {
  'use strict';
  const $ = (root, selector) => root.querySelector(selector);
  const el = (tag, cls, html='') => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    node.innerHTML = html;
    return node;
  };
  const n = new Intl.NumberFormat('fr-FR');
  const fmt = number => n.format(number);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const icons = {
    play:'M7 4 L20 12 7 20 Z', pause:'M6 5H10V19H6Z M14 5H18V19H14Z',
    prev:'M16 4 7 12 16 20 18 18 11 12 18 6Z', next:'M8 4 17 12 8 20 6 18 13 12 6 6Z',
    replay:'M3 3v7h7L7 7a7 7 0 1 1-1 8H3a9.7 9.7 0 1 0 2-10Z'
  };
  const icon = name => '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="'+icons[name]+'"/></svg>';
  const btn = (name,title) => '<button type="button" class="'+name+'" title="'+title+'" aria-label="'+title+'">'+icon(name)+'</button>';
  function whenVisible(root,enter,leave=()=>{}) {
    if (!window.IntersectionObserver) return;
    let visible=false;
    const watch = new IntersectionObserver(([entry]) => {
      if (!visible && entry.intersectionRatio>=0.48) {visible=true;enter();}
      else if (visible && !entry.isIntersecting) {visible=false;leave();}
    },{threshold:[0,0.48]});
    watch.observe(root);
  }

  // The keyboard, step buttons, scrubber and autoplay share one state.
  function player(root,{last,delay,label,paint,initial=0,auto=true}) {
    const bar=el('div','transport',btn('play','Lire')+btn('prev','Étape précédente')+
      '<input type="range" min="0" max="'+last+'" value="'+initial+'" aria-label="'+label+'">'+
      btn('next','Étape suivante')+'<output></output>');
    root.append(bar);
    const slider=$(bar,'input'), play=$(bar,'.play'), prev=$(bar,'.prev'), next=$(bar,'.next');
    let index=initial, timer=0, fresh=true;
    function state() {
      const mode=timer?'pause':index===last?'replay':'play';
      play.innerHTML=icon(mode);
      play.title=mode==='pause'?'Pause':mode==='replay'?'Rejouer':'Lire';
      play.setAttribute('aria-label',play.title);
    }
    function stop() { clearInterval(timer); timer=0;state(); }
    function show(i) {
      index=Math.max(0,Math.min(last,i));slider.value=index;
      slider.style.setProperty('--pos',index/last*100+'%');
      const text=paint(index);
      $(bar,'output').textContent=text;
      slider.setAttribute('aria-valuetext',text);
      prev.disabled=!index;next.disabled=index===last;
      if(index===last) stop(); else if(!timer) state();
    }
    function run() {
      fresh=false;
      if(index===last) show(0);
      timer=setInterval(()=>show(index+1),delay);
      state();
    }
    function pick(i) {fresh=false;stop();show(i);}
    slider.oninput=()=>pick(+slider.value);
    slider.onpointerdown=()=>pick(index);
    prev.onclick=()=>pick(index-1);next.onclick=()=>pick(index+1);
    play.onclick=()=>timer?stop():run();
    whenVisible(root,()=>{if(auto && fresh && !reduce.matches)run();},stop);
    document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
    reduce.addEventListener('change',()=>{if(reduce.matches)stop();});
    show(index);
    return pick;
  }

  function film() {
    // Compressed video sample sizes in bytes and presentation timestamps in µs,
    // from ffprobe on the original H.264 track. Every 30th sample is an I-frame.
    const sizes=[56865,12918,4664,5597,7891,5826,7480,6743,5778,6418,6156,10523,5349,5320,9845,8554,4742,9693,8856,4935,9501,8360,5156,9137,9893,5954,6007,9692,8942,6815,62977,3795,4765,5225,5682,5905,5307,5369,8156,5257,7566,5340,7614,8518,4862,7696,7617,5204,7784,7116,7298,7484,7968,6635,6790,7078,6560,6294,7578,7124,62850,3464,6262,6230,5976,5702,6261,6771,6021,6400,6548,5925,6958,6446,6985,6261,6582,6527,7350,5988,7251,7529,7560,7563,6813,7359,6767,7004,7490,7309,62728,4091,4052,6986,6635,6763,7316,6559,6644,5243,7425,8582,4903,7848,4635,8393,6823,7045,5298,7188,7330,5963,7961,5710,6172,7022,6673,6177,5914,10235,69957,4661,3556,5239,6270,5288,5262,8538,5482,5111,6938,6593,5003,6460,4563,9285,5303,6590,5519,9004,5656,9218,5993,5495,8743,5086,8532,4844,8639,8803,68379,3579,4062,4388,7448,6355,6769,4783,7720,5979,5276,6536,5728,4249,8585,6782,5835,7889,7376,5087,8448,5615,7739,5655,6459,7546,5584,5968,8043,7212,70897,3783,4205,5753,5806,6461,5304,7266,7967,4268,7365,7071,4599,7075,7348,3505,7234,7681,7161,6811,5056,8133,4718,8059,6037,6279,6883,7761,7678,5709,64422,3747,4491,7190,6780,5098,8163,5883,5737,5523,5322,6631,6034,6255,6076,6351,6441,6877,5183,6373,7122,6240,5298,6469,10373,5600,7086,7645,5884,6755,64462,3253,4728,4241,6806,5718,6482,7010,5726,6491,6386,7665,7039,8832,5544,6307,7813,7552,6620,7700,8061,5665,6327,7090,7994,9024,7854,7956,9072,6848,49438,5965,4978,5081,6452,6869,6545,6122,5776,5629,5631,5607,7968,7202,4669,8946,7416,4833,7618,7276,7029,7109,6835,7148,7490,8217,5105,8258,7239,7061,56568,4544,4353,6287,7202,7812,6966,4980,7180,6819,5058,7690,7157,5377,9056,5482,5750,5603,7685,6848,6710,6865,6841,7148,8413,7149,6860,6932,6906,7056,56441,4778,5751,7215,7458,6653,4873,6825,6268,6437,6259,6442,6389,8129,7446,6980,6951,6984,6651,6982,6640,6665,6814,9171,7413,7449,5360,7920,7330,7434,55034,4887,5314,8800,5276,5529,5745,5876,7995,5883,6155,6341,7969,7858,6923,7099,7098,7385,7319,7079,7208,7180,9949,6057,6381,6333,6345,6287,6310,6450,47144,5199,7188,5695,5702,5507,5714,7526,4973,7025,6095,10940,6469,4355,5722,5194,6890,5963,5673,5920,8338,10483,5143,6069,8111,4744,8075,7001,6855,6798,54726,7120,4190,6090,5719,6010,7681,7683,5632,5916,5874,5846,9290,6705,6208,6103,6197,7184,9472,6663,6417,6490,6194,8048,8786,7118,6496,6532,6488,9908,55728,3986,5159,5556,6397,9365,6174,6268,5821,5831,8386,8726,6936,5194,7762,7209,10884,5807,6180,6060,5857,9165,8509,6140,6103,6034,6082,8007,8766,6926,51583,4383,5414,9943,6606,6434,5978,5943,6937,9895,6933,6522,6449,6498,8592,8435,4687,7158,6433,6610,10353,5478,6063,8224,5844,9429,9200,6904,6380,6275,46082,6125,7446,5944,6038,6363,6343,9351,6540,6175,6274,6340,7423,9600,7264,7095,6856,6906,8919,7239,6117,6094,7738,5347,10707,6321,6424,8445,6514,9613,42714,5654,5379,5673,7119,9001,7045,5834,5413,5430,6925,8888,4656,6163,5659,5321,5937,9904,4728,6932,6246,6187,8041,7369,5989,5694,5378,7436,9601,4390,43842,3817,4868,8732,8320,6333,5911,6103,6316,8453,8118,6658,6526,7012,7852,10677,8349,6467,6627,6966,9501,8881,6885,6686,6530,6524,10907,7357,6558,6793,40466,4898,9439,7364,6836,7191,7235,8806,7796,6548,6025], times=[0,33333,66667,100000,133333,166667,200000,233333,266667,300000,333333,366667,400000,433333,466667,500000,533333,566667,600000,633333,666667,700000,733333,766667,800000,833333,866667,900000,933333,966667,1000000,1033333,1066667,1100000,1133333,1166667,1200000,1233333,1266667,1300000,1333333,1366667,1400000,1433333,1466667,1500000,1533333,1566667,1600000,1633333,1666667,1700000,1733333,1766667,1800000,1833333,1866667,1900000,1933333,1966667,2000000,2033333,2066667,2100000,2133333,2166667,2200000,2233333,2266667,2300000,2333333,2366667,2400000,2433333,2466667,2500000,2533333,2566667,2600000,2633333,2666667,2700000,2733333,2766667,2800000,2833333,2866667,2900000,2933333,2966667,3000000,3033333,3066667,3100000,3133333,3166667,3200000,3233333,3266667,3300000,3333333,3366667,3400000,3433333,3466667,3500000,3533333,3566667,3600000,3633333,3666667,3700000,3733333,3766667,3800000,3833333,3866667,3900000,3933333,3966667,4000000,4033333,4066667,4100000,4133333,4166667,4200000,4233333,4266667,4300000,4333333,4366667,4400000,4433333,4466667,4500000,4533333,4566667,4600000,4633333,4666667,4700000,4733333,4766667,4800000,4833333,4866667,4900000,4933333,4966667,5000000,5033333,5066667,5100000,5133333,5166667,5200000,5233333,5266667,5300000,5333333,5366667,5400000,5433333,5466667,5500000,5533333,5566667,5600000,5633333,5666667,5700000,5733333,5766667,5800000,5833333,5866667,5900000,5933333,5966667,6000000,6033333,6066667,6100000,6133333,6166667,6200000,6233333,6266667,6300000,6333333,6366667,6400000,6433333,6466667,6500000,6533333,6566667,6600000,6633333,6666667,6700000,6733333,6766667,6800000,6833333,6866667,6900000,6933333,6966667,7000000,7033333,7066667,7100000,7133333,7166667,7200000,7233333,7266667,7300000,7333333,7366667,7400000,7433333,7466667,7500000,7533333,7566667,7600000,7633333,7666667,7700000,7733333,7766667,7800000,7833333,7866667,7900000,7933333,7966667,8000000,8033333,8066667,8100000,8133333,8166667,8200000,8233333,8266667,8300000,8333333,8366667,8400000,8433333,8466667,8500000,8533333,8566667,8600000,8633333,8666667,8700000,8733333,8766667,8800000,8833333,8866667,8900000,8933333,8966667,9000000,9033333,9066667,9100000,9133333,9166667,9200000,9233333,9266667,9300000,9333333,9366667,9400000,9433333,9466667,9500000,9533333,9566667,9600000,9633333,9666667,9700000,9733333,9766667,9800000,9833333,9866667,9900000,9933333,9966667,10000000,10033333,10066667,10100000,10133333,10166667,10200000,10233333,10266667,10300000,10333333,10366667,10400000,10433333,10466667,10500000,10533333,10566667,10600000,10633333,10666667,10700000,10733333,10766667,10800000,10833333,10866667,10900000,10933333,10966667,11000000,11033333,11066667,11100000,11133333,11166667,11200000,11233333,11266667,11300000,11333333,11366667,11400000,11433333,11466667,11500000,11533333,11566667,11600000,11633333,11666667,11700000,11733333,11766667,11800000,11833333,11866667,11900000,11933333,11966667,12000000,12033333,12066667,12100000,12133333,12166667,12200000,12233333,12266667,12300000,12333333,12366667,12400000,12433333,12466667,12500000,12533333,12566667,12600000,12633333,12666667,12700000,12733333,12766667,12800000,12833333,12866667,12900000,12933333,12966667,13000000,13033333,13066667,13100000,13133333,13166667,13200000,13233333,13266667,13300000,13333333,13366667,13400000,13433333,13466667,13500000,13533333,13566667,13600000,13633333,13666667,13700000,13733333,13766667,13800000,13833333,13866667,13900000,13933333,13966667,14000000,14033333,14066667,14100000,14133333,14166667,14200000,14233333,14266667,14300000,14333333,14366667,14400000,14433333,14466667,14500000,14533333,14566667,14600000,14633333,14666667,14700000,14733333,14766667,14800000,14833333,14866667,14900000,14933333,14966667,15000000,15033333,15066667,15100000,15133333,15166667,15200000,15233333,15266667,15300000,15333333,15366667,15400000,15433333,15466667,15500000,15533333,15566667,15600000,15633333,15666667,15700000,15733333,15766667,15800000,15833333,15866667,15900000,15933333,15966667,16000000,16033333,16066667,16100000,16133333,16166667,16200000,16233333,16266667,16300000,16331667,16365000,16400000,16433333,16465000,16498333,16531667,16565000,16598333,16631667,16665000,16698333,16731667,16765000,16798333,16831667,16865000,16898333,16931667,16965000,16998333,17031667,17065000,17098333,17131667,17165000,17198333,17231667,17265000,17298333,17331667,17365000,17398333,17431667,17465000,17498333,17531667,17565000,17598333,17631667,17665000,17698333,17731667,17765000,17798333,17831667,17865000,17898333,17931667,17965000,17998333,18031667,18065000,18098333,18131667,18165000,18198333,18231667,18265000,18298333,18331667,18365000,18398333,18431667,18465000,18498333,18531667,18565000,18598333,18631667,18665000,18698333,18731667,18765000,18798333,18831667,18865000,18898333,18931667,18965000,18998333,19031667,19065000,19098333,19131667,19165000,19198333,19231667,19265000,19298333,19331667,19365000,19398333,19431667,19465000,19498333,19531667,19565000,19598333,19631667,19665000,19698333,19731667,19765000,19798333,19831667,19865000,19898333,19931667,19965000,19998333,20031667,20065000,20098333,20131667,20165000,20198333,20231667,20265000,20298333,20331667];
    const video=document.getElementById('concert');
    const chart=el('figure','reel viz',
      '<div class="readout"><span class="frame"></span><span class="kind"></span><strong></strong></div>'+
      '<div class="packets"><canvas aria-hidden="true"></canvas><i></i><input step="1" type="range" min="0" max="610" value="0" aria-label="Explorer les 611 images du concert"></div>'+
      '<div class="film-foot"><span><span class="k-i">I</span> autonome · <span class="k-p">P</span> prédite · hors son</span><div>'+btn('prev','Image précédente')+btn('next','Image suivante')+'</div></div>');
    video.after(chart);
    video.classList.add('scored');
    if(reduce.matches){video.autoplay=false;video.pause();}
    reduce.addEventListener('change',()=>{if(reduce.matches){video.autoplay=false;video.pause();}});
    const canvas=$(chart,'canvas'), control=$(chart,'input'), cursor=$(chart,'i');
    function draw() {
      const r=canvas.getBoundingClientRect(), dpr=Math.max(2,window.devicePixelRatio || 1);
      const width=canvas.width=Math.round(r.width*dpr), height=canvas.height=Math.round(r.height*dpr);
      const ctx=canvas.getContext('2d'), dx=width/sizes.length;
      for(const key of [false,true]) {
        ctx.fillStyle=key?'#f1ae83':'#8ccbbd';
        sizes.forEach((v,i)=>{
          if((i%30===0)!==key)return;
          const h=Math.max(2,Math.round(v/72000*height));
          ctx.fillRect(Math.floor(dx*i),height-h,Math.max(key?dpr*1.6:1,Math.floor(dx*.82)),h);
        });
      }
    }
    draw();
    if(window.ResizeObserver)new ResizeObserver(draw).observe(canvas);
    else window.addEventListener('resize',draw);
    let current=-1;
    function show(i) {
      if(current===i)return;
      current=i;
      const isKey=i%30===0;
      $(chart,'.frame').textContent='Image '+(i+1)+' / 611';
      $(chart,'.kind').textContent=isKey?'I · autonome':'P · prédite';
      $(chart,'strong').textContent=fmt(sizes[i])+' octets';
      chart.classList.toggle('key',isKey);
      control.value=i;
      cursor.style.left=(i+.5)/sizes.length*100+'%';
      control.setAttribute('aria-valuetext','Image '+(i+1)+', '+sizes[i]+' octets, '+(isKey?'autonome':'prédite'));
      $(chart,'.prev').disabled=i===0;$(chart,'.next').disabled=i===610;
    }
    function jump(i) {
      const idx=Math.min(610,Math.max(0,i));
      video.pause();
      video.currentTime=(times[idx]+2000)/1e6;
      show(idx);
    }
    function sync(t) {
      let i=Math.min(610,Math.max(0,Math.floor(t*30)));
      while (i<610 && times[i+1]<=t*1e6+100) i++;
      while (i>0 && times[i]>t*1e6+100) i--;
      show(i);
    }
    control.oninput=()=>jump(+control.value);
    control.onpointerdown=()=>video.pause();
    $(chart,'.prev').onclick=()=>jump(current-1);
    $(chart,'.next').onclick=()=>jump(current+1);
    if(video.requestVideoFrameCallback) {
      const update=(_,meta)=>{if(!video.paused)sync(meta.mediaTime);video.requestVideoFrameCallback(update);};
      video.requestVideoFrameCallback(update);
    } else video.addEventListener('timeupdate',()=>sync(video.currentTime));
    video.addEventListener('seeked',()=>sync(video.currentTime));
    video.addEventListener('ended',()=>show(610));
    sync(video.currentTime);
  }

  function compare() {
    if(!CSS.supports('selector(:has(*))'))return;
    const fig=$(document,'.motion'), modes=$(fig,'.modes');
    const pane=el('div','wipe',
      '<span class="left-tag">Différence brute</span><span class="right-tag">Après compensation</span>'+
      '<i aria-hidden="true"><span>‹ ›</span></i><input type="range" min="0" max="100" value="50" aria-label="Proportion de la différence brute visible">');
    for(const cls of ['difference','compensation']) {
      const copy=$(fig,'img.'+cls).cloneNode();
      copy.className='layer-'+cls;copy.alt='';pane.prepend(copy);
    }
    for(const [id,title] of [['original','Image'],['difference','Différence'],['compensation','Compensée']]) {
      $(modes,'#'+id).nextElementSibling.textContent=title;
    }
    const option=el('label','','<input type="radio" name="vue" id="compare"><span>Comparer</span>');
    modes.append(option);modes.after(pane);
    const slider=$(pane,'input'), radio=$(option,'input');
    const caption=$(fig,'figcaption');
    caption.prepend(el('span','prompt','Faites glisser la séparation. '));
    let frame=0,used=false;
    function split(value) {
      slider.value=Math.round(value);
      slider.setAttribute('aria-valuetext',slider.value+' % avant compensation');
      pane.style.setProperty('--cut',value+'%');
      pane.classList.toggle('near-left',value<29);pane.classList.toggle('near-right',value>71);
    }
    function stop(){used=true;cancelAnimationFrame(frame);}
    slider.oninput=()=>{stop();split(+slider.value);};
    slider.onpointerdown=stop;
    modes.addEventListener('change',()=>{stop();split(50);});
    radio.checked=true;split(50);
    whenVisible(fig,()=>{
      if(used||reduce.matches||!radio.checked)return;
      used=true;
      const start=performance.now();
      function sweep(now){
        const t=Math.min(1,(now-start)/4300);
        split(50+42*Math.sin(2*Math.PI*t)*Math.sin(Math.PI*t));
        if(t<1)frame=requestAnimationFrame(sweep);
      }
      frame=requestAnimationFrame(sweep);
    },()=>{stop();split(50);});
  }

  function neon() {
    const fig=el('figure','viz neon',
      '<div class="viz-title">Huit pixels, une même correction <span>10 bits</span></div>'+
      '<div class="registers"></div><div class="explain"></div>');
    document.getElementById('neon').append(fig);
    const input=[0,32,120,240,512,768,1021,1023];
    const wide=input.map(x=>256*x+768);
    const shift=wide.map(x=>x>>8), clipped=shift.map(x=>Math.min(x,1023));
    const steps=[
      ['ldr','Je charge huit valeurs sur 16 bits dans un registre de 128 bits. Suivez les deux pixels les plus clairs, à droite.'],
      ['smlal','Je multiplie les quatre premières valeurs par 256 et j’ajoute 768. Les quatre résultats occupent déjà 128 bits.'],
      ['smlal2','Même calcul pour les quatre suivantes. Il faut un second registre, car 262 656 ne tient pas sur 16 bits.'],
      ['sqshrun · sqshrun2','Je décale de huit bits vers la droite. Les huit valeurs tiennent de nouveau dans un seul registre, mais deux dépassent le maximum de la vidéo.'],
      ['umin','Je garde la plus petite valeur entre chaque résultat et 1 023. Les deux derniers pixels sont ramenés au blanc maximal.']
    ];
    const rows=[
      ['v0','8 × 16 bits',input],['v4','4 × 32 bits',wide.slice(0,4)],['v5','4 × 32 bits',wide.slice(4)],
      ['v4','8 × 16 bits',shift],['v4','8 × 16 bits',clipped]
    ];
    const regs=rows.map(([name,fmt,values],i)=>{
      const row=el('div','reg reg-'+i,'<div><b>'+name+'</b><small>'+fmt+'</small></div>');
      const cells=el('div','lanes');
      values.forEach((v,j)=>{
        const cell=el('span','',String(v));
        if(i===0||i===4) {
          const g=Math.round(255*v/1023);
          cell.style.background='rgb('+g+','+g+','+g+')';cell.style.color=g>140?'#141414':'#fff';
        }
        if(i===3 && v>1023)cell.className='overflow';
        if(i===4 && j>=6)cell.className='capped';
        cells.append(cell);
      });
      row.append(cells);$(fig,'.registers').append(row);
      return row;
    });
    player(fig,{last:4,delay:3450,label:'Étapes de morph',paint(i){
      regs.forEach((row,j)=>{
        row.classList.toggle('waiting',j>i);
        row.classList.toggle('active',j===i);
        row.setAttribute('aria-hidden',String(j>i));
      });
      $(fig,'.explain').innerHTML='<code>'+steps[i][0]+'</code> '+steps[i][1];
      return 'Étape '+(i+1)+'/5';
    }});
  }

  function codeReader() {
    const root=document.getElementById('boucles');
    const tabs=el('div','code-tabs viz', '');
    tabs.setAttribute('role','group');tabs.setAttribute('aria-label','Repérer les instructions');
    const hint=el('div','code-note');
    const parts=[
      ['Tout', '', 'Un tour de boucle. GCC traite huit valeurs, la version manuscrite en traite seize.'],
      ['Charger','ldr','Un chargement de 128 bits chez GCC. Deux chargements à deux adresses différentes dans ma boucle.'],
      ['Multiplier','mla smlal smlal2','Chaque instruction surlignée calcule quatre produits et les ajoute aux accumulateurs.'],
      ['Décaler','sshr sqshrun sqshrun2','Les instructions sqshrun et sqshrun2 réduisent aussi les résultats de 32 à 16 bits.'],
      ['Écrire','str','Chaque str écrit huit valeurs de 16 bits en mémoire.']
    ];
    const lines=[];
    root.querySelectorAll('pre code').forEach(code=>{
      const content=code.innerHTML.split('\n');
      code.replaceChildren();
      content.forEach((line,i)=>{
        const row=el('span','insn',line);
        if(i)code.append('\n');
        code.append(row);
        lines.push([row,$(row,'b')?.textContent]);
      });
    });
    function select(i) {
      const match=parts[i][1].split(' ');
      lines.forEach(([row,op])=>row.classList.toggle('match',match.includes(op)));
      Array.from(tabs.children).forEach((b,j)=>b.setAttribute('aria-pressed',String(j===i)));
      hint.textContent=parts[i][2];
    }
    parts.forEach(([label],i)=>{const b=el('button','',label);b.type='button';b.onclick=()=>select(i);tabs.append(b);});
    root.prepend(tabs,hint);select(0);
  }

  function pipeline() {
    const source=$(document,'.stages'), fig=source.closest('figure');
    const original=el('details','source-diagram','<summary>Voir les schémas d’origine et leurs crédits</summary>');
    original.append(source,$(fig,'figcaption'));fig.append(original);
    const viz=el('div','viz pipeline',
      '<div class="viz-title">Trois instructions indépendantes</div>'+
      '<div class="keyline"></div><div class="cycle-numbers"></div>');
    fig.prepend(viz);
    const names=['Lecture','Décodage','Calcul','Mémoire','Écriture'];
    const short=['IF','ID','EX','MEM','WB'];
    const numbers=$(viz,'.cycle-numbers');
    names.forEach((name,i)=>$(viz,'.keyline').append(el('span','phase-'+i,'<b>'+short[i]+'</b> '+name)));
    for(let i=1;i<=15;i++)numbers.append(el('span','',String(i)));
    const tracks=['Sans pipeline','Avec pipeline'].map((name,k)=>{
      const title=el('div','track-title',name+'<span></span>');
      const plot=el('div','track');
      for(let r=0;r<3;r++) {
        const first=r*(k?1:5);
        for(let stage=0;stage<5;stage++){
          let x=first+stage;
          const cell=el('span','phase-'+stage,short[stage]);
          cell.style.gridColumn=x+1;cell.style.gridRow=r+1;
          cell.dataset.cycle=x+1;
          cell.title='Instruction '+(r+1)+' · '+names[stage]+' · cycle '+(x+1);
          plot.append(cell);
        }
      }
      const guide=el('i','cycle-guide');plot.append(guide);
      viz.append(title,plot);
      return {out:$(title,'span'),cells:[...plot.querySelectorAll('span')],guide};
    });
    const text=el('div','explain');viz.append(text);
    const tips=[
      'Les deux processeurs vont chercher la première instruction.',
      'Avec le pipeline, la lecture de la deuxième commence pendant le décodage de la première.',
      'Trois étages travaillent ensemble. La première instruction est au calcul, la deuxième au décodage, la troisième à la lecture.',
      'Dans le deuxième cas, les trois instructions sont déjà en cours.',
      'Le premier résultat arrive au même moment dans les deux cas. La latence est identique.',
      'Sans pipeline, la deuxième instruction commence. Avec le pipeline, elle se termine.',
      'Les trois résultats sont prêts avec le pipeline. Sans lui, un seul résultat est disponible.'
    ];
    player(viz,{last:14,delay:1250,label:'Cycle du processeur',paint(i){
      const c=i+1;
      Array.from(numbers.children).forEach((digit,j)=>digit.classList.toggle('here',j===i));
      tracks.forEach(({out,cells,guide},k)=>{
        const done=k?Math.min(3,Math.max(0,c-4)):Math.floor(c/5);
        out.textContent=done===3?'Terminé en '+(k?7:15)+' cycles':done+' / 3';
        guide.style.left=i*100/15+'%';
        guide.hidden=!!k && c>7;
        cells.forEach(cell=>{
          const when=+cell.dataset.cycle;
          cell.classList.toggle('pending',when>c);
          cell.classList.toggle('now',when===c);
        });
      });
      text.textContent=tips[i]||(c===15?'Trois instructions en 7 cycles au lieu de 15. La première prend toujours 5 cycles.':c<10?'Sans pipeline, la deuxième instruction occupe encore le processeur.':c===10?'Deuxième résultat sans pipeline. Il reste cinq cycles pour la dernière instruction.':'Sans pipeline, la troisième instruction en est à l’étape « '+names[c-11].toLowerCase()+' ».');
      return 'Cycle '+c+'/15';
    }});
  }

  function bench() {
    const fig=$(document,'.measure');
    const original=el('details','source-diagram','<summary>Voir la sortie originale de checkasm</summary>');
    original.append($(fig,'img'),$(fig,'figcaption'));fig.append(original);
    const data=[[4,108.6,16.5,6.57],[8,146.9,62.8,2.34],[16,549,223.1,2.46],[32,2054.2,861.5,2.38],[64,7867.7,3335.8,2.36]];
    const viz=el('div','viz bench',
      '<div class="viz-title">Accélération de morph <span>Cortex-A72</span></div>'+
      '<div class="bars" role="group" aria-label="Choisir la largeur du bloc en pixels"></div>'+
      '<div class="ticks" aria-live="polite"></div>');
    fig.prepend(viz);
    const area=$(viz,'.bars');
    function inspect(i) {
      Array.from(area.children).forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));
      const [width,c,v,gain]=data[i];
      $(viz,'.ticks').innerHTML='<strong>'+width+' pixels</strong><span>C · '+fmt(c)+' ticks</span><span>NEON · '+fmt(v)+' ticks</span><strong>× '+fmt(gain)+'</strong>';
    }
    data.forEach(([width,,,gain],i)=>{
      const b=el('button','bar','<span><b>×'+fmt(gain)+'</b></span><small>'+width+' px</small>');
      b.type='button';b.style.setProperty('--score',gain/6.57*100+'%');b.style.setProperty('--wait',i*75+'ms');
      b.setAttribute('aria-label',width+' pixels, accélération de '+fmt(gain)+' fois');
      b.onclick=()=>inspect(i);area.append(b);
    });
    inspect(0);
    if(!reduce.matches && window.IntersectionObserver) {
      area.classList.add('still');
      whenVisible(viz,()=>area.classList.remove('still'));
    }
  }
  function saturation() {
    const fig=el('figure','viz sat',
      '<div class="viz-title">Un pixel avant saturation <output></output></div>'+
      '<input class="adjust" type="range" min="-16" max="271" value="-1" aria-label="Valeur du pixel après correction, avant saturation">'+
      '<div class="limits"><span>−16</span><button type="button" class="reset">Revenir à −1</button><span>271</span></div>'+
      '<div class="bitstring" aria-hidden="true"></div>'+
      '<div class="decode"><div><code>uqxtn</code><span>Entrée non signée</span><b></b><i></i></div>'+
      '<div><code>sqxtun</code><span>Entrée signée</span><b></b><i></i></div></div>'+
      '<figcaption>Faites passer la valeur sous zéro. Le même mot de 16 bits donne alors deux couleurs opposées.</figcaption>');
    document.getElementById('saturation').append(fig);
    const input=$(fig,'input');
    const bits=Array.from({length:16},()=>{
      const bit=el('span','');$(fig,'.bitstring').append(bit);return bit;});
    function render() {
      const x=+input.value, raw=x&65535;
      $(fig,'output').textContent=fmt(x);
      bits.forEach((bit,i)=>{
        const v=(raw>>(15-i))&1;
        bit.textContent=v;
        bit.classList.toggle('on',!!v);
      });
      fig.querySelectorAll('.decode>div').forEach((col,i)=>{
        const v=i?x:raw, y=Math.min(255,Math.max(0,v));
        $(col,'b').textContent=fmt(v)+' → '+y;
        $(col,'i').style.background='rgb('+y+','+y+','+y+')';
      });
    }
    input.oninput=render;$(fig,'.reset').onclick=()=>{input.value=-1;render();};render();
  }

  function mask() {
    const fig=el('figure','viz mask',
      '<div class="viz-title">Deux blocs de 4 × 4 <span>scale = 4</span></div>'+
      '<div class="tiles"></div><div class="scale-row"></div><div class="explain" aria-live="polite"></div>'+
      '<figcaption>Cliquez sur un bloc pour le protéger ou le filtrer. Exemple sur 8 bits, avec une erreur de +32 partout. Une correction active ajoute 8 à chaque valeur.</figcaption>');
    document.getElementById('gdf').append(fig);
    const keep=[false,true];
    const tiles=keep.map((_,i)=>{
      const tile=el('button','tile','<span></span><div></div>');
      tile.type='button';
      tile.onclick=()=>{keep[i]=!keep[i];paint();};
      $(fig,'.tiles').append(tile);
      return tile;
    });
    const row=$(fig,'.scale-row');
    function paint() {
      row.replaceChildren();
      const skip=keep[0]&&keep[1];
      tiles.forEach((tile,b)=>{
        const preserve=keep[b],coeff=preserve?0:4;
        const name=b?'Droit':'Gauche';
        tile.setAttribute('aria-pressed',String(preserve));
        tile.setAttribute('aria-label','Bloc '+(b?'droit':'gauche')+(preserve?' protégé. Cliquer pour filtrer.':' filtré. Cliquer pour protéger.'));
        $(tile,'span').textContent=name+' · '+(preserve?'préservé':'filtré');
        const grid=$(tile,'div');
        grid.replaceChildren();
        for(let i=0;i<16;i++){
          const base=90+4*(i%4)+3*Math.floor(i/4);
          const value=base+((32*coeff+8)>>4);
          const cell=el('b','',String(value));
          cell.style.setProperty('--level',((value-75)/62).toFixed(2));
          grid.append(cell);
        }
        for(let i=0;i<4;i++)row.append(el('span',preserve?'off':'',skip?'–':String(coeff)));
      });
      $(fig,'.explain').textContent=skip?'Les deux blocs sont protégés. Le branchement saute les deux blocs avant de lire les pixels.':keep[0]||keep[1]?'Les quatre coefficients du bloc '+(keep[0]?'gauche':'droit')+' passent à zéro. Les huit pixels d’une ligne suivent les mêmes instructions.':'Tous les coefficients valent 4. Les deux blocs reçoivent la correction. C’est le cas du benchmark.';
    }
    paint();
  }

  function splat() {
    const fig=el('figure','viz splat',
      '<div class="viz-title">Huit copies, trois registres <span>48 octets</span></div>'+
      '<div class="byte-motif"><span>Source</span><div></div></div><div class="tables"></div>'+
      '<div class="explain"></div>');
    document.getElementById('splat-demo').append(fig);
    const letters='ABCDEF';
    for (const letter of letters)$(fig,'.byte-motif div').append(el('b','',letter));
    const lines=Array.from({length:3},(_,r)=>{
      const line=el('div','table-row','<span>v'+(r+2)+'</span><div></div>');
      for(let j=0;j<16;j++){
        const index=r*16+j, source=index%6;
        const item=el('b','set-'+(Math.floor(index/6)%3),letters[source]);
        item.style.setProperty('--lag',j*42+'ms');
        item.title='Octet '+(index+1)+' · indice '+source;
        $(line,'div').append(item);
      }
      $(fig,'.tables').append(line);return line;
    });
    const text=[
      'Le premier registre commence par A. Après deux copies entières, il reste quatre places pour A, B, C et D.',
      'Le deuxième reprend à E, indice 4. Les deux premiers octets terminent la copie laissée en suspens.',
      'Le troisième commence à C, indice 2. Son dernier octet tombe sur F. Le registre suivant peut repartir à A.'
    ];
    player(fig,{last:2,delay:3600,label:'Remplir les registres de splat_mv',paint(i){
      lines.forEach((line,j)=>{
        line.classList.toggle('unused',j>i);
        line.classList.toggle('arriving',j===i);
        line.setAttribute('aria-hidden',String(j>i));
      });
      $(fig,'.explain').textContent=text[i];
      return 'Ligne '+(i+1)+'/3';
    }});
  }

  function amdahl() {
    const fig=el('figure','viz amdahl',
      '<div class="viz-title"><label for="part">Temps initial dans gdf_add</label><output></output></div>'+
      '<input class="adjust" id="part" type="range" min="0" max="100" step="1" value="5">'+
      '<div class="limits"><span>0 %</span><button type="button" class="reset">Revenir à 5 %</button><span>100 %</span></div>'+
      '<div class="track-title">Avant <span>100 ms</span></div><div class="duration"><i></i><b></b></div>'+
      '<div class="track-title">Après <span></span></div><div class="duration"><i></i><b></b></div>'+
      '<div class="cost-key"><span>Reste du décodage</span><span>gdf_add</span></div>'+
      '<div class="explain"></div><figcaption>Simulation à partir du facteur ×10,81 de la MR !778. Déplacez le curseur pour modifier la part de temps passée dans la fonction.</figcaption>');
    document.getElementById('amdahl-demo').append(fig);
    const slider=$(fig,'input');
    const decimals=new Intl.NumberFormat('fr-FR',{maximumFractionDigits:2});
    const fix=v=>decimals.format(v);
    function paint(){
      const part=+slider.value,unchanged=100-part,remaining=part/10.81;
      const total=unchanged+remaining;
      $(fig,'output').textContent=part+' %';
      slider.setAttribute('aria-valuetext',part+' % du temps initial');
      fig.querySelectorAll('.duration').forEach((bar,i)=>{
        $(bar,'i').style.width=unchanged+'%';
        $(bar,'b').style.width=(i?remaining:part)+'%';
      });
      fig.querySelectorAll('.track-title span')[1].textContent=fix(total)+' ms';
      $(fig,'.explain').innerHTML='La fonction passe de '+part+' à '+fix(remaining)+' ms. Les '+unchanged+' ms restantes ne changent pas. Accélération globale <strong>×'+fix(100/total)+'</strong>.';
    }
    slider.oninput=paint;$(fig,'.reset').onclick=()=>{slider.value=5;paint();};paint();
  }

  for(const init of [film,compare,neon,codeReader,pipeline,bench,saturation,mask,splat,amdahl]) {
    try{init();}catch(e){console.error(init.name,e);}
  }
})();
