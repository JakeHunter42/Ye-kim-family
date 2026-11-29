// Family-only daycare document intake and review. No AI secret belongs in this public file.
import {getApps,getApp} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import {getAuth,onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import {getFirestore,collection,doc,setDoc,onSnapshot,serverTimestamp} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';
import {getStorage,ref as storageRef,uploadBytes,getBlob} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-storage.js';
import {getFunctions,httpsCallable} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-functions.js';

const app=getApps().length?getApp():null;
if(!app)throw Error('가족 Firebase 초기화를 찾지 못했습니다.');
const auth=getAuth(app),db=getFirestore(app),storage=getStorage(app);
const docsCollection=collection(db,'family_shared','main','daycare_documents');
const mealsCollection=collection(db,'family_shared','main','daycare_meals');
const $=id=>document.getElementById(id);
const today=new Date();
const defaultMonth=[today.getFullYear(),String(today.getMonth()+1).padStart(2,'0')].join('-');
const state={user:null,docs:[],approved:{},draft:null,documentId:null,month:defaultMonth,stop:[],busy:false};
const cats={m:'육류',t:'두부·달걀',f:'생선',s:'기타 수산물',o:'기타·미확인'};
const allowedMime={'image/jpeg':'jpg','image/png':'png','application/pdf':'pdf'};
const limit=6*1024*1024;
function safeText(v){return String(v??'').trim()}
function validMonth(m){return /^20\d\d-(0[1-9]|1[0-2])$/.test(m)}
function validDate(d,m){if(!/^\d{4}-\d\d-\d\d$/.test(d)||!d.startsWith(m+'-'))return false;const x=new Date(d+'T12:00:00');return !isNaN(x)&&[x.getFullYear(),String(x.getMonth()+1).padStart(2,'0'),String(x.getDate()).padStart(2,'0')].join('-')===d}
function setStatus(text,error=false){const el=$('daycareStatus');el.textContent=text;el.style.color=error?'#b74461':'#786884'}
function setBusy(b){state.busy=b;for(const id of ['daycareUpload','daycareManual','daycareSave']){const e=$(id);if(e)e.disabled=b}}
function raise(err){console.error(err);setStatus('오류: '+(err?.message||String(err)),true)}
function normalizeRow(x,month){
 const date=safeText(x?.date);
 if(!validDate(date,month))return null;
 const mainDish=safeText(x?.mainDish).slice(0,120);
 const lunch=safeText(x?.lunch).slice(0,500);
 const protein=safeText(x?.protein).slice(0,80);
 const category=Object.hasOwn(cats,x?.category)?x.category:'o';
 return {date,mainDish,lunch,protein,category};
}
function makeEmptyMonth(month){
 const [y,m]=month.split('-').map(Number),n=new Date(y,m,0).getDate(),days=[];
 for(let d=1;d<=n;d++){const date=month+'-'+String(d).padStart(2,'0');const w=new Date(y,m-1,d).getDay();if(w>0&&w<6)days.push({date,mainDish:'',lunch:'',protein:'',category:'o'})}
 return days;
}
function renderDocuments(){
 const el=$('daycareDocuments');el.replaceChildren();
 if(!state.user){el.textContent='🔐 로그인하면 가족 자료를 확인할 수 있어요.';return}
 if(!state.docs.length){el.textContent='업로드한 자료가 아직 없어요.';return}
 for(const item of [...state.docs].sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0)).slice(0,12)){
  const line=document.createElement('div');line.className='daycare-history-item';
  const info=document.createElement('span');info.textContent=(item.month||'기간 미지정')+' · '+(item.fileName||'식단표')+' · '+({review:'검토 대기',uploaded:'업로드됨',approved:'반영 완료',failed:'분석 실패'}[item.status]||item.status||'저장됨');
  line.append(info);
  const b=document.createElement('button');b.className='softbtn';b.type='button';b.textContent='검토';
  b.addEventListener('click',()=>{state.documentId=item.id;state.month=item.month||defaultMonth;$('daycareMonth').value=state.month;const rows=Array.isArray(item.draftDays)?item.draftDays:makeEmptyMonth(state.month);state.draft=rows.map(x=>({...x}));renderReview()});
  line.append(b);
  if(item.storagePath){
   const download=document.createElement('button');download.className='softbtn';download.type='button';download.textContent='원본';
   download.addEventListener('click',async()=>{
    if(!state.user)return;
    download.disabled=true;
    try{
     const blob=await getBlob(storageRef(storage,item.storagePath),6*1024*1024);
     const url=URL.createObjectURL(blob),anchor=document.createElement('a');
     anchor.href=url;anchor.download=item.fileName||'식단표';anchor.click();
     setTimeout(()=>URL.revokeObjectURL(url),60000);
    }catch(e){raise(e)}finally{download.disabled=false}
   });
   line.append(download);
  }
  el.append(line);
 }
}
function renderReview(){
 const el=$('daycareReviewRows');el.replaceChildren();
 $('daycareReview').classList.toggle('hidden',!state.draft);
 if(!state.draft)return;
 $('daycareReviewTitle').textContent=state.month+' 점심 메뉴 확인';
 for(const row of state.draft){
  const div=document.createElement('div');div.className='daycare-edit-row';
  const day=document.createElement('strong');day.textContent=row.date.slice(5).replace('-','/')+' ('+['일','월','화','수','목','금','토'][new Date(row.date+'T12:00:00').getDay()]+')';
  div.append(day);
  for(const [key,title] of [['mainDish','주찬'],['protein','단백질 식품'],['lunch','전체 점심 메뉴']]){
   const label=document.createElement('label');label.textContent=title;
   const input=document.createElement('input');input.value=row[key]||'';input.placeholder=key==='mainDish'?'예: 소불고기':key==='protein'?'예: 쇠고기':'밥, 국, 주찬, 반찬 등';input.maxLength=key==='lunch'?500:120;
   input.addEventListener('input',()=>{row[key]=input.value});label.append(input);div.append(label);
  }
  const label=document.createElement('label');label.textContent='주찬 분류';
  const select=document.createElement('select');
  for(const [value,name] of Object.entries(cats)){const opt=document.createElement('option');opt.value=value;opt.textContent=name;select.append(opt)}
  select.value=row.category||'o';select.addEventListener('change',()=>row.category=select.value);label.append(select);div.append(label);
  el.append(div);
 }
}
function monthData(month,items){
 return {month,days:items.filter(x=>x.mainDish||x.lunch).map(x=>normalizeRow(x,month)).filter(Boolean),approvedAt:serverTimestamp(),approvedBy:state.user.uid};
}
async function approve(){
 if(!state.user||state.busy||!state.draft)return;
 const month=state.month,rows=state.draft.map(x=>normalizeRow(x,month)).filter(Boolean).filter(x=>x.mainDish||x.lunch);
 if(!rows.length){setStatus('주찬 또는 점심 메뉴를 한 건 이상 입력해 주세요.',true);return}
 const dates=rows.map(x=>x.date);if(new Set(dates).size!==dates.length){setStatus('동일한 날짜가 중복되어 있어요.',true);return}
 if(!window.confirm(month+'의 '+rows.length+'일 식단을 가족 Meal Prep에 반영할까요? 기존 같은 달 자료가 있다면 교체됩니다.'))return;
 setBusy(true);
 try{
  await setDoc(doc(mealsCollection,month),monthData(month,rows));
  if(state.documentId)await setDoc(doc(docsCollection,state.documentId),{status:'approved',draftDays:rows,reviewedAt:serverTimestamp()},{merge:true});
  setStatus(month+' 식단 '+rows.length+'일을 반영했어요.');
  state.draft=null;state.documentId=null;renderReview();
 }catch(e){raise(e)}finally{setBusy(false)}
}
async function upload(){
 if(!state.user||state.busy){setStatus('먼저 로그인해 주세요.',true);return}
 const file=$('daycareFile').files?.[0],month=$('daycareMonth').value;
 if(!validMonth(month)){setStatus('대상 월을 선택해 주세요.',true);return}
 if(!file){setStatus('식단표 이미지 또는 PDF를 먼저 선택해 주세요.',true);return}
 if(!allowedMime[file.type]||file.size>limit||file.size===0){setStatus('6MB 이하의 JPG·PNG·PDF 파일만 사용할 수 있어요.',true);return}
 setBusy(true);setStatus('파일을 가족 전용 저장소에 업로드하는 중이에요.');
 try{
  const newDoc=doc(docsCollection),path='daycare_uploads/'+state.user.uid+'/'+newDoc.id+'.'+allowedMime[file.type];
  await uploadBytes(storageRef(storage,path),file,{contentType:file.type,customMetadata:{documentId:newDoc.id,month}});
  await setDoc(newDoc,{month,fileName:file.name.slice(0,130),storagePath:path,mimeType:file.type,status:'uploaded',createdBy:state.user.uid,createdAt:serverTimestamp()});
  state.documentId=newDoc.id;state.month=month;
  setStatus('AI 분석을 요청하는 중이에요. 별도의 서버 함수 배포가 필요합니다.');
  try{
   const callable=httpsCallable(getFunctions(app,'asia-northeast3'),'analyzeDaycareMenu',{timeout:120000});
   const result=await callable({documentId:newDoc.id,month});
   const days=Array.isArray(result.data?.days)?result.data.days:[];
   state.draft=makeEmptyMonth(month).map(empty=>days.find(x=>x.date===empty.date)||empty).map(x=>normalizeRow(x,month)).filter(Boolean);
   await setDoc(newDoc,{status:'review',draftDays:state.draft,analyzedAt:serverTimestamp()},{merge:true});
   setStatus('분석이 끝났어요. 아래 점심 메뉴를 확인하고 저장해 주세요.');
  }catch(e){
   state.draft=makeEmptyMonth(month);
   await setDoc(newDoc,{status:'failed',draftDays:state.draft,errorMessage:String(e?.message||'분석 함수 호출 실패').slice(0,250)},{merge:true});
   setStatus('원본 파일은 보관했지만 AI 분석이 연결되지 않았어요. 서버 배포·권한을 확인하거나 아래에서 직접 입력할 수 있어요.',true);
  }
  renderReview();$('daycareReview').scrollIntoView({behavior:'smooth',block:'start'});
 }catch(e){raise(e)}finally{setBusy(false)}
}
$('daycareMonth').value=defaultMonth;
$('daycareUpload').addEventListener('click',()=>upload());
$('daycareManual').addEventListener('click',()=>{if(!state.user){setStatus('로그인이 필요해요.',true);return}const month=$('daycareMonth').value;if(!validMonth(month)){setStatus('대상 월을 확인해 주세요.',true);return}state.month=month;state.documentId=null;state.draft=makeEmptyMonth(month);renderReview();setStatus('직접 입력 모드예요. 등록할 날만 작성하고 빈 날짜는 남겨둬도 돼요.')});
$('daycareSave').addEventListener('click',()=>approve());
$('daycareCancel').addEventListener('click',()=>{state.draft=null;state.documentId=null;renderReview()});
onAuthStateChanged(auth,user=>{
 for(const fn of state.stop)fn();state.stop=[];
 state.user=user;state.docs=[];state.approved={};state.draft=null;state.documentId=null;
 renderReview();renderDocuments();
 if(!user){setStatus('로그인하면 식단표를 등록할 수 있어요.');window.daycareApprovedMeals={};window.dispatchEvent(new Event('daycare-meals-changed'));return}
 setStatus('JPG·PNG·PDF를 올리면 AI 분석을 요청해요. 결과는 부모 확인 후 반영돼요.');
 state.stop.push(onSnapshot(docsCollection,snap=>{state.docs=snap.docs.map(d=>({id:d.id,...d.data()}));renderDocuments()},raise));
 state.stop.push(onSnapshot(mealsCollection,snap=>{state.approved={};snap.forEach(d=>{state.approved[d.id]=d.data()});window.daycareApprovedMeals=state.approved;window.dispatchEvent(new Event('daycare-meals-changed'))},raise));
});
