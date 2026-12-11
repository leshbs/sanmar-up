import type { CompetitiveDemo, CompetitiveDemoSource } from './MockCompetitive.js';
const escape = (s:string) => s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const rewardStatus = {locked:'Terkunci',claimable:'Contoh dapat diklaim',claimed:'Contoh telah diklaim'} as const;
export function renderCompetitiveDemo(data:CompetitiveDemo):string {
 const inventory = data.inventory.map(item=>{const power=data.powerUps.find(p=>p.powerUpId===item.powerUpId);return `<article class="demo-item"><strong>${escape(power?.name??item.kind)}</strong><p>${escape(power?.description??'Detail belum tersedia.')}</p><small>Contoh jumlah: ${item.quantity} · Sisa pakai: ${item.usesRemaining}</small><button class="small-button" disabled>Belum tersedia</button></article>`;}).join('');
 const powers=data.powerUps.map(p=>`<article class="demo-item"><strong>${escape(p.name)}</strong><p>${escape(p.description)}</p><small>Contoh · ${escape(p.category)}</small></article>`).join('');
 const events=data.events.map(e=>`<article class="demo-item"><strong>${escape(e.title)}</strong><p>Contoh event · ${escape(e.kind)}</p><small>Jadwal contoh; belum terhubung.</small></article>`).join('');
 const rewards=data.rewards.map(r=>`<article class="demo-item"><strong>${escape(r.kind)} contoh</strong><p>${rewardStatus[r.status]}</p><button class="small-button" disabled>Belum dapat diklaim</button></article>`).join('');
 const notices=data.notices.map(()=>'<article class="demo-item"><strong>Hadiah contoh terbuka</strong><p>Notifikasi contoh, bukan pemberitahuan akun.</p></article>').join('');
 const section=(title:string,content:string,icon:string)=>`<section class="online-card"><h2 class="section-heading"><img class="section-icon" src="/assets/competitive/${icon}" alt="" aria-hidden="true">${title}</h2>${content||'<p class="muted">Tidak ada contoh.</p>'}</section>`;
 return section('Inventori',inventory,'09-inventory.svg')+section('Power-up',powers,'08-power-up.svg')+section('Event',events,'10-event.svg')+section('Reward',rewards,'11-reward.svg')+section('Notifikasi',notices,'12-notifikasi.svg');
}
export class CompetitiveScreen {
 private disposed=false;
 constructor(private root:HTMLElement,private back:()=>void,private source:CompetitiveDemoSource){}
 async open(){this.root.innerHTML=`<main class="online"><header><div><div class="small-brand">SANMAR <b>UP!</b></div><small>CONTOH FITUR KOMPETITIF</small></div><button id="competitive-back" class="icon-button" aria-label="Kembali ke menu">←</button></header><p class="demo-banner">Contoh lokal · fitur kompetitif ini belum tersedia dan tidak terhubung ke akun atau server.</p><p class="muted">Inventori, event, hadiah, dan notifikasi di bawah hanyalah contoh.</p><div id="competitive-content" aria-live="polite">Memuat contoh…</div></main>`;this.root.querySelector<HTMLButtonElement>('#competitive-back')!.onclick=()=>{this.disposed=true;this.back();};await this.load();}
 private async load(){const content=this.root.querySelector<HTMLElement>('#competitive-content')!;content.textContent='Memuat contoh…';try{const data=await this.source.load();if(!this.disposed)content.innerHTML=renderCompetitiveDemo(data);}catch{if(this.disposed)return;content.innerHTML='<section class="online-card"><p>Contoh tidak dapat dimuat.</p><button id="demo-retry" class="small-button">Coba lagi</button></section>';this.root.querySelector<HTMLButtonElement>('#demo-retry')!.onclick=()=>void this.load();}}
}
