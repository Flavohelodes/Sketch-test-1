'use strict';
/* ============================================================
   ЛЕТОПИСЬ СУДЬБЫ — игровой движок
   Симулятор жизни: случайное рождение в реальной стране мира
   по статистике, работа, бизнес, семья, смерть близких.
   Стилистика: Академия Волшебства + Третья Эпоха.
   ============================================================ */

// ---------- Утилиты ----------
const R = Math.random;
function rnd(a,b){return a+R()*(b-a);}
function ri(a,b){return Math.floor(rnd(a,b+1));}
function pick(a){return a[Math.floor(R()*a.length)];}
function chance(p){return R()<p;}
function clamp(v,a,b){return Math.max(a,Math.min(b,v));}
function fmtM(n){n=Math.round(n);return n.toLocaleString('ru-RU')+' зол.';}
function hc(gdp){return clamp((Math.log10(Math.max(300,gdp))-2.4)/3.1,0.05,0.95);}
function ageWord(a){
  const d=a%10, dd=a%100;
  if(dd>=11&&dd<=14) return 'лет';
  if(d===1) return 'год';
  if(d>=2&&d<=4) return 'года';
  return 'лет';
}
function plural(n,one,few,many){
  const d=n%10, dd=n%100;
  if(dd>=11&&dd<=14) return many;
  if(d===1) return one;
  if(d>=2&&d<=4) return few;
  return many;
}

// ---------- Имена ----------
function randName(poolKey, gender){
  const p = POOLS[poolKey] || POOLS.slavic;
  const first = gender==='f' ? pick(p.f) : pick(p.m);
  let sur = pick(p.sn);
  if(p.gm && gender==='f') sur += 'а';
  return p.order==='sn_first' ? {g:first, s:sur, full:sur+' '+first} : {g:first, s:sur, full:first+' '+sur};
}

// ---------- Смертность (годовая вероятность) ----------
function deathP(age, life, h, c){
  // База + несчастные случаи (включая уровень убийств в стране)
  let p = (0.0003 + ((c&&c.hom)||5)/100000 + 0.0002) * (1.7-(h||70)/100);
  // Гомпертц: рост вероятности с возрастом относительно ожид. продолж. жизни
  const gomp = 0.0035*Math.exp(0.075*Math.max(0,age-life+5));
  if(gomp>p) p=gomp;
  if(age===0) p += (c&&c.inf||20)/1000;
  if(age>=115) p = 0.5;
  return p;
}

// ---------- Глобальное состояние ----------
let S = null;

function newLife(){
  // Случайная страна с весом по населению
  const totalPop = COUNTRIES.reduce((s,c)=>s+c.pop,0);
  let roll = R()*totalPop, c0 = COUNTRIES[0];
  for(const c of COUNTRIES){ roll -= c.pop; if(roll<=0){ c0=c; break; } }
  const country = Object.assign({}, c0); // копия, чтобы не мутировать данные
  const gender = chance(0.5) ? 'm' : 'f';
  const nm = randName(country.pool, gender);

  const you = {
    name:nm.g, surname:nm.s, full:nm.full, gender:gender, country:country,
    health:ri(80,100), happy:ri(55,85), smarts:ri(20,85), looks:ri(20,85),
    money:0, job:null, lastSal:0, degree:null, edu:'none', uni:null, uniYear:0,
    retired:false, pension:0, academy:false, house:null, estate:false,
    biz:null, pregnant:null, relics:[], flags:{}
  };

  // Сословие зависит от богатства страны
  const gdp = country.gdp, rr = R();
  let cls;
  if(gdp<4000)      cls = rr<0.50 ? 'poor' : (rr<0.90 ? 'mid' : 'rich');
  else if(gdp<20000) cls = rr<0.20 ? 'poor' : (rr<0.80 ? 'mid' : 'rich');
  else               cls = rr<0.08 ? 'poor' : (rr<0.75 ? 'mid' : 'rich');
  you.cls = cls;
  you.money = cls==='poor' ? rnd(0,gdp*0.05)
            : cls==='mid'  ? rnd(gdp*0.2,gdp*0.9)
            :                rnd(gdp*2,gdp*6);

  // Семья
  const momAge = ri(19,40), dadAge = clamp(momAge+ri(-3,7),18,60);
  const family = [];
  const mkRel = (rel,gender,age)=>({
    rel:rel, gender:gender, name:randName(country.pool,gender).g,
    age:age, alive:true, relv:ri(55,95), h:ri(45,90)
  });
  family.push(mkRel('mom','f',momAge));
  family.push(mkRel('dad','m',dadAge));
  const nSib = clamp(Math.round(rnd(-0.4, country.fert-0.5)),0,5);
  for(let i=0;i<nSib;i++) family.push(mkRel('sib', chance(0.5)?'m':'f', ri(1,10)));
  // Бабушки и дедушки
  [['gm',momAge],['gd',momAge],['gm',dadAge],['gd',dadAge]].forEach(([rel,pa])=>{
    const g = rel==='gm'?'f':'m';
    const age = pa + ri(22,35);
    const aliveP = clamp(1.1 - Math.max(0,age-country.life)*0.12, 0.05, 0.85);
    const p = mkRel(rel,g,age);
    p.alive = chance(aliveP);
    family.push(p);
  });

  S = {
    year:2027, age:0, alive:true,
    you:you, family:family, partner:null, children:[],
    log:[], pending:null, seen:{}, acts:{}, grandkids:0
  };
  window.S = S;

  addLog('🪶','Ты родился'+(gender==='f'?'а':'')+' в семье '+clsName(cls)+'. Тебя назвали <b>'+nm.full+'</b>.');
  addLog('🌍','Страна: <b>'+country.flag+' '+country.n+'</b> ('+country.reg+'). Ожидаемая продолжительность жизни: <b>'+country.life+' '+ageWord(country.life)+'</b>.');
  const aliveFam = family.filter(p=>p.alive);
  addLog('🏠','Семья: мама '+family[0].name+' ('+family[0].age+'), папа '+family[1].name+' ('+family[1].age+')'+(nSib>0?', братьев и сестёр: '+nSib:'')+'. Бабушек и дедушек живых: '+aliveFam.filter(p=>p.rel==='gm'||p.rel==='gd').length+'.');
  if(cls==='poor') addLog('🪙','Денег в семье почти нет — начало пути будет трудным.');
  if(cls==='rich') addLog('👑','Семья знатна и богата: '+fmtM(you.money)+' приданого.');
  renderAll();
}

function clsName(cls){
  return cls==='poor' ? 'скромного достатка' : cls==='mid' ? 'среднего сословия' : 'знатного рода';
}
function wealthTitle(){
  const gdp = S.you.country.gdp, m = S.you.money;
  if(m < gdp*0.2) return 'нищета';
  if(m < gdp*2)   return 'скромный достаток';
  if(m < gdp*10)  return 'зажиточность';
  if(m < gdp*40)  return 'богатство';
  return 'сказочные богатства';
}

// ---------- Журнал ----------
function addLog(icon, html){
  S.log.unshift({y:S.year, a:S.age, icon:icon, t:html});
  if(S.log.length>90) S.log.pop();
}

// ---------- Рендер ----------
function renderAll(){
  renderChar();
  renderFeed();
  renderYearBtn();
  renderPending();
}
function renderYearBtn(){
  const b = document.getElementById('ageBtn');
  if(!S.alive){ b.disabled = true; b.textContent = '🪦 Летопись завершена'; return; }
  b.disabled = !!S.pending;
  b.innerHTML = S.pending ? '✋ Завершите событие…' : '⌛ Прожить год <span class="yr">('+(S.year+1)+')</span>';
}
function renderPending(){
  const m = document.getElementById('evModal');
  if(!S.pending){ m.style.display='none'; return; }
  m.style.display='flex';
  document.getElementById('evText').innerHTML = S.pending.text;
  const box = document.getElementById('evOpts');
  box.innerHTML='';
  S.pending.opts.forEach((o,i)=>{
    const b=document.createElement('button');
    b.className='btn opt';
    b.innerHTML=o.t;
    b.onclick=()=>GAME.evChoose(i);
    box.appendChild(b);
  });
}
function renderChar(){
  const y=S.you, c=y.country;
  document.getElementById('portrait').textContent = portraitOf();
  document.getElementById('cname').textContent = y.full;
  const house = HOUSES.find(h=>h.id===y.flags.house);
  document.getElementById('cmeta').innerHTML =
    c.flag+' '+c.n+' · '+c.reg+'<br>'+
    'Сословие: '+clsName(y.cls)+' · '+wealthTitle()+
    (house ? '<br>'+house.e+' '+house.t : '')+
    (y.academy ? ' · Академия Волшебства' : '');
  document.getElementById('cage').innerHTML = 'Возраст: <b>'+S.age+'</b> '+ageWord(S.age)+' · Год <b>'+S.year+'</b> · III Эпоха';
  setBar('bHealth', y.health); setBar('bHappy', y.happy);
  setBar('bSmarts', y.smarts); setBar('bLooks', y.looks);
  document.getElementById('money').textContent = fmtM(y.money);
  document.getElementById('jobline').innerHTML =
    (y.retired ? 'На пенсии · '+fmtM(y.pension)+' в год'
     : y.job ? 'Работа: '+y.job.j.t+' · '+fmtM(curSal())+' в год'
     : y.uni ? 'Студент'+(y.gender==='f'?'ка':'')+' — '+facName(y.uni.fac)
     : y.edu==='school' ? 'Школьник'+(y.gender==='f'?'а':'')
     : 'Без работы') +
    (y.biz ? ' · Бизнес: '+y.biz.t : '') +
    (y.house ? ' · 🏠 дом' : '') + (y.estate ? ' · 🏰 поместье' : '');
  const rel = document.getElementById('relics');
  rel.innerHTML = y.relics.length ? 'Реликвии: '+y.relics.join(' ') : '';
  document.getElementById('countryStats').innerHTML =
    'ВВП на душу: '+fmtM(c.gdp)+' · Безработица: '+Math.round(c.unemp)+'% · Грамотность: '+Math.round(c.lit)+'%';
}
function setBar(id,v){
  const b=document.getElementById(id);
  b.style.width = clamp(v,0,100)+'%';
  b.className = 'fill '+(v>=65?'good':v>=35?'mid':'bad');
}
function portraitOf(){
  const a=S.age, m=S.you.gender==='m';
  let e;
  if(a===0) e='👶';
  else if(a<13) e=m?'👦':'👧';
  else if(a<18) e=m?'🧑':'👧';
  else if(a<40) e=m?'🧑':'👩';
  else if(a<60) e=m?'🧔':'👩‍🦰';
  else if(a<80) e=m?'👨‍🦳':'👩‍🦳';
  else e=m?'🧓':'👵';
  return e;
}
function renderFeed(){
  const ul=document.getElementById('feed');
  ul.innerHTML = S.log.map(e=>
    '<li><span class="li">'+e.icon+'</span><span class="lt"><b>'+e.y+' · '+e.a+' '+ageWord(e.a)+'</b> — '+e.t+'</span></li>'
  ).join('');
  ul.scrollTop = 0;
}

