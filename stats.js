'use strict';
const {JSDOM} = require('jsdom');
const path = require('path');
const html = require('fs').readFileSync(path.join(__dirname,'index.html'),'utf8');
const dom = new JSDOM(html, {runScripts:'dangerously', resources:'usable', url:'file://'+path.join(__dirname,'index.html'), pretendToBeVisual:true});
dom.window.addEventListener('error', e=>{ console.log('PAGE ERROR:', e.error ? (e.error.stack||e.error.message) : e.message); process.exitCode=1; });

setTimeout(()=>{
  const w = dom.window;
  let errors=0;
  const ages=[];
  const gdpBuckets={'<2k':[], '2-10k':[], '10-30k':[], '30k+':[]};
  let academyCount=0, degreeCount=0, marriedCount=0, kidsCount=0, bizCount=0, houseCount=0;
  const deathsByAge={child:0, adult:0, old:0};

  for(let life=0; life<200; life++){
    w.GAME.rebirth();
    let guard=0;
    while(w.S.alive && guard++<125){
      const age=w.S.age;
      // «Разумный игрок»
      try{
        if(age>=18 && age<=25 && !w.S.you.uni && (!w.S.you.degree || w.S.you.degree==='school')){ w.GAME.uniApply('econ'); }
        if(age>=20 && age<=45 && !w.S.you.job && !w.S.you.uni && !w.S.you.retired){ w.GAME.jobSearch(); const list=document_listSuitable(w); if(list.length) w.GAME.applyJob(w.JOBS.indexOf(list[0])); }
        if(age>=18 && age<=40 && !w.S.partner){ w.GAME.findLove(); }
        if(w.S.partner && !w.S.partner.married && w.S.partner.love>=55) w.GAME.pPropose();
        if(w.S.partner && w.S.partner.married && w.S.children.filter(c=>c.alive).length<3 && age<40) w.GAME.pChild();
        if(age>=18 && !w.S.you.biz && w.S.you.money>w.S.you.country.gdp*3){ w.GAME.bizOpen(1); }
        if(age>=18 && !w.S.you.house && w.S.you.money>w.S.you.country.gdp*9) w.GAME.buyHouse();
      }catch(e){ errors++; console.log('ACTION ERR:', e.message); }
      w.GAME.ageUp();
      if(w.S.pending) w.GAME.evChoose(Math.floor(Math.random()*w.S.pending.opts.length));
    }
    const a=w.S.age, gdp=w.S.you.country.gdp;
    ages.push(a);
    if(gdp<2000) gdpBuckets['<2k'].push(a);
    else if(gdp<10000) gdpBuckets['2-10k'].push(a);
    else if(gdp<30000) gdpBuckets['10-30k'].push(a);
    else gdpBuckets['30k+'].push(a);
    if(w.S.you.academy) academyCount++;
    if(w.S.you.degree && w.S.you.degree!=='school') degreeCount++;
    if(a<18) deathsByAge.child++; else if(a<60) deathsByAge.adult++; else deathsByAge.old++;
    kidsCount+=w.S.children.filter(c=>c.alive).length;
    if(w.S.you.money>w.S.you.country.gdp*10) bizCount++;
    if(w.S.you.house) houseCount++;
  }
  function document_listSuitable(w){
    return w.JOBS.filter(j=>{
      const y=w.S.you, S=w.S;
      if(S.age<j.age) return false;
      if(j.school && y.edu!=='grad') return false;
      if(j.uni && (!y.degree || y.degree==='school')) return false;
      if(j.uni && j.uni!=='any' && y.degree!==j.uni) return false;
      if(j.acad && !y.academy) return false;
      if(j.sm && y.smarts<j.sm) return false;
      if(j.looks && y.looks<j.looks) return false;
      return true;
    });
  }
  const avg = arr => arr.length? (arr.reduce((s,x)=>s+x,0)/arr.length).toFixed(1) : '-';
  console.log('Средняя продолжительность жизни:', (ages.reduce((s,x)=>s+x,0)/ages.length).toFixed(1), 'лет');
  console.log('По ВВП: <2k:', avg(gdpBuckets['<2k']),'(n='+gdpBuckets['<2k'].length+')',
    '| 2-10k:', avg(gdpBuckets['2-10k']),'(n='+gdpBuckets['2-10k'].length+')',
    '| 10-30k:', avg(gdpBuckets['10-30k']),'(n='+gdpBuckets['10-30k'].length+')',
    '| 30k+:', avg(gdpBuckets['30k+']),'(n='+gdpBuckets['30k+'].length+')');
  console.log('Смерти: до 18:', deathsByAge.child, '| 18-59:', deathsByAge.adult, '| 60+:', deathsByAge.old);
  console.log('Академия:', academyCount, '| Диплом вуза:', degreeCount, '| Богатых (в 10x ВВП):', bizCount, '| С домом:', houseCount);
  console.log('Детей суммарно:', kidsCount, '| Ошибок действий:', errors);
  const sorted=ages.slice().sort((a,b)=>a-b);
  console.log('Мин:', sorted[0], '| Медиана:', sorted[100], '| Макс:', sorted[199]);
  console.log('STATS OK');
}, 1800);
