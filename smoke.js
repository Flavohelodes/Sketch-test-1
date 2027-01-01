'use strict';
const {JSDOM} = require('jsdom');
const path = require('path');

const html = require('fs').readFileSync(path.join(__dirname,'index.html'),'utf8');
const dom = new JSDOM(html, {
  runScripts:'dangerously',
  resources:'usable',
  url:'file://'+path.join(__dirname,'index.html'),
  pretendToBeVisual:true
});

dom.window.addEventListener('error', e=>{
  console.log('PAGE ERROR:', e.error ? (e.error.stack||e.error.message) : e.message);
  process.exitCode = 1;
});

setTimeout(()=>{
  const w = dom.window, d = w.document;
  try{
    if(!w.GAME) throw new Error('GAME не определён');
    console.log('Имя героя:', d.getElementById('cname').textContent);
    console.log('Страна/мета:', d.getElementById('cmeta').textContent.replace(/\n/g,' | '));

    // Симулируем жизнь: 100 лет + активные действия
    let jobs=0, loves=0, biz=0;
    for(let i=0;i<100;i++){
      // иногда открываем панели и жмём действия
      if(i===5) w.GAME.openDrawer('career');
      if(i===6) w.GAME.jobSearch();
      if(i===10) w.GAME.closeDrawer();
      w.GAME.ageUp();
      if(!d.getElementById('ageBtn').disabled){
        if(i===11) { w.GAME.openDrawer('love'); w.GAME.findLove(); w.GAME.closeDrawer(); loves++; }
        if(i===20) { w.GAME.openDrawer('life'); w.GAME.act('read'); w.GAME.act('workout'); w.GAME.closeDrawer(); }
        if(i===22 && !w.S.you.biz){ w.GAME.openDrawer('career'); try{w.GAME.bizOpen(0);}catch(e){console.log('bizOpen err',e.message);} w.GAME.closeDrawer(); biz++; }
      }
      // если появилось событие с выбором — жмём первый вариант
      if(w.S.pending){ w.GAME.evChoose(0); }
      if(!w.S.alive){
        console.log('Герой умер в возрасте', w.S.age, '— оверлей смерти показан:', d.getElementById('deathOverlay').style.display);
        break;
      }
    }
    console.log('--- Итог симуляции ---');
    console.log('Возраст:', w.S.age, '| Деньги:', Math.round(w.S.you.money));
    console.log('Работа:', w.S.you.job ? w.S.you.job.j.t : 'нет', '| Бизнес открыт попыток:', biz, '| Влюблённости попыток:', loves);
    console.log('Академия:', w.S.you.academy, '| Орден:', w.S.you.flags.house||'-', '| Реликвии:', w.S.you.relics.join(',')||'-');
    console.log('Дети:', w.S.children.length, '| Партнёр:', w.S.partner? w.S.partner.name:'-', '| Записей в летописи:', w.S.log.length);
    console.log('П живых родных:', w.S.family.filter(p=>p.alive).length, 'из', w.S.family.length);
    // Проверим рендер после смерти
    if(!w.S.alive) w.GAME.rebirth();
    console.log('Перерождение ок, новое имя:', d.getElementById('cname').textContent);
    w.GAME.ageUp();
    console.log('Один тик после перерождения: возраст', w.S.age);
    console.log('SMOKE OK');
  }catch(e){
    console.log('TEST FAIL:', e.stack||e.message);
    process.exitCode = 1;
  }
}, 1800);