// ---------- Годовой тик ----------
function tick(){
  if(!S.alive || S.pending) return;
  const y=S.you, c=y.country;
  closeDrawer();
  S.acts = {};
  S.year++; S.age++;

  // Экономика страны
  c.gdp = c.gdp*(1+(c.gr/100)+rnd(-0.01,0.01));

  // Все стареют
  S.family.forEach(p=>p.age++);
  if(S.partner) S.partner.age++;
  S.children.forEach(p=>p.age++);

  // Рождение ребёнка
  if(y.pregnant) birthChild();

  // Образование
  eduTick();

  // Доходы и расходы
  incomeTick();

  // Бизнес
  bizTick();

  // Дети подрастают
  childTick();

  // Здоровье
  healthTick();

  // Смерти
  deathTick();
  if(!S.alive){ renderAll(); return; }

  // Сценарные события
  scriptTick();
  if(S.pending){ renderAll(); return; }

  // Случайные события
  if(chance(0.55)) fireRandomEvent();

  renderAll();
}

function curSal(){
  const y=S.you;
  if(!y.job) return 0;
  return y.job.j.k*y.country.gdp*(1+0.04*y.job.raises)*(y.job.part?0.5:1);
}

function eduTick(){
  const y=S.you, c=y.country;
  if(y.edu==='none' && S.age===6){
    y.edu='school';
    addLog('📚', y.academy ? 'Ты принят'+(y.gender==='f'?'а':'')+' в Академию Чародейства! Первый день: летающие свечи, строгие наставники.' : 'Ты пошёл'+(y.gender==='f'?'а':'')+' в школу.');
  }
  if(y.edu==='school' && S.age>=18){
    const grad = clamp(c.lit/100 + y.smarts/300, 0.4, 0.99);
    if(chance(grad)){ y.edu='grad'; y.degree = y.degree||'school'; addLog('🎓','Ты окончил'+(y.gender==='f'?'а':'')+' школу.'); }
    else { y.edu='dropout'; addLog('🚪','Школу ты не окончил'+(y.gender==='f'?'а':'')+' — пришлось зарабатывать хлеб.'); }
  }
  if(y.uni){
    y.uniYear++;
    y.smarts = clamp(y.smarts+4,0,100);
    if(y.uniYear>=4){
      y.degree = y.uni.fac; y.uni=null;
      addLog('🎓','Ты окончил'+(y.gender==='f'?'а':'')+' университет по специальности «'+facName(y.degree)+'»! Перед тобой открыты новые дороги.');
    } else if(y.smarts<50 && chance(0.10)){
      setEvent('📖','Сессия провалена: наставники недовольны твоими знаниями.',[
        {t:'Взять академический отпуск и остаться', fx:()=>{ y.uniYear--; y.happy-=3; addLog('📚','Ты остался'+(y.gender==='f'?'а':'')+' на второй год. Бывает.'); }},
        {t:'Бросить университет', fx:()=>{ y.uni=null; y.happy-=8; addLog('🚪','Ты покинул'+(y.gender==='f'?'а':'')+' университет.'); }}
      ]);
    }
  }
}
function facName(id){
  if(id==='school') return 'школьная наука';
  const f=FACULTIES.find(f=>f.id===id); return f?f.t:id;
}

function incomeTick(){
  const y=S.you, c=y.country;
  // Работа
  if(y.job){
    const sal=curSal();
    y.money += sal;
    y.lastSal = sal;
    y.job.years++;
    if(chance(0.10 + y.smarts/700)){
      y.job.raises++;
      addLog('📈','Твоё усердие замечено: должность выросла, жалование теперь '+fmtM(curSal())+'.');
    }
    if(c.gr<-2 && chance(0.15)){
      y.job=null; y.happy-=10;
      addLog('📉','Экономика в упадке — тебя сократили. В коридорах гильдии теперь тесно и без тебя.');
    }
  }
  // Пенсия
  if(y.retired){
    y.money += y.pension;
    y.pension *= 1.03;
  }
  // Доход супруга(и)
  if(S.partner && S.partner.married && S.partner.alive!==false){
    y.money += c.gdp*0.35;
  }
  // Расходы: до 18 лет живут при родителях, копейку тратят только на карманные нужды
  const kidsMinor = S.children.filter(ch=>ch.alive && ch.age<18).length;
  if(S.age>=18){
    let exp = c.gdp*0.42*(1+0.12*kidsMinor);
    if(y.house) exp += c.gdp*0.02;
    y.money -= exp;
    // Банк
    if(y.money>0) y.money *= 1.02;
    else { y.happy=clamp(y.happy-4,0,100); if(chance(0.3)) addLog('🪙','Долги давят на плечи, как мокрый плащ.'); }
  } else {
    y.money = Math.max(y.money, 0); // дети не уходят в долги
  }
}
function bizTick(){
  const y=S.you, c=y.country;
  if(!y.biz) return;
  const b=y.biz;
  const profit = b.inv*(0.03 + c.gr/100 + rnd(0,0.20) + (y.smarts/800) + (b.boost||0));
  const failP = b.risk + (c.gdp<5000?0.06:0);
  if(chance(failP)){
    y.money -= b.inv*0.4;
    y.biz=null; y.happy=clamp(y.happy-18,0,100);
    addLog('💀','Твоё дело «'+b.t+'» прогорело: '+fmtM(b.inv*0.4)+' долга. Гонцы кредиторов не дремлют.');
  } else {
    y.money += profit;
    addLog('🏪','«'+b.t+'» принесло доход '+fmtM(profit)+'.');
  }
}
function childTick(){
  S.children.forEach(ch=>{
    if(!ch.alive) return;
    if(ch.age===6) addLog('📚','Твой'+(ch.gender==='f'?'а дочь':' сын')+' '+ch.name+' пошёл'+(ch.gender==='f'?'а':'')+' в школу.');
    if(ch.age===18) addLog('🎓','Твой'+(ch.gender==='f'?'а дочь':' сын')+' '+ch.name+' вступил'+(ch.gender==='f'?'а':'')+' во взрослую жизнь.');
    if(ch.age>=25 && chance(0.10)){
      S.grandkids++;
      addLog('🍼', ch.gender==='f' ? 'У тебя родилась внучка! Внуков теперь: '+S.grandkids+'.' : 'У тебя родился внук! Внуков теперь: '+S.grandkids+'.');
      S.you.happy=clamp(S.you.happy+10,0,100);
    }
  });
}
function healthTick(){
  const y=S.you, c=y.country;
  let d=0;
  if(S.age<30) d=-0.5;
  else if(S.age<50) d=rnd(0,1.2);
  else if(S.age<70) d=rnd(0.5,2.5);
  else d=rnd(1.5,4.5);
  d *= (1-hc(c.gdp)*0.5);
  y.health = clamp(y.health-d,0,100);
  // Естественный дрейф характера
  y.happy = clamp(y.happy + (50-y.happy)*0.03,0,100);
  if(S.age<=25) y.looks = clamp(y.looks+1,0,100);
  else if(S.age>40 && S.age<=60) y.looks = clamp(y.looks-1,0,100);
  else if(S.age>60) y.looks = clamp(y.looks-2,0,100);
  if(S.age>70) y.smarts = clamp(y.smarts-1,0,100);
}

