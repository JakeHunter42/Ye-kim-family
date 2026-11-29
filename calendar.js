// Family calendar, using the existing protected extra_items Firestore collection.
// Google Calendar is not required. Calendar events never enter the checklist UI.
import {initializeApp,getApp,getApps} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import {getAuth,onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import {getFirestore,collection,onSnapshot,addDoc,updateDoc,deleteDoc,doc,serverTimestamp} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';

const $=id=>document.getElementById(id);
// ES modules can execute in a different order; initialize the shared app if needed.
const firebaseConfig={
 apiKey:'AIzaSyBwRRz10GHy5qgsveVqiclMC8-tlo3KiqQ',
 authDomain:'ye-kim-family.firebaseapp.com',
 projectId:'ye-kim-family',
 storageBucket:'ye-kim-family.firebasestorage.app',
 messagingSenderId:'746429730941',
 appId:'1:746429730941:web:8ed507c003bd43db65e114'
};
const app=getApps().length?getApp():initializeApp(firebaseConfig);
const auth=getAuth(app),db=getFirestore(app);
const eventsRef=collection(db,'family_shared','main','extra_items');
const owners={hae:{name:'해찬',color:'#df91a7'},mom:{name:'규연',color:'#a68ac7'},jun:{name:'준휘',color:'#7da3d6'},family:{name:'가족',color:'#73b79a'}};
const fmt=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const now=new Date();
const state={user:null,events:[],year:now.getFullYear(),month:now.getMonth(),selected:fmt(now),editing:null,busy:false,stop:null,filter:'all'};
const validDay=v=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(v||''))return false;const date=new Date(v+'T12:00:00');return !isNaN(date.getTime())&&fmt(date)===v};
const validTime=v=>/^([01]\d|2[0-3]):[0-5]\d$/.test(v||'');
const form=$('familyCalendarForm');
const color=owner=>owners[owner]?.color||owners.family.color;
const label=owner=>owners[owner]?.name||'가족';
const participantInputs=()=>[...form.querySelectorAll('input[name="familyCalendarParticipant"]')];
const eventOwners=e=>Array.isArray(e.owners)&&e.owners.length? [...new Set(e.owners.filter(k=>owners[k]))] : [owners[e.owner]?e.owner:'family'];
function chooseOwners(list){
 const selected=new Set(list);
 participantInputs().forEach(input=>{input.checked=selected.has(input.value)});
}
function selectedOwners(){return participantInputs().filter(input=>input.checked).map(input=>input.value)}
function syncFamilyChoice(changed){
 const inputs=participantInputs(),family=inputs.find(input=>input.value==='family');
 if(changed.value==='family'&&changed.checked)inputs.forEach(input=>{if(input!==family)input.checked=false});
 else if(changed.value!=='family'&&changed.checked)family.checked=false;
}
participantInputs().forEach(input=>input.addEventListener('change',()=>syncFamilyChoice(input)));
function showStatus(value,error=false){const node=$('familyCalendarStatus');node.textContent=value;node.classList.toggle('error',error)}
function error(err){console.error('Family calendar:',err);showStatus((err?.code==='permission-denied'?'가족 캘린더 접근 권한을 확인해 주세요.':err?.message||'일정 저장에 실패했어요.'),true)}
function setBusy(b){state.busy=b;form.querySelector('button[type=submit]').disabled=b}
function setEditor(open){
 $('familyCalendarEditor').classList.toggle('hidden',!open);
 $('familyCalendarOpen').classList.toggle('hidden',open||!state.user);
 if(open)$('familyCalendarTitle').focus();
}
function setTimesVisible(){
 const all=$('familyCalendarAllDay').checked;
 $('familyCalendarTimes').classList.toggle('hidden',all);
}
function beginAdd(){
 if(!state.user){showStatus('먼저 로그인해 주세요.',true);return}
 state.editing=null;form.reset();$('familyCalendarDate').value=state.selected;$('familyCalendarEndDate').value=state.selected;chooseOwners(['family']);$('familyCalendarAllDay').checked=false;
 $('familyCalendarEditorHeading').textContent='새 일정 등록';setTimesVisible();setEditor(true);
}
function beginEdit(id){
 const event=state.events.find(e=>e.id===id);if(!event||!state.user)return;
 state.editing=id;form.reset();
 $('familyCalendarTitle').value=event.title||'';
 $('familyCalendarDate').value=event.date;
 $('familyCalendarEndDate').value=event.endDate||event.date;
 chooseOwners(eventOwners(event));
 $('familyCalendarAllDay').checked=!!event.allDay;
 $('familyCalendarStart').value=event.startTime||'';
 $('familyCalendarEnd').value=event.endTime||'';
 $('familyCalendarNote').value=event.note||'';
 $('familyCalendarEditorHeading').textContent='일정 수정';setTimesVisible();setEditor(true);
}
function selectDate(day){
 state.selected=day;const d=new Date(day+'T12:00:00');state.year=d.getFullYear();state.month=d.getMonth();render();
}
function moveMonth(diff){
 const next=new Date(state.year,state.month+diff,1);
 state.year=next.getFullYear();state.month=next.getMonth();
 const today=new Date(),todayIsMonth=today.getFullYear()===state.year&&today.getMonth()===state.month;
 state.selected=fmt(new Date(state.year,state.month,todayIsMonth?today.getDate():1));
 setEditor(false);render();
}
function matchesFilter(event){
 if(state.filter==='all')return true;
 const members=eventOwners(event);
 return members.includes(state.filter)||members.includes('family');
}
function eventsFor(day){return state.events.filter(e=>e.date<=day&&(e.endDate||e.date)>=day&&matchesFilter(e)).sort((a,b)=>{
 const ta=a.allDay?'':a.startTime||'99:99',tb=b.allDay?'':b.startTime||'99:99';
 return ta.localeCompare(tb)||String(a.title).localeCompare(String(b.title));
})}
function drawGrid(){
 const grid=$('familyCalendarGrid');grid.replaceChildren();
 const days=['일','월','화','수','목','금','토'];days.forEach((name,i)=>{
  const span=document.createElement('div');span.className='family-cal-weekday'+(i===0?' sunday':'');span.textContent=name;grid.append(span);
 });
 const first=new Date(state.year,state.month,1).getDay(),length=new Date(state.year,state.month+1,0).getDate();
 const today=fmt(new Date());
 for(let k=0;k<first;k++){const empty=document.createElement('span');empty.className='family-cal-blank';grid.append(empty)}
 for(let d=1;d<=length;d++){
  const day=fmt(new Date(state.year,state.month,d)),items=eventsFor(day);
  const b=document.createElement('button');b.type='button';b.className='family-cal-day'+(items.length?' has-events':'')+(state.selected===day?' selected':'')+(day===today?' today':'');
  b.setAttribute('aria-label',day+' 일정 '+items.length+'개');
  b.setAttribute('aria-pressed',String(state.selected===day));
  const num=document.createElement('span');num.className='family-cal-daynum';num.textContent=String(d);b.append(num);
  if(items.length){
   const eventColors=[...new Set(items.flatMap(eventOwners).map(color))];
   b.style.setProperty('--family-cal-highlight',eventColors[0]||'#987bc0');
  }
  const dots=document.createElement('span');dots.className='family-cal-dots';
  const types=[...new Set(items.flatMap(eventOwners))];
  types.slice(0,4).forEach(owner=>{const dot=document.createElement('span');dot.style.background=color(owner);dot.className='family-cal-dot';dots.append(dot)});
  b.append(dots);b.addEventListener('click',()=>selectDate(day));grid.append(b);
 }
 $('familyCalendarMonth').textContent=state.year+'년 '+(state.month+1)+'월';
}
function renderDay(){
 const list=$('familyCalendarEvents');list.replaceChildren();
 const date=new Date(state.selected+'T12:00:00');
 $('familyCalendarSelected').textContent=(date.getMonth()+1)+'월 '+date.getDate()+'일 ('+['일','월','화','수','목','금','토'][date.getDay()]+')';
 if(!state.user){list.innerHTML='<p class="empty">🔐 로그인하면 가족 일정이 표시돼요.</p>';return}
 const items=eventsFor(state.selected);
 if(!items.length){list.innerHTML='<p class="empty">이 날짜에 등록된 일정이 없어요.</p>';return}
 for(const event of items){
  const row=document.createElement('article');row.className='family-cal-event';row.style.setProperty('--family-cal-accent',color(eventOwners(event)[0]));
  const main=document.createElement('div');main.className='family-cal-event-main';
  const title=document.createElement('strong');title.textContent=event.title;
  const meta=document.createElement('div');meta.className='family-cal-event-meta';
  const duration=event.endDate&&event.endDate!==event.date?event.date+' ~ '+event.endDate+' · ':'';
  meta.textContent=duration+(event.allDay?'종일':event.startTime?(event.startTime+(event.endTime?' ~ '+event.endTime:'')):'시간 미지정')+' · '+eventOwners(event).map(label).join(' · ');
  main.append(title,meta);
  if(event.note){const note=document.createElement('p');note.className='family-cal-event-note';note.textContent=event.note;main.append(note)}
  const actions=document.createElement('div');actions.className='family-cal-event-actions';
  for(const [name,action] of [['수정',()=>beginEdit(event.id)],['삭제',async()=>{
    if(!window.confirm('이 일정을 삭제할까요?'))return;
    try{await deleteDoc(doc(eventsRef,event.id));showStatus('일정을 삭제했어요.');if(state.editing===event.id)setEditor(false)}catch(e){error(e)}
  }]]){
   const b=document.createElement('button');b.type='button';b.className='mini';b.textContent=name;b.addEventListener('click',action);actions.append(b);
  }
  row.append(main,actions);list.append(row);
 }
}
function renderPreview(){
 const preview=$('familyCalendarPreview'),today=fmt(new Date());
 if(!state.user){preview.textContent='로그인 후 가족 일정을 확인해 주세요.';return}
 const todayCount=eventsFor(today).length;
 const after=new Date();after.setDate(after.getDate()+1);
 const tomorrowCount=eventsFor(fmt(after)).length;
 preview.textContent='오늘 '+todayCount+'개 · 내일 '+tomorrowCount+'개 · 날짜를 눌러 일정 확인';
}
function render(){
 for(const b of document.querySelectorAll('#familyCalendarFilters [data-cal-filter]')){
  const active=b.dataset.calFilter===state.filter;
  b.classList.toggle('active',active);
  b.setAttribute('aria-pressed',String(active));
 }
 drawGrid();renderDay();renderPreview();
 $('familyCalendarOpen').classList.toggle('hidden',!state.user||!$('familyCalendarEditor').classList.contains('hidden'));
}
$('familyCalendarFilters').addEventListener('click',event=>{
 const b=event.target.closest('[data-cal-filter]');
 if(!b)return;
 const filter=b.dataset.calFilter;
 if(!['all','hae','mom','jun'].includes(filter))return;
 state.filter=filter;render();
});
$('familyCalendarPrev').addEventListener('click',()=>moveMonth(-1));
$('familyCalendarNext').addEventListener('click',()=>moveMonth(1));
$('familyCalendarToday').addEventListener('click',()=>selectDate(fmt(new Date())));
$('familyCalendarOpen').addEventListener('click',beginAdd);
$('familyCalendarCancel').addEventListener('click',()=>{state.editing=null;setEditor(false)});
$('familyCalendarAllDay').addEventListener('change',setTimesVisible);
form.addEventListener('submit',async e=>{
 e.preventDefault();if(!state.user||state.busy)return;
 const title=$('familyCalendarTitle').value.trim().slice(0,100);
 const date=$('familyCalendarDate').value,endDate=$('familyCalendarEndDate').value,selected=selectedOwners(),allDay=$('familyCalendarAllDay').checked;
 const startTime=allDay?'':$('familyCalendarStart').value,endTime=allDay?'':$('familyCalendarEnd').value;
 const note=$('familyCalendarNote').value.trim().slice(0,800);
 if(!title||!validDay(date)||!validDay(endDate)||endDate<date){showStatus('제목과 시작일·종료일을 확인해 주세요. 종료일은 시작일 이후여야 해요.',true);return}
 if(!selected.length){showStatus('일정 구성원을 한 명 이상 선택해 주세요.',true);return}
 if(!allDay&&((startTime&&!validTime(startTime))||(endTime&&!validTime(endTime))||(endTime&&!startTime)||(date===endDate&&startTime&&endTime&&endTime<startTime))){
  showStatus('시간을 확인해 주세요. 종료 시간은 시작 시간 이후여야 해요.',true);return
 }
 setBusy(true);
 const value={sectionId:'family-calendar',type:'calendar_event',title,date,endDate,owners:selected,owner:selected.length===1?selected[0]:'family',allDay,startTime,endTime,note,updatedAt:serverTimestamp()};
 try{
  if(state.editing){await updateDoc(doc(eventsRef,state.editing),value);showStatus('일정을 수정했어요.')}
  else{await addDoc(eventsRef,{...value,createdAt:serverTimestamp(),createdBy:state.user.uid});showStatus('새 일정을 등록했어요.')}
  state.editing=null;setEditor(false);selectDate(date);
 }catch(e){error(e)}finally{setBusy(false)}
});
onAuthStateChanged(auth,user=>{
 if(state.stop){state.stop();state.stop=null}
 state.user=user;state.events=[];state.editing=null;setEditor(false);showStatus('');
 render();
 if(!user)return;
 state.stop=onSnapshot(eventsRef,snap=>{
  state.events=snap.docs.filter(d=>d.data().sectionId==='family-calendar'&&d.data().type==='calendar_event').map(d=>({id:d.id,...d.data()})).filter(e=>validDay(e.date));
  render();
 },error);
});
render();
