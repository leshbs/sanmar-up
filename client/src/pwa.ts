export function setupOfflineShell() {
 const banner=document.createElement('aside');banner.className='connection-notice';banner.setAttribute('role','status');document.body.append(banner);
 let update:ServiceWorker | null=null, applying=false;
 function draw(){banner.replaceChildren();if(!navigator.onLine){banner.append('Offline: demo lokal tetap tersedia jika sudah disimpan. Skor tidak disinkronkan.');}else if(update){banner.append('Pembaruan tersedia. Memuat ulang akan mengakhiri permainan saat ini. ');const button=document.createElement('button');button.textContent='Perbarui sekarang';button.onclick=()=>{applying=true;update?.postMessage({type:'ACTIVATE_UPDATE'});};banner.append(button);}banner.hidden=navigator.onLine&&!update;}
 window.addEventListener('offline',draw);window.addEventListener('online',draw);draw();
 if(!import.meta.env.PROD || !('serviceWorker' in navigator))return;
 navigator.serviceWorker.addEventListener('controllerchange',()=>{if(applying)location.reload();});
 void navigator.serviceWorker.register('/sw.js').then(registration=>{
  function ready(){if(registration.waiting && navigator.serviceWorker.controller){update=registration.waiting;draw();}}
  ready();registration.addEventListener('updatefound',()=>{const worker=registration.installing;worker?.addEventListener('statechange',()=>{if(worker.state==='installed')ready();});});
 }).catch(()=>{ /* Offline play remains a best-effort feature. */ });
}