function deathTick(){
  const y=S.you, c=y.country;
  // Игрок
  let p = deathP(S.age, c.life, y.health, c);
  if(y.health<15) p+=0.10;
  if(y.health<5) p+=0.20;
  if(y.flags.mithril) p*=0.85;
  if(chance(p)){ die(determineCause(S.age,c)); return; }
  // Родные
  for(const rel of S.family){
    if(!rel.alive) continue;
    if(chance(deathP(rel.age, c.life*0.95, rel.h, c))){
      rel.alive=false;
      const who = rel.rel==='mom'?'мама':rel.rel==='dad'?'папа':(rel.rel==='gm'?'бабушка':rel.rel==='gd'?'дедушка':'брат/сестра');
      addLog('🕯️','Умер'+(rel.gender==='f'?'а':'')+' твой'+(rel.rel==='sib'?'(я) близкий':'')+' — '+who+' <b>'+rel.name+'</b>, '+rel.age+' '+ageWord(rel.age)+'. Пусть земля лежит легко…');
      y.happy = clamp(y.happy - (rel.rel==='mom'||rel.rel==='dad'?25:rel.rel==='sib'?12:8),0,100);
      if(rel.rel==='mom'||rel.rel==='dad'){
        const inh = c.gdp*rnd(0.2,0.8)*(y.cls==='rich'?3:1)*(y.cls==='poor'?0.3:1);
        y.money += inh;
        addLog('📜','Ты унаследовал'+(y.gender==='f'?'а':'')+' '+fmtM(inh)+'.');
      }
    }
  }
  // Супруг(а)
  if(S.partner){
    if(chance(deathP(S.partner.age, c.life, S.partner.h, c))){
      addLog('🕯️','Ушёл'+(S.partner.gender==='f'?'а':'')+' из мира твой'+(S.partner.gender==='f'?'а возлюбленная':' возлюбленный')+' <b>'+S.partner.name+'</b>. Пусто у очага.');
      y.happy=clamp(y.happy-25,0,100);
      S.partner=null;
    }
  }
  // Дети: младенческая смертность
  S.children.forEach(ch=>{
    if(ch.alive && ch.age===0 && chance(c.inf/1000)){
      ch.alive=false;
      addLog('🕯️','Горе: твой'+(ch.gender==='f'?'а дочь':' сын')+' '+ch.name+' не пережил'+(ch.gender==='f'?'а':'')+' первый год.');
      y.happy=clamp(y.happy-30,0,100);
    }
  });
}
function determineCause(age,c){
  if(age>=c.life*0.9) return pick(['старость (тихо у очага)','тихая старость']);
  if(chance(0.5)) return 'болезнь';
  return 'несчастный случай';
}
function die(cause){
  S.alive=false;
  const y=S.you;
  const ep = pick([
    'Дороги уходят всё дальше и дальше — как и ты.',
    'Пусть земля лежит легко, а звёзды помнят имя твоё.',
    'Даже самая долгая жизнь — лишь вздох между рассветом и сумерками.',
    'Пир закончился. Ты уходишь за дальние столы.',
    'Ваша история вписана в Летопись. Книга закрыта со стуком пера.',
    'Три вещи не вернуть: слово, стрела и прожитый год.'
  ]);
  const aliveKids = S.children.filter(ch=>ch.alive).length;
  document.getElementById('deathBody').innerHTML =
    '<div class="dportrait">'+portraitOf()+'</div>'+
    '<h2>'+y.full+'</h2>'+
    '<p class="dyears">'+y.country.flag+' '+y.country.n+' · '+(S.year-S.age)+' — '+S.year+' ('+S.age+' '+ageWord(S.age)+')</p>'+
    '<p>Причина: '+cause+'</p>'+
    '<p>Сословие: '+clsName(y.cls)+' · '+wealthTitle()+' · '+fmtM(y.money)+'</p>'+
    '<p>Последнее занятие: '+(y.retired?'на пенсии':y.job?y.job.j.t:y.degree&&y.degree!=='school'?'выпускник — '+facName(y.degree):'без особого ремесла')+'</p>'+
    '<p>Семья: живых родных — '+S.family.filter(p=>p.alive).length+', детей — '+aliveKids+(S.grandkids?', внуков — '+S.grandkids:'')+(S.partner?', рядом был'+(S.partner.gender==='f'?'а возлюбленная':' возлюбленный')+' '+S.partner.name:'')+'</p>'+
    (y.relics.length?'<p>Реликвии, что были с тобой: '+y.relics.join(' ')+'</p>':'')+
    '<p class="epitaph">«'+ep+'»</p>';
  document.getElementById('deathOverlay').style.display='flex';
}

// ---------- Сценарные события ----------
function scriptTick(){
  const y=S.you, c=y.country;
  // Письмо из Академии — в 11 лет
  if(S.age===11 && !y.flags.academyAsked){
    y.flags.academyAsked=true;
    if(c.lit>55 && chance(0.55)){
      setEvent('🦉','Ночью в твоё окно стучится белая сова с конвертом с восковой печатью. <b>Академия Чародейства и Магии</b> приглашает тебя на обучение!',[
        {t:'🦉 Принять приглашение', fx:()=>{
          y.academy=true; y.smarts=clamp(y.smarts+10,0,100); y.happy=clamp(y.happy+10,0,100);
          addLog('🦉','Ты принят'+(y.gender==='f'?'а':'')+' в Академию Чародейства и Магии! Простая жизнь позади.');
        }},
        {t:'Отдать письмо в очаг', fx:()=>{
          y.happy=clamp(y.happy-5,0,100);
          addLog('🔥','Ты сжёг'+(y.gender==='f'?'а':'')+' письмо. Иногда по ночам слышен свист мётел над крышами…');
        }}
      ]);
    }
  }
  // Распределение по орденам — в 12 лет
  if(S.age===12 && y.academy && !y.flags.house){
    const st = {health:y.health, smarts:y.smarts, looks:y.looks, happy:y.happy};
    const h = HOUSES.slice().sort((a,b)=>st[b.st]-st[a.st])[0];
    y.flags.house=h.id;
    y[h.st]=clamp(y[h.st]+5,0,100);
    addLog(h.e,'Древний Очаг Распределения выбрал тебе <b>'+h.t+'</b> ('+h.d+'). Братья ордена приветствуют тебя!');
  }
  // Пенсия — в 65
  if(S.age===65 && !y.retired && (y.job||y.lastSal>0)){
    setEvent('🧓','Тебе 65. Гильдия предлагает тебе заслуженный покой и пенсию '+fmtM(y.lastSal*0.35)+' в год.',[
      {t:'Выйти на пенсию', fx:()=>{ retire(); }},
      {t:'Продолжать трудиться', fx:()=>{ addLog('⚒️','Ты отмахнул'+(y.gender==='f'?'ась':'ся')+' от покоя: работа продлевает жизнь.'); }}
    ]);
  }
}

function retire(){
  const y=S.you;
  if(y.retired) return;
  y.retired=true;
  y.pension=(y.job?curSal():y.lastSal)*0.35;
  if(y.job){ y.lastSal=curSal(); y.job=null; }
  addLog('🧓','Ты вышел'+(y.gender==='f'?'а':'')+' на пенсию: '+fmtM(y.pension)+' в год. Теперь можно и к очагу.');
}

// ---------- Движок событий ----------
function setEvent(icon,text,opts){
  S.pending={icon:icon,text:text,opts:opts};
}
function fireRandomEvent(){
  const pool = EVENTS.filter(e=>{
    if(S.age < e.min) return false;
    if(e.max!=null && S.age > e.max) return false;
    if(e.once && S.seen[e.id]) return false;
    if(e.cond && !e.cond(S)) return false;
    return true;
  });
  if(!pool.length) return;
  let tw = pool.reduce((s,e)=>s+e.w,0), r = R()*tw;
  for(const e of pool){ r-=e.w; if(r<=0){
    if(e.once) S.seen[e.id]=true;
    e.run(); return;
  }}
}

