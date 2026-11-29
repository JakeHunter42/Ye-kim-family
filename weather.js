/* Fixed-location family weather: Gangdong-gu, Seongnae-dong, Seoul.
 * Forecast by Open-Meteo, Europe-based open weather API.
 * No geolocation permission, Firebase configuration or API key required.
 */
(()=>{
 'use strict';
 const location={latitude:37.5301,longitude:127.1238};
 const refresh=document.getElementById('familyWeatherRefresh');
 const status=document.getElementById('familyWeatherStatus');
 const root=document.getElementById('familyWeatherDays');
 if(!refresh||!status||!root)return;

 const formatNumber=value=>typeof value==='number'&&Number.isFinite(value)?Math.round(value)+'°':'—';
 const formatPercent=value=>typeof value==='number'&&Number.isFinite(value)?Math.round(value)+'%':'—';
 const iconFor=code=>{
  if(code===0)return '☀️';
  if([1,2].includes(code))return '🌤️';
  if(code===3)return '☁️';
  if([45,48].includes(code))return '🌫️';
  if([51,53,55,56,57].includes(code))return '🌦️';
  if([61,63,65,66,67,80,81,82].includes(code))return '🌧️';
  if([71,73,75,77,85,86].includes(code))return '🌨️';
  if([95,96,99].includes(code))return '⛈️';
  return '🌤️';
 };
 const labelFor=code=>{
  if(code===0)return '맑음';
  if([1,2].includes(code))return '대체로 맑음';
  if(code===3)return '흐림';
  if([45,48].includes(code))return '안개';
  if([51,53,55,56,57].includes(code))return '이슬비';
  if([61,63,65,66,67,80,81,82].includes(code))return '비';
  if([71,73,75,77,85,86].includes(code))return '눈';
  if([95,96,99].includes(code))return '뇌우';
  return '날씨 예보';
 };
 function dateInKorea(){
  const parts=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
  const value=Object.fromEntries(parts.map(x=>[x.type,x.value]));
  return value.year+'-'+value.month+'-'+value.day;
 }
 function renderDay(index,data){
  const daily=data.daily;
  const card=document.createElement('article');card.className='family-weather-day';
  const head=document.createElement('div');head.className='family-weather-daytop';
  const title=document.createElement('strong');title.className='family-weather-dayname';title.textContent=index===0?'오늘':'내일';
  const icon=document.createElement('span');icon.className='family-weather-icon';icon.textContent=iconFor(daily.weather_code[index]);icon.setAttribute('aria-hidden','true');
  const condition=document.createElement('span');condition.className='family-weather-condition';condition.textContent=labelFor(daily.weather_code[index]);
  const rain=document.createElement('span');rain.className='family-weather-rain';
  rain.textContent='☂ '+formatPercent(daily.precipitation_probability_max[index]);
  head.append(title,icon,condition,rain);card.append(head);

  const line=document.createElement('div');line.className='family-weather-values';
  const temperatures=document.createElement('div');temperatures.className='family-weather-temp';
  const min=document.createElement('span');min.className='family-weather-low';min.textContent=formatNumber(daily.temperature_2m_min[index]);
  const max=document.createElement('span');max.className='family-weather-high';max.textContent=formatNumber(daily.temperature_2m_max[index]);
  const slash=document.createElement('span');slash.className='family-weather-separator';slash.textContent='/';
  temperatures.append(min,slash,max);

  const feelsLike=document.createElement('div');feelsLike.className='family-weather-feels';
  const feelsLabel=document.createElement('span');feelsLabel.textContent='체감 ';
  const feelsValue=document.createElement('span');feelsValue.className='family-weather-feels-value';
  feelsValue.textContent=formatNumber(daily.apparent_temperature_min[index])+' / '+formatNumber(daily.apparent_temperature_max[index]);
  feelsLike.append(feelsLabel,feelsValue);
  line.append(temperatures,feelsLike);card.append(line);
  return card;
 }
 let working=false;
 async function loadWeather(){
  if(working)return;
  working=true;refresh.disabled=true;
  status.textContent='성내동 날씨 예보를 불러오는 중이에요.';
  const params=new URLSearchParams({
   latitude:String(location.latitude),
   longitude:String(location.longitude),
   daily:'weather_code,temperature_2m_min,temperature_2m_max,precipitation_probability_max,apparent_temperature_min,apparent_temperature_max',
   timezone:'Asia/Seoul',forecast_days:'2',temperature_unit:'celsius'
  });
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),12000);
  try{
   const response=await fetch('https://api.open-meteo.com/v1/forecast?'+params.toString(),{
    signal:controller.signal,cache:'no-store'
   });
   if(!response.ok)throw Error('날씨 서버 응답 '+response.status);
   const data=await response.json(),daily=data.daily;
   const keys=['time','weather_code','temperature_2m_min','temperature_2m_max','precipitation_probability_max','apparent_temperature_min','apparent_temperature_max'];
   if(!daily||keys.some(k=>!Array.isArray(daily[k])||daily[k].length<2))throw Error('예보 자료를 확인할 수 없어요.');
   if(daily.time[0]!==dateInKorea())throw Error('오늘 날짜의 예보가 아직 제공되지 않았어요.');
   root.replaceChildren(renderDay(0,data),renderDay(1,data));
   const updateTime=new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date());
   status.textContent='예보 기준: '+daily.time[0]+' / '+daily.time[1]+' · '+updateTime+' 확인 · 체감은 하루 최저~최고 예보';
  }catch(error){
   console.warn('Family weather unavailable',error);
   status.textContent='날씨를 불러오지 못했어요. 새로고침을 눌러 다시 확인해 주세요.';
   if(!root.querySelector('.family-weather-temp')){
    root.replaceChildren();
    for(const title of ['오늘','내일']){
     const card=document.createElement('div');card.className='family-weather-day';
     const label=document.createElement('strong');label.className='family-weather-dayname';label.textContent=title;
     const msg=document.createElement('p');msg.className='family-weather-detail';msg.textContent='예보를 확인할 수 없어요.';
     card.append(label,msg);root.append(card);
    }
   }
  }finally{clearTimeout(timeout);working=false;refresh.disabled=false}
 }
 refresh.addEventListener('click',loadWeather);
 setInterval(loadWeather,30*60*1000);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)loadWeather()});
 loadWeather();
})();