const EVENTS = [
  // ---------- Детство ----------
  {id:'pet',icon:'🐕',w:14,min:4,max:11,once:true,run:()=>{
    S.you.happy=clamp(S.you.happy+8,0,100); S.you.flags.pet=true;
    addLog('🐕','Тебе подарили щенка! Ты назвал'+(S.you.gender==='f'?'а':'')+' его '+pick(['Бродяга','Каштан','Шустрый','Пепел','Бублик'])+'.');
  }},
  {id:'bully',icon:'😤',w:20,min:6,max:14,run:()=>{
    setEvent('😤','В школе задира отбирает у тебя обед и смеётся над твоим плащом.',[
      {t:'Дать сдачи', fx:()=>{
        if(S.you.health>45 && chance(0.6)){ S.you.looks=clamp(S.you.looks+2,0,100); S.you.happy=clamp(S.you.happy+5,0,100); addLog('⚔️','Ты дал отпор! Теперь задира тебя уважает.'); }
        else { S.you.health=clamp(S.you.health-8,0,100); S.you.happy=clamp(S.you.happy-4,0,100); addLog('🤕','Драка вышла боком: синяки и разбитая губа.'); }
      }},
      {t:'Рассказать наставнику', fx:()=>{ S.you.happy=clamp(S.you.happy+2,0,100); addLog('🧑‍🏫','Наставник разобрался. Справедливость восстановлена.'); }},
      {t:'Молча терпеть', fx:()=>{ S.you.happy=clamp(S.you.happy-6,0,100); addLog('😞','Ты промолчал'+(S.you.gender==='f'?'а':'')+'. Обида осела где-то под рёбрами.'); }}
    ]);
  }},
  {id:'library',icon:'📖',w:10,min:6,max:16,once:true,run:()=>{
    S.you.smarts=clamp(S.you.smarts+6,0,100);
    addLog('📖','Ты нашёл старую библиотеку с фолиантами о древних королевствах. Знания прилипают к тебе, как чернила к перу.');
  }},
  {id:'secondBreakfast',icon:'🥧',w:10,min:5,max:15,run:()=>{
    S.you.happy=clamp(S.you.happy+5,0,100); S.you.health=clamp(S.you.health+2,0,100);
    addLog('🥧','Тёти накормили тебя вторым завтраком, а потом и третьим. Пироги были с мясом и грибами.');
  }},
  {id:'festival',icon:'🏮',w:10,min:5,max:null,run:()=>{
    S.you.happy=clamp(S.you.happy+6,0,100);
    addLog('🏮','Деревня празднует Праздник Урожая: фонари, музыка и эль на льготных условиях.');
  }},
  // ---------- Отрочество ----------
  {id:'firstLove',icon:'💗',w:16,min:13,max:17,once:true,cond:s=>!s.partner,run:()=>{
    S.you.happy=clamp(S.you.happy+8,0,100);
    addLog('💗','Ты влюбился'+(S.you.gender==='f'?'ась':'')+' в соседа по парте. Миру стало немного светлее.');
  }},
  {id:'acne',icon:'😖',w:10,min:12,max:17,run:()=>{
    S.you.looks=clamp(S.you.looks-4,0,100); S.you.happy=clamp(S.you.happy-4,0,100);
    addLog('😖','Кошмар перед школьным балом: лицо в сыпи. Зеркала сегодня не друг.');
  }},
  {id:'examLuck',icon:'📜',w:8,min:8,max:17,cond:s=>s.you.edu==='school',run:()=>{
    S.you.smarts=clamp(S.you.smarts+5,0,100);
    addLog('📜','Пробные испытания пройдены блестяще: наставник по рунологии ставит тебе высший балл.');
  }},
  {id:'tournament',icon:'🗡️',w:8,min:15,max:35,run:()=>{
    setEvent('🗡️','Турнир Шестнадцати Знамён! Глашатые зовут смельчаков на поле славы.',[
      {t:'⚔️ Выступить', fx:()=>{
        if(S.you.health>50 && chance(0.45)){ S.you.money+=S.you.country.gdp*1.5; S.you.happy=clamp(S.you.happy+10,0,100); S.you.looks=clamp(S.you.looks+3,0,100); addLog('🏆','Ты победил'+(S.you.gender==='f'?'а':'')+' в турнире! Золото и слава: '+fmtM(S.you.country.gdp*1.5)+'.'); }
        else { S.you.health=clamp(S.you.health-12,0,100); S.you.happy=clamp(S.you.happy-5,0,100); addLog('🤕','Копьё противника нашло брешь в доспехе. Целители у тебя на полгода.'); }
      }},
      {t:'🍿 Смотреть с трибун', fx:()=>{ S.you.happy=clamp(S.you.happy+3,0,100); addLog('🎪','Ты болел'+(S.you.gender==='f'?'а':'')+' за рыцарей с флажком. Приятно, но безопасно.'); }}
    ]);
  }},
  {id:'theft',icon:'👛',w:8,min:13,max:null,cond:s=>s.you.money>0,run:()=>{
    const lost=Math.min(S.you.money,S.you.country.gdp*0.1);
    S.you.money-=lost; S.you.happy=clamp(S.you.happy-5,0,100);
    addLog('👛','На рынке у тебя срезали кошель: -'+fmtM(lost)+'. Гад! ');
  }},
  // ---------- Взрослая жизнь ----------
  {id:'jobPraise',icon:'👏',w:8,min:18,max:null,cond:s=>!!s.you.job,run:()=>{
    if(chance(0.3)){ S.you.job.raises++; S.you.money+=curSal()*0.1; addLog('👏','Наставник похвалил твою работу — премия '+fmtM(curSal()*0.1)+'.'); }
    else { S.you.happy=clamp(S.you.happy+4,0,100); addLog('👏','Начальство довольно тобой. Пусть и не премия — приятно.'); }
  }},
  {id:'gamble',icon:'🎲',w:6,min:20,max:null,run:()=>{
    setEvent('🎲','В таверне «Золотой Дракон» тебе предлагают кости: «Фортуна сегодня пьяна и щедра».',[
      {t:'🎲 Играть', fx:()=>{
        if(chance(0.5)){ const w=S.you.country.gdp*0.5; S.you.money+=w; S.you.happy=clamp(S.you.happy+6,0,100); addLog('🎲','Кости легли удачно: +'+fmtM(w)+'!'); }
        else { const l=Math.min(S.you.money,S.you.country.gdp*0.3); S.you.money-=l; S.you.happy=clamp(S.you.happy-6,0,100); addLog('🎲','Фортуна отвернулась: -'+fmtM(l)+'.'); }
      }},
      {t:'Отказаться и уйти', fx:()=>{ S.you.smarts=clamp(S.you.smarts+2,0,100); addLog('🕯️','Ты отказался'+(S.you.gender==='f'?'ась':'')+'. Разум — тоже золото.'); }}
    ]);
  }},
  {id:'neighbor',icon:'🌾',w:6,min:20,max:null,run:()=>{
    setEvent('🌾','Сосед просит помочь с телегой сена до заката.',[
      {t:'Помочь', fx:()=>{ S.you.money+=S.you.country.gdp*0.05; S.you.happy=clamp(S.you.happy+3,0,100); addLog('🌾','Ты помог'+(S.you.gender==='f'?'а':'')+' соседу — и он поделился мёдом и монетами.'); }},
      {t:'Отказаться', fx:()=>{ S.you.happy=clamp(S.you.happy-2,0,100); addLog('🚪','Ты отмахнул'+(S.you.gender==='f'?'ась':'ся')+' от соседа. Сено так и осталось на поле.'); }}
    ]);
  }},
  {id:'illness',icon:'🤒',w:12,min:3,max:null,cond:s=>s.you.health<75,run:()=>{
    // Дети переносят болезни легче и выздоравливают быстрее
    const base = S.age<20 ? (5+rnd(0,7)) : (10+rnd(0,10));
    const dmg=base*(1-hc(S.you.country.gdp)*0.6);
    S.you.health=clamp(S.you.health-dmg,0,100);
    addLog('🤒','Лихорадка прижала тебя к постели на несколько недель. -'+Math.round(dmg)+' здоровья.');
  }},
  {id:'windfall',icon:'🏺',w:5,min:16,max:null,run:()=>{
    const g=S.you.country.gdp*rnd(0.5,2);
    S.you.money+=g;
    addLog('🏺','В подвале под половицей ты нашёл клад старых монет: +'+fmtM(g)+'!');
  }},
  {id:'fire',icon:'🔥',w:4,min:16,max:null,cond:s=>s.you.money>0,run:()=>{
    const l=Math.min(S.you.money,S.you.country.gdp*0.4);
    S.you.money-=l; S.you.happy=clamp(S.you.happy-10,0,100);
    addLog('🔥','Пожар уничтожил часть твоих владений: -'+fmtM(l)+'.');
  }},
  {id:'weddingSib',icon:'💐',w:6,min:18,max:null,cond:s=>s.family.some(p=>p.alive&&p.rel==='sib'&&p.age>=20),run:()=>{
    const sib=S.family.find(p=>p.alive&&p.rel==='sib'&&p.age>=20);
    const gift=Math.min(S.you.money,S.you.country.gdp*0.1);
    S.you.money-=gift; S.you.happy=clamp(S.you.happy+6,0,100);
    addLog('💐','У твоего'+(sib.gender==='f'?'й сестры':' брата')+' '+sib.name+' свадьба! Пир, музыка и подарок за '+fmtM(gift)+'.');
  }},
  {id:'midlife',icon:'🌀',w:8,min:40,max:50,once:true,run:()=>{
    setEvent('🌀','Кризис среднего возраста: «А где моя дорога? Не на этой же я останусь?»',[
      {t:'Купить быструю колесницу', fx:()=>{
        const cost=S.you.country.gdp*0.8;
        if(S.you.money>=cost){ S.you.money-=cost; S.you.happy=clamp(S.you.happy+12,0,100); addLog('🏇','Новая колесница гремит по мостовой. Соседи завидуют. Ты доволен.'); }
        else { S.you.happy=clamp(S.you.happy-6,0,100); addLog('🌀','На колесницу не хватило. Мечта уехала без тебя.'); }
      }},
      {t:'Медитировать у моря', fx:()=>{ S.you.smarts=clamp(S.you.smarts+4,0,100); S.you.happy=clamp(S.you.happy+4,0,100); addLog('🌊','Ты сидел'+(S.you.gender==='f'?'а':'')+' у воды до заката. Дорога — это ты сам.'); }},
      {t:'Просто жить дальше', fx:()=>{ S.you.happy=clamp(S.you.happy-6,0,100); addLog('🌀','Дни слились в один длинный вторник.'); }}
    ]);
  }},
  {id:'backPain',icon:'🦴',w:8,min:45,max:null,run:()=>{
    S.you.health=clamp(S.you.health-4,0,100); S.you.happy=clamp(S.you.happy-3,0,100);
    addLog('🦴','Спина ноет от прожитых лет. Печи стареют раньше своих хозяев.');
  }},
  {id:'marketBoom',icon:'📈',w:6,min:18,max:null,cond:s=>!!s.you.biz||!!s.you.job,run:()=>{
    if(S.you.biz){ const b=S.you.biz; const bonus=b.inv*0.1; S.you.money+=bonus; addLog('📈','Торговый сезон удался: «'+b.t+'» дало сверхплана '+fmtM(bonus)+'.'); }
    else { S.you.money+=curSal()*0.08; addLog('📈','Экономика на подъёме — жалование выдано с прибавкой.'); }
  }},
  {id:'recession',icon:'📉',w:5,min:18,max:null,run:()=>{
    S.you.happy=clamp(S.you.happy-5,0,100);
    if(S.you.job && chance(S.you.country.unemp/100+0.1)){
      S.you.job=null;
      addLog('📉','Тяжёлые времена: твоё место сократили. Гильдия развела руками.');
    } else {
      S.you.money-=Math.min(S.you.money,S.you.country.gdp*0.1);
      addLog('📉','Торговля замирает, цены ползут вверх. Пришлось потуже затянуть ремень.');
    }
  }},
  {id:'crime',icon:'🗡️',w:4,min:18,max:null,cond:s=>s.you.country.hom>12,run:()=>{
    setEvent('🗡️','В твоём квартале орудует шайка. Соседи совещаются у колодца.',[
      {t:'Нанять стражу', fx:()=>{ const c=S.you.country.gdp*0.2; S.you.money-=Math.min(S.you.money,c); addLog('🛡️','Нанятая стража очистила улицы. Спать спокойнее.'); }},
      {t:'Смириться', fx:()=>{ const l=Math.min(S.you.money,S.you.country.gdp*0.3); S.you.money-=l; S.you.happy=clamp(S.you.happy-8,0,100); addLog('🗡️','Грабители забрали '+fmtM(l)+'. Стража развела руками.'); }}
    ]);
  }},
  // ---------- Фэнтези: Гарри Поттер ----------
  {id:'academyRain',icon:'🧪',w:8,min:12,max:17,cond:s=>s.you.academy,run:()=>{
    S.you.smarts=clamp(S.you.smarts+4,0,100); S.you.happy=clamp(S.you.happy-2,0,100);
    addLog('🧪','Ты вызвал'+(S.you.gender==='f'?'а':'')+' ливень в классе зелий. Наставник в ярости, но формулу ты запомнил'+(S.you.gender==='f'?'а':'')+' навсегда.');
  }},
  {id:'broomFlight',icon:'🧹',w:8,min:12,max:17,cond:s=>s.you.academy,run:()=>{
    setEvent('🧹','Урок полётов на мётлах: «Смахнись — и вверх!» Сердце колотится.',[
      {t:'Взлететь', fx:()=>{
        if(chance(0.10)){ S.you.health=clamp(S.you.health-8,0,100); addLog('🧹','Мётел взбрыкнул: падение с трёх метров. Синяк в форме метлы.'); }
        else { S.you.happy=clamp(S.you.happy+8,0,100); S.you.looks=clamp(S.you.looks+2,0,100); addLog('🧹','Небо! Ты описал'+(S.you.gender==='f'?'а':'')+' петлю под облаками. Аплодисменты класса.'); }
      }},
      {t:'Остаться на земле', fx:()=>{ S.you.happy=clamp(S.you.happy-2,0,100); addLog('🧹','Ты остался'+(S.you.gender==='f'?'а':'')+' на земле. Над головой пронеслись чьи-то восторженные крики.'); }}
    ]);
  }},
  {id:'wand',icon:'🪄',w:12,min:12,max:14,once:true,cond:s=>s.you.academy&&!s.you.relics.includes('🪄'),run:()=>{
    S.you.relics.push('🪄'); S.you.looks=clamp(S.you.looks+3,0,100);
    addLog('🪄','В лавке Олливандера ты выбрал'+(S.you.gender==='f'?'а':'')+' палочку: «Палочка выбирает волшебника». Из её кончика вылетели золотые искры.');
  }},
  // ---------- Фэнтези: Властелин Колец ----------
  {id:'ring',icon:'💍',w:2,min:18,max:null,once:true,run:()=>{
    setEvent('💍','В бабушкином сундуке нашлось кольцо с огненной вязью. Оно словно шепчет твоё имя.',[
      {t:'💍 Надеть', fx:()=>{
        S.you.money+=S.you.country.gdp*3; S.you.health=clamp(S.you.health-20,0,100); S.you.relics.push('💍 Кольцо');
        S.you.flags.ringCursed=true;
        addLog('💍','Мир померк и перекроился. В кармане звенит золото, но по ночам снится Око. -20 здоровья, +золото.');
      }},
      {t:'💰 Продать чеканщику', fx:()=>{
        S.you.money+=S.you.country.gdp*1.5;
        addLog('💰','Чеканщик не разбирает вязи: ты выручил '+fmtM(S.you.country.gdp*1.5)+'. Пусть его совесть и разбирает.');
      }},
      {t:'🌋 Бросить в жерло', fx:()=>{
        S.you.smarts=clamp(S.you.smarts+5,0,100); S.you.happy=clamp(S.you.happy+8,0,100);
        addLog('🌋','Кольцо шипя исчезло в пламени. Что-то тяжкое ушло из мира — и из тебя.');
      }}
    ]);
  }},
  {id:'greyWizard',icon:'🧙',w:6,min:8,max:null,once:true,run:()=>{
    S.you.smarts=clamp(S.you.smarts+6,0,100);
    addLog('🧙','Серый Странник остановился у дороги, наклонил шляпу и дал тебе один мудрый совет. Ты запомнил'+(S.you.gender==='f'?'а':'')+' его на всю жизнь.');
  }},
  {id:'elves',icon:'🏹',w:6,min:10,max:null,cond:s=>s.you.health<75&&s.you.money>=s.you.country.gdp*0.3,run:()=>{
    setEvent('🏹','Эльфийские врачеватели в зеленых плащах предлагают исцеление за справедливую цену.',[
      {t:'Лечиться у эльфов', fx:()=>{
        S.you.money-=S.you.country.gdp*0.3; S.you.health=clamp(S.you.health+18,0,100);
        addLog('🏹','Эльфийские песни и травы сделали своё дело: тело наполнилось светом.');
      }},
      {t:'Отказаться', fx:()=>{ S.you.happy=clamp(S.you.happy-2,0,100); addLog('🏹','Ты отмахнул'+(S.you.gender==='f'?'ась':'ся')+' от эльфов. Хворь осталась при тебе.'); }}
    ]);
  }},
  {id:'dragon',icon:'🐉',w:2,min:16,max:null,once:true,run:()=>{
    setEvent('🐉','Над страной пролетел дракон! Тень закрыла солнце, рынки замерли.',[
      {t:'Спрятаться в подвал', fx:()=>{ S.you.happy=clamp(S.you.happy-2,0,100); addLog('🐉','Ты просидел'+(S.you.gender==='f'?'а':'')+' в подвале до сумерек. Дракон ушёл на юг.'); }},
      {t:'Выйти посмотреть', fx:()=>{
        if(chance(0.04)){ die('дракон (вышел посмотреть)'); return; }
        if(chance(0.7)){ S.you.happy=clamp(S.you.happy+10,0,100); S.you.smarts=clamp(S.you.smarts+5,0,100); S.you.looks=clamp(S.you.looks+2,0,100); addLog('🐉','Ты видел'+(S.you.gender==='f'?'а':'')+' его своими глазами — огромного, как гроза. Теперь есть что рассказать внукам.'); }
        else { S.you.health=clamp(S.you.health-10,0,100); S.you.happy=clamp(S.you.happy-4,0,100); addLog('🔥','Струя пламени задела тебя. Целитель отмывал ожоги неделю.'); }
      }}
    ]);
  }},
  {id:'dwarves',icon:'⚒️',w:6,min:18,max:null,cond:s=>!!s.you.biz,run:()=>{
    setEvent('⚒️','Гномья артель предлагает перековать твою лавку в каменную крепость торговли за '+fmtM(S.you.country.gdp*0.5)+'.',[
      {t:'Согласиться', fx:()=>{
        const c=S.you.country.gdp*0.5;
        if(S.you.money>=c){ S.you.money-=c; S.you.biz.inv+=c; S.you.biz.boost=(S.you.biz.boost||0)+0.05; addLog('⚒️','Гномы поставили новые горны. Дело пойдёт на лад: +5% к доходу.'); }
        else addLog('⚒️','На гномов не хватило денег. Они ушли, кряхтя о человеческой бедности.');
      }},
      {t:'Отказаться', fx:()=>addLog('⚒️','Ты отказался'+(S.you.gender==='f'?'ась':'')+'. Гномы пожали плечами: «Как хотите».')
      }
    ]);
  }},
  {id:'mirror',icon:'🪞',w:5,min:8,max:null,run:()=>{
    S.you.happy=clamp(S.you.happy+7,0,100);
    addLog('🪞','Старое зеркало показало не отражение, а твоё заветное желание. Улыбка не сходила с лица до вечера.');
  }},
  {id:'phoenix',icon:'🔥',w:4,min:5,max:null,once:true,cond:s=>!s.you.relics.includes('✨'),run:()=>{
    S.you.health=clamp(S.you.health+10,0,100); S.you.relics.push('✨ Перо феникса');
    addLog('🔥','Перо феникса упало тебе на порог и согрело дом. Хвори обходят тебя стороной.');
  }},
  {id:'mithril',icon:'🛡️',w:2,min:18,max:null,once:true,cond:s=>!s.you.relics.includes('🛡️')&&s.you.money>=s.you.country.gdp*2,run:()=>{
    setEvent('🛡️','Бродячий торговец предлагает мифрильную рубаху за '+fmtM(S.you.country.gdp*2)+'. «Легче пера, крепче брони».',[
      {t:'Купить', fx:()=>{
        S.you.money-=S.you.country.gdp*2; S.you.relics.push('🛡️ Мифриль'); S.you.flags.mithril=true;
        addLog('🛡️','Мифрильная рубаха твоя! Она легка, как паутинка, и крепка, как скала.');
      }},
      {t:'Пройти мимо', fx:()=>addLog('🛡️','Ты прошёл'+(S.you.gender==='f'?'а':'')+' мимо. Дорога была длинной, но кошель — целым.')}
    ]);
  }},
  {id:'palantir',icon:'🔮',w:3,min:12,max:null,once:true,run:()=>{
    setEvent('🔮','На ярмарке стоит шар-камень. Он глядит на тебя — не ты на него.',[
      {t:'Взглянуть', fx:()=>{
        S.you.smarts=clamp(S.you.smarts+8,0,100); S.you.happy=clamp(S.you.happy-6,0,100);
        addLog('🔮','В глубине шара — огни, башни и чей-то внимательный взгляд. Знания есть, сон теперь беспокойный.');
      }},
      {t:'Отвернуться', fx:()=>{ S.you.happy=clamp(S.you.happy+2,0,100); addLog('🔮','Ты отвернулся'+(S.you.gender==='f'?'ась':'')+'. Некоторым вещам лучше оставаться тайной.'); }}
    ]);
  }},
  {id:'ent',icon:'🌳',w:4,min:6,max:null,run:()=>{
    S.you.happy=clamp(S.you.happy+4,0,100);
    addLog('🌳','Древний лес прошептал твоё имя на языке старше слов. Ты долго стоял'+(S.you.gender==='f'?'а':'')+', слушая.');
  }},
  {id:'pub',icon:'🍺',w:6,min:18,max:null,run:()=>{
    S.you.money-=Math.min(S.you.money,S.you.country.gdp*0.02); S.you.happy=clamp(S.you.happy+5,0,100);
    addLog('🍺','В «Зелёном Драконе» бармен налил за счёт заведения. Пел весь квартал.');
  }},
  {id:'darkWhisper',icon:'🌑',w:3,min:12,max:null,run:()=>{
    setEvent('🌑','Ночью ты услышал тёмный шёпот из-под пола. Он знает твоё имя и обещает силу.',[
      {t:'Прислушаться', fx:()=>{
        S.you.smarts=clamp(S.you.smarts+10,0,100); S.you.happy=clamp(S.you.happy-12,0,100);
        addLog('🌑','Ты слушал'+(S.you.gender==='f'?'ась':'')+' до рассвета. Знание стало темнее и глубже — и что-то забрало у тебя покой.');
        if(chance(0.02)){ die('тёмные силы'); }
      }},
      {t:'Зажечь свечу', fx:()=>{ S.you.happy=clamp(S.you.happy+3,0,100); addLog('🕯️','Ты зажёг'+(S.you.gender==='f'?'а':'')+' свечу. Шёпот стих. Свет сильнее.'); }}
    ]);
  }},
  {id:'swordTutor',icon:'⚔️',w:4,min:14,max:null,run:()=>{
    S.you.health=clamp(S.you.health+4,0,100); S.you.looks=clamp(S.you.looks+2,0,100);
    addLog('⚔️','Старый наёмник учит тебя фехтованию за кружку эля. Плечи окрепли, осанка стала королевской.');
  }},
  {id:'caravan',icon:'🐪',w:5,min:18,max:null,cond:s=>!s.you.job,run:()=>{
    setEvent('🐪','Торговый караван зовёт охранником в дальний путь: жалование '+fmtM(S.you.country.gdp*0.6)+'.',[
      {t:'Пойти в путь', fx:()=>{
        S.you.money+=S.you.country.gdp*0.6;
        if(chance(0.08)){ S.you.health=clamp(S.you.health-15,0,100); addLog('🐺','В пути на обоз напали волки. Отбились, но не без потерь. Оплата получена.'); }
        else addLog('🐪','Караван вернулся целым: новые земли, новые песни, '+fmtM(S.you.country.gdp*0.6)+' в кошеле.');
      }},
      {t:'Отказаться', fx:()=>addLog('🚪','Ты остался'+(S.you.gender==='f'?'а':'')+' дома. Караван ушёл без тебя в закат.')}
    ]);
  }},
  {id:'kingFestival',icon:'👑',w:3,min:5,max:null,run:()=>{
    S.you.happy=clamp(S.you.happy+6,0,100);
    addLog('👑','Королевский глашатай объявил праздник по всей стране! Бесплатный эль и фейерверки от Гильдии Волшебников.');
  }}
];

// ---------- Семья: взаимодействия ----------
function findRel(i){ return S.family[i]; }

// ---------- Партнёр ----------
function partnerAgeBase(){ return clamp(S.age+ri(-8,8),16,90); }

// ---------- UI: ящик действий ----------
let drawerTab=null;
function openDrawer(tab){
  if(!S.alive||S.pending) return;
  drawerTab=tab;
  document.getElementById('drawer').style.display='flex';
  renderDrawer();
}
function closeDrawer(){
  document.getElementById('drawer').style.display='none';
  drawerTab=null;
}
function renderDrawer(){
  const body=document.getElementById('drawerBody');
  document.querySelectorAll('#drawerTabs .dtab').forEach(b=>b.classList.toggle('on',b.dataset.tab===drawerTab));
  if(drawerTab==='family') body.innerHTML=tabFamily();
  else if(drawerTab==='love') body.innerHTML=tabLove();
  else if(drawerTab==='career') body.innerHTML=tabCareer();
  else if(drawerTab==='edu') body.innerHTML=tabEdu();
  else if(drawerTab==='assets') body.innerHTML=tabAssets();
  else if(drawerTab==='life') body.innerHTML=tabLife();
  else body.innerHTML='';
}
const btn=(label,fn,dis)=>'<button class="btn" '+(dis?'disabled':'')+' onclick="'+fn+'">'+label+'</button>';

function tabFamily(){
  let h='<h3>Семья</h3>';
  const alive=S.family.map((p,i)=>({p,i})).filter(x=>x.p.alive);
  if(!alive.length) h+='<p class="dim">Родных больше нет в мире живых…</p>';
  alive.forEach(({p,i})=>{
    const who = p.rel==='mom'?'👩 мама':p.rel==='dad'?'👨 папа':(p.rel==='sib'?(p.gender==='f'?'👩‍🦱 сестра':'🧑 брат'):(p.rel==='gm'?'👵 бабушка':'👴 дедушка'));
    h+='<div class="row"><div class="rmain"><b>'+who+' '+p.name+'</b> · '+p.age+' '+ageWord(p.age)+
       '<div class="relbar"><div class="relfill" style="width:'+p.relv+'%"></div></div></div>'+
       btn('👋 Поговорить','GAME.relTime('+i+')')+
       btn('🎁 Подарок ('+fmtM(S.you.country.gdp*0.05)+')','GAME.relGift('+i+')',S.you.money<S.you.country.gdp*0.05)+
       '</div>';
  });
  const dead=S.family.filter(p=>!p.alive);
  if(dead.length){
    h+='<h3 class="mt">Помним ❤️</h3><p class="dim">'+
      dead.map(p=>(p.rel==='mom'?'мама ':p.rel==='dad'?'папа ':'')+p.name+' ✝ '+p.age+' л.').join(' · ')+'</p>';
  }
  return h;
}
function tabLove(){
  const y=S.you;
  let h='<h3>Сердечные дела</h3>';
  if(S.partner){
    const p=S.partner;
    h+='<div class="row partner"><div class="rmain"><b>'+(p.gender==='f'?'👩':'👨')+' '+p.name+'</b> · '+p.age+' '+ageWord(p.age)+
      (p.married?' · 💍 в браке':' · возлюбленн'+(p.gender==='f'?'ая':'ый'))+
      '<div class="relbar"><div class="relfill" style="width:'+p.love+'%"></div></div></div></div>';
    h+=btn('🌙 Свидание ('+fmtM(y.country.gdp*0.03)+')','GAME.pDate()',y.money<y.country.gdp*0.03);
    h+=btn('🎁 Подарок ('+fmtM(y.country.gdp*0.05)+')','GAME.pGift()',y.money<y.country.gdp*0.05);
    if(!p.married && S.age>=16 && p.love>=55) h+=btn('💍 Предложить брак','GAME.pPropose()');
    if(p.married) h+=btn('👶 Завести ребёнка','GAME.pChild()',S.children.filter(c=>c.alive).length>=6);
    if(p.married) h+=btn('💔 Развестись','GAME.pDivorce()');
    else h+=btn('🚪 Расстаться','GAME.pBreakup()');
  } else {
    if(S.age<14) h+='<p class="dim">Слишком юный для сердечных дел. Пока — учебники и мётлы.</p>';
    else {
      h+='<p class="dim">Твоё сердце свободно. Поиски — раз в год.</p>';
      h+=btn('❤️ Познакомиться с кем-то','GAME.findLove()',!!S.acts.love);
    }
  }
  return h;
}
function suitableJobs(){
  const y=S.you, c=y.country;
  return JOBS.filter(j=>{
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
function jobChance(j){
  const y=S.you, c=y.country;
  let p=0.45+(y.smarts-j.sm)/150+(y.degree&&y.degree!=='school'?0.1:0)-c.unemp/100*0.7;
  if(y.job) p-=0.1;
  return clamp(p,0.05,0.95);
}
function tabCareer(){
  const y=S.you, c=y.country;
  let h='<h3>Карьера</h3>';
  if(y.retired){
    h+='<p class="dim">Ты на пенсии: '+fmtM(y.pension)+' в год. Дни теперь длинные и тихие.</p>';
  } else if(y.job){
    h+='<div class="row"><div class="rmain"><b>'+y.job.j.t+'</b><br>Жалование: '+fmtM(curSal())+' в год · стаж '+y.job.years+' '+ageWord(y.job.years)+'</div></div>';
    h+=btn('💪 Работать усерднее','GAME.workHard()');
    h+=btn('💰 Просить повышение','GAME.askRaise()');
    h+=btn('🚪 Уволиться','GAME.quitJob()');
  } else {
    h+='<p class="dim">Ты без работы. Безработица в стране: '+Math.round(c.unemp)+'%.</p>';
    h+=btn('🔍 Искать работу','GAME.jobSearch()');
  }
  // Бизнес
  if(y.biz){
    const b=y.biz;
    h+='<h3 class="mt">Твоё дело</h3><div class="row"><div class="rmain"><b>'+b.t+'</b><br>Вложено: '+fmtM(b.inv)+(b.boost?' · гномья модернизация +5%':'')+'</div></div>';
    h+=btn('📥 Вложить '+fmtM(c.gdp*1),'GAME.bizInvest('+c.gdp+')',y.money<c.gdp);
    h+=btn('📤 Закрыть дело (продать за '+fmtM(b.inv*0.8)+')','GAME.bizSell()');
  } else if(S.age>=18){
    h+='<h3 class="mt">Открыть своё дело</h3>';
    BUSINESSES.forEach((b,i)=>{
      if(b.acad && !y.academy) return;
      const cost=b.cost*c.gdp;
      h+='<div class="row"><div class="rmain"><b>'+b.t+'</b><br>Взнос: '+fmtM(cost)+' · риск прогореть: '+Math.round(b.risk*100)+'%</div>'+
         btn('Открыть','GAME.bizOpen('+i+')',y.money<cost)+'</div>';
    });
  }
  return h;
}
function tabEdu(){
  const y=S.you, c=y.country;
  let h='<h3>Учёба</h3>';
  if(y.uni){
    h+='<p class="dim">Ты учишься на «'+facName(y.uni.fac)+'», год '+y.uniYear+' из 4.</p>';
    h+=btn('🚪 Бросить университет','GAME.uniDrop()');
  } else if(S.age>=18 && (!y.degree || y.degree==='school' || y.edu==='dropout')){
    const fcount=FACULTIES.filter(f=>!f.acad||y.academy);
    h+='<p class="dim">Поступление — раз в год. Грамотность в стране: '+Math.round(c.lit)+'%.</p>';
    fcount.forEach(f=>{
      const cost=c.gdp*(c.lit>85?0.2:0.5)*4;
      const free=c.lit>=90&&y.smarts>=80;
      const p=clamp(0.25+y.smarts/120+(c.lit-50)/200,0.05,0.95);
      h+='<div class="row"><div class="rmain"><b>'+f.t+'</b><br>'+(free?'бесплатно (по одарённости)':'плата за годы: '+fmtM(cost))+' · шанс поступления '+Math.round(p*100)+'%</div>'+
         btn('Поступать','GAME.uniApply("'+f.id+'")')+'</div>';
    });
  } else if(S.age>=6 && S.age<18){
    h+='<p class="dim">Ты учишься в школе. Учитесь хорошо — пригодится.</p>';
  } else {
    h+='<p class="dim">Университетские годы позади (или путь выбран иной).</p>';
  }
  if(y.academy) h+='<p class="dim mt">🎓 Академия Чародейства: ты владеешь основами волшебства. Открыты магические профессии.</p>';
  return h;
}
function tabAssets(){
  const y=S.you, c=y.country;
  let h='<h3>Имущество</h3><p class="dim">В кошеле: '+fmtM(y.money)+'</p>';
  if(y.house) h+=btn('💰 Продать дом ('+fmtM(y.house)+')','GAME.sellHouse()');
  else h+=btn('🏠 Купить дом ('+fmtM(c.gdp*8)+')','GAME.buyHouse()',y.money<c.gdp*8);
  if(!y.estate) h+=btn('🏰 Купить поместье ('+fmtM(c.gdp*20)+')','GAME.buyEstate()',y.money<c.gdp*20);
  else h+='<p class="dim">🏰 Поместье твоё: сады, река и гордые флаги на башнях.</p>';
  return h;
}
function tabLife(){
  const y=S.you, c=y.country;
  let h='<h3>Досуг и здоровье</h3>';
  h+=btn('💪 Тренировка (здоровье +4)','GAME.act("workout")',!!S.acts.workout);
  h+=btn('🧘 Медитация (счастье +4)','GAME.act("meditate")',!!S.acts.meditate);
  h+=btn('📚 Читать книги (ум +3)','GAME.act("read")',!!S.acts.read);
  h+=btn('💈 Салон (внешность +3, '+fmtM(c.gdp*0.02)+')','GAME.act("salon")',!!S.acts.salon||y.money<c.gdp*0.02);
  h+=btn('🎰 Лотерея ('+fmtM(c.gdp*0.01)+')','GAME.act("lottery")',!!S.acts.lottery||y.money<c.gdp*0.01);
  if(S.age>=60 && !y.retired && (y.job||y.lastSal>0)) h+=btn('🧓 Выйти на пенсию','GAME.retireNow()');
  return h;
}

// ---------- Мостик действий ----------
const GAME = {
  ageUp:tick,
  evChoose(i){
    if(!S.pending) return;
    const o=S.pending.opts[i];
    S.pending=null;
    o.fx();
    renderAll();
  },
  openDrawer, closeDrawer,
  relTime(i){
    const p=findRel(i); if(!p||!p.alive) return;
    p.relv=clamp(p.relv+5,0,100); S.you.happy=clamp(S.you.happy+2,0,100);
    addLog('👋','Ты провёл'+(S.you.gender==='f'?'а':'')+' время с '+p.name+'. Стало теплее на душе.');
    renderAll();
  },
  relGift(i){
    const p=findRel(i); if(!p||!p.alive) return;
    const cost=S.you.country.gdp*0.05;
    if(S.you.money<cost) return;
    S.you.money-=cost; p.relv=clamp(p.relv+10,0,100); S.you.happy=clamp(S.you.happy+1,0,100);
    addLog('🎁','Ты подарил'+(S.you.gender==='f'?'а':'')+' '+p.name+' подарок за '+fmtM(cost)+'.');
    renderAll();
  },
  findLove(){
    if(S.acts.love||S.partner) return;
    S.acts.love=true;
    const y=S.you;
    const p=0.25+y.looks/150+y.happy/200;
    if(chance(p)){
      const gender=y.gender==='m'?'f':'m';
      const nm=randName(y.country.pool,gender);
      S.partner={name:nm.g,gender:gender,age:partnerAgeBase(),love:ri(55,80),married:false,h:ri(45,90)};
      addLog('💗','Ты познакомился'+(y.gender==='f'?'ась':'')+' с '+nm.g+'. Между вами вспыхнула искра!');
    } else {
      y.happy=clamp(y.happy-2,0,100);
      addLog('😐','Свидание вышло скомканным: не судьба. Может, в следующем году.');
    }
    renderAll();
  },
  pDate(){
    const p=S.partner; if(!p) return;
    const cost=S.you.country.gdp*0.03;
    if(S.you.money<cost) return;
    S.you.money-=cost; p.love=clamp(p.love+8,0,100); S.you.happy=clamp(S.you.happy+4,0,100);
    addLog('🌙','Свидание с '+p.name+': прогулка под фонарями, эль и смех.');
    renderAll();
  },
  pGift(){
    const p=S.partner; if(!p) return;
    const cost=S.you.country.gdp*0.05;
    if(S.you.money<cost) return;
    S.you.money-=cost; p.love=clamp(p.love+10,0,100);
    addLog('🎁','Подарок для '+p.name+' произвёл фурор.');
    renderAll();
  },
  pPropose(){
    const p=S.partner; if(!p||p.married) return;
    if(p.love<55) return;
    const cost=Math.min(S.you.money,S.you.country.gdp*0.5);
    if(chance(0.75+p.love/200)){
      S.you.money-=cost; p.married=true; S.you.happy=clamp(S.you.happy+15,0,100);
      addLog('💍','Свадьба! Вы обвенчались с '+p.name+' под звон колоколов и крики «Горько!». Траты: '+fmtM(cost)+'.');
    } else {
      p.love=clamp(p.love-10,0,100);
      addLog('💔','Ты предложил'+(S.you.gender==='f'?'ась':'')+' брак — и услышал'+(S.you.gender==='f'?'а':'')+' «пока рано». Неловко вышло.');
    }
    renderAll();
  },
  pChild(){
    const p=S.partner; if(!p||!p.married) return;
    if(S.children.filter(c=>c.alive).length>=6) return;
    const y=S.you;
    const motherAge = y.gender==='f'?S.age:p.age;
    const fert = y.country.fert*(motherAge>=40?0.4:1)*(y.health/100);
    if(chance(clamp(fert/10,0.05,0.4))){
      y.pregnant=(y.gender==='f')?'you':'partner';
      addLog('🤰','Ждите прибавления! Через год в доме зазвучит детский голос.');
    } else {
      addLog('🌙','Не вышло в этом году. Наставники говорят: бывает.');
    }
    renderAll();
  },
  pDivorce(){
    const p=S.partner; if(!p||!p.married) return;
    S.you.money*=0.6; S.you.happy=clamp(S.you.happy-15,0,100);
    addLog('📜','Развод с '+p.name+'. Половина имущества, много бумаг и печаль.');
    S.partner=null;
    renderAll();
  },
  pBreakup(){
    const p=S.partner; if(!p) return;
    S.you.happy=clamp(S.you.happy-8,0,100);
    addLog('💔','Вы разошлись с '+p.name+'. Тихо и по-взрослому.');
    S.partner=null;
    renderAll();
  },
  jobSearch(){
    if(S.acts.job) return;
    S.acts.job=true;
    drawerTab='career';
    renderDrawer();
    const list=suitableJobs();
    const body=document.getElementById('drawerBody');
    let h='<h3>Свободные места</h3><p class="dim">Места для тебя ('+S.you.country.n+', безработица '+Math.round(S.you.country.unemp)+'%). Один поиск в год.</p>';
    if(!list.length) h+='<p class="dim">Подходящих мест нет: учись, качай ум или жди подходящего возраста.</p>';
    list.forEach((j,i)=>{
      h+='<div class="row"><div class="rmain"><b>'+j.t+'</b><br>Жалование ~ '+fmtM(j.k*S.you.country.gdp)+' в год'+(j.risk?' · опасно!':'')+'</div>'+
         btn('Устроиться ('+Math.round(jobChance(j)*100)+'%)','GAME.applyJob('+JOBS.indexOf(j)+')')+'</div>';
    });
    h+=btn('← Назад','GAME.openDrawer("career")');
    body.innerHTML=h;
  },
  applyJob(ji){
    const j=JOBS[ji];
    if(chance(jobChance(j))){
      S.you.job={j:j,raises:0,years:0,part:S.age<18};
      addLog('💼','Ты принят'+(S.you.gender==='f'?'а':'')+' на службу: <b>'+j.t+'</b>. Жалование '+fmtM(j.k*S.you.country.gdp)+' в год.');
    } else {
      S.you.happy=clamp(S.you.happy-3,0,100);
      addLog('🚫','«'+j.t+'»? Мастерица сказала: приходи в следующий раз.');
    }
    renderDrawer();
    renderAll();
  },
  workHard(){
    if(!S.you.job) return;
    if(chance(0.12+S.you.smarts/600)){
      S.you.job.raises++;
      addLog('📈','За усердие тебя повысили! Жалование теперь '+fmtM(curSal())+'.');
    } else {
      S.you.health=clamp(S.you.health-2,0,100);
      addLog('😮‍💨','Ты вкалывал'+(S.you.gender==='f'?'а':'')+' сверх меры. Повышения нет, спина ноет.');
    }
    renderAll();
  },
  askRaise(){
    if(!S.you.job) return;
    if(chance(0.25+S.you.smarts/400)){
      S.you.job.raises+=0.5;
      addLog('💰','Мастер согласился на прибавку: теперь '+fmtM(curSal())+'.');
    } else {
      S.you.happy=clamp(S.you.happy-3,0,100);
      addLog('🙅','«И так много платим», — отрезал'+(S.you.gender==='f'?'а':'')+' мастер.');
    }
    renderAll();
  },
  quitJob(){
    if(!S.you.job) return;
    S.you.lastSal=curSal();
    S.you.job=null;
    S.you.happy=clamp(S.you.happy-4,0,100);
    addLog('🚪','Ты уволил'+(S.you.gender==='f'?'ась':'ся')+'. Свобода пахнет утренним хлебом и лёгкой тревогой.');
    renderAll();
  },
  bizOpen(bi){
    const b=BUSINESSES[bi];
    const cost=b.cost*S.you.country.gdp;
    if(S.you.money<cost||S.you.biz) return;
    S.you.money-=cost;
    S.you.biz={t:b.t,inv:cost,risk:b.risk};
    addLog('🏪','Ты открыл'+(S.you.gender==='f'?'а':'')+' дело: <b>'+b.t+'</b>! Вложено '+fmtM(cost)+'.');
    renderDrawer(); renderAll();
  },
  bizInvest(amount){
    const y=S.you;
    if(!y.biz||y.money<amount) return;
    y.money-=amount; y.biz.inv+=amount;
    addLog('📥','Ты вложил'+(y.gender==='f'?'а':'')+' ещё '+fmtM(amount)+' в «'+y.biz.t+'».');
    renderDrawer(); renderAll();
  },
  bizSell(){
    const y=S.you; if(!y.biz) return;
    const gain=y.biz.inv*0.8;
    y.money+=gain;
    addLog('📤','Ты продал'+(y.gender==='f'?'а':'')+' «'+y.biz.t+'» за '+fmtM(gain)+'.');
    y.biz=null;
    renderDrawer(); renderAll();
  },
  uniApply(fid){
    const y=S.you;
    if(y.uni) return;
    const f=FACULTIES.find(x=>x.id===fid);
    const p=clamp(0.25+y.smarts/120+(y.country.lit-50)/200,0.05,0.95);
    if(chance(p)){
      const free=y.country.lit>=90&&y.smarts>=80;
      if(!free) y.money-=y.country.gdp*(y.country.lit>85?0.2:0.5)*4;
      y.uni={fac:f.id}; y.uniYear=0;
      addLog('🎓','Ты поступил'+(y.gender==='f'?'а':'')+' в университет на «'+f.t+'»'+(free?' — по королевской стипендии':'')+'.');
    } else {
      y.happy=clamp(y.happy-4,0,100);
      addLog('🚫','Приёмная комиссия покачала головами: пока не хватает знаний.');
    }
    renderDrawer(); renderAll();
  },
  uniDrop(){
    const y=S.you; if(!y.uni) return;
    y.uni=null; y.happy=clamp(y.happy-6,0,100);
    addLog('🚪','Ты покинул'+(y.gender==='f'?'а':'')+' университет. Книги будут скучать.');
    renderDrawer(); renderAll();
  },
  buyHouse(){
    const y=S.you;
    const cost=y.country.gdp*(6+ri(0,4));
    if(y.money<cost||y.house) return;
    y.money-=cost; y.house=cost; y.happy=clamp(y.happy+10,0,100);
    addLog('🏠','Ты купил'+(y.gender==='f'?'а':'')+' дом за '+fmtM(cost)+'! Порог освящён, кот заведён.');
    renderDrawer(); renderAll();
  },
  sellHouse(){
    const y=S.you; if(!y.house) return;
    y.money+=y.house; addLog('💰','Дом продан за '+fmtM(y.house)+'.');
    y.house=null; y.happy=clamp(y.happy-5,0,100);
    renderDrawer(); renderAll();
  },
  buyEstate(){
    const y=S.you;
    const cost=y.country.gdp*20;
    if(y.money<cost||y.estate) return;
    y.money-=cost; y.estate=true; y.happy=clamp(y.happy+15,0,100); y.looks=clamp(y.looks+3,0,100);
    addLog('🏰','Ты купил'+(y.gender==='f'?'а':'')+' поместье с садами и башнями за '+fmtM(cost)+'. Глашатай объявил об этом трижды.');
    renderDrawer(); renderAll();
  },
  act(kind){
    const y=S.you, c=y.country;
    if(S.acts[kind]) return;
    if(kind==='workout'){ S.acts.workout=true; y.health=clamp(y.health+4,0,100); addLog('💪','Ты тренировался'+(y.gender==='f'?'ась':'')+' на рассвете. Мышцы аплодируют.'); }
    if(kind==='meditate'){ S.acts.meditate=true; y.happy=clamp(y.happy+4,0,100); addLog('🧘','Медитация: мысли затихли, как вода в колодце.'); }
    if(kind==='read'){ S.acts.read=true; y.smarts=clamp(y.smarts+3,0,100); addLog('📚','Чтение при свечах: ум стал острее.'); }
    if(kind==='salon'){ S.acts.salon=true; y.money-=c.gdp*0.02; y.looks=clamp(y.looks+3,0,100); addLog('💈','Мастер салона привёл тебя в вид «старшей линии рода».'); }
    if(kind==='lottery'){
      S.acts.lottery=true; y.money-=c.gdp*0.01;
      if(chance(0.01)){ const w=c.gdp*3; y.money+=w; y.happy=clamp(y.happy+12,0,100); addLog('🎰','ДЖЕКПОТ! Лотерейный билет принёс '+fmtM(w)+'!'); }
      else addLog('🎰','Билет оказался пустым. В следующий раз фортуна… может быть.');
    }
    renderAll();
  },
  retireNow(){ retire(); renderDrawer(); renderAll(); },
  rebirth(){
    document.getElementById('deathOverlay').style.display='none';
    newLife();
  }
};
window.GAME=GAME;

// Локализация одной опечатки выше: "В-corridors" → корректная фраза
function birthChild(){
  const y=S.you, c=y.country;
  const gender=chance(0.5)?'m':'f';
  const nm=randName(c.pool,gender);
  S.children.push({name:nm.g,gender:gender,age:0,alive:true,smarts:ri(25,80),relv:ri(70,100)});
  if(y.pregnant==='you'){
    y.health=clamp(y.health-5,0,100);
    addLog('👶', gender==='f' ? 'Ты родила дочь — <b>'+nm.full+'</b>! Дом наполнился новым смыслом.' : 'Ты родил сына — <b>'+nm.full+'</b>! Дом наполнился новым смыслом.');
  } else {
    addLog('👶', gender==='f' ? 'Родилась ваша дочь — <b>'+nm.full+'</b>! Поздравления от всей улицы.' : 'Родился ваш сын — <b>'+nm.full+'</b>! Поздравления от всей улицы.');
  }
  y.pregnant=null;
  y.happy=clamp(y.happy+12,0,100);
}

// ---------- Запуск ----------
window.addEventListener('DOMContentLoaded',()=>{
  newLife();
});
