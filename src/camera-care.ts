import {cameraDate} from './camera-time';
import {officialIcon,icon} from './icons';
import {cameraDatePicker} from './ui/camera-date-picker';
import {renderCameraWeek} from './ui/camera-week';
import {button,element} from './ui/dom';
import {deviceLoading} from './ui/device-loading';
import type {DeviceContext} from './types';
import {dismissOutsideMenu} from './ui/dialog-dismiss';
import {dropdownMenu} from './ui/dropdown';
export interface CareEvent {id:string;time:number;kind:string;duration:number;thumbnailAvailable:boolean;playbackAvailable:boolean}
export interface CareReport {events:CareEvent[];reason?:string}
export function careDateLabel(date:string,now=Date.now()):string {
 const [year,month,day]=date.split('-').map(Number),today=cameraDate(now/1000),yesterday=cameraDate(now/1000-86400);
 return `${new Date(Date.UTC(year,month-1,day)).toLocaleDateString('en',{month:'short',day:'numeric',timeZone:'UTC'})}${date===today?' | Today':date===yesterday?' | Yesterday':year!==Number(today.slice(0,4))?`, ${year}`:''}`;
}
/** The event browser owns bounded thumbnail work, never cloud credentials. */
export class CameraCare {
 readonly root=element('section','camera-care-browser');
 private list=element('div','camera-care-list');private toolbar=element('div','camera-care-toolbar');private week=element('div','camera-care-week');
 private context?:DeviceContext;private date='';private events:CareEvent[]=[];private epoch=0;private filter='All events';private active='';private playing=false;
 private closeFilter?: (focus:boolean)=>void;
 private images=new Map<string,string>();private requested=new Set<string>();private observer?:IntersectionObserver;private queue:{event:CareEvent;image:HTMLImageElement}[]=[];private workers=0;
 constructor(private read:(date:string)=>void,private play:(event:CareEvent)=>void,private thumbnail:(context:DeviceContext,date:string,eventId:string)=>Promise<string>){this.root.append(this.toolbar,this.week,this.list);}
 clear():void{this.dismissFilter(false);++this.epoch;this.context=undefined;this.events=[];this.queue=[];this.images.clear();this.requested.clear();this.observer?.disconnect();this.active='';this.playing=false;this.filter='All events';this.list.replaceChildren();}
 dismissFilter(focus=true):boolean{const close=this.closeFilter;close?.(focus);return !!close;}
 loading(context:DeviceContext,date:string):void {this.clear();this.context={...context};this.date=date;this.renderToolbar();this.list.replaceChildren(deviceLoading('Event log',true));}
 failure(message:string):void{this.list.replaceChildren(element('p','camera-browser-notice',message),button('Retry','camera-care-retry',()=>this.read(this.date)));}
 update(report:CareReport):void{this.events=report.events;this.renderToolbar();this.renderList();if(report.reason)this.list.append(element('p','camera-browser-notice',report.reason));}
 select(id:string,playing:boolean):void {if(this.active===id&&this.playing===playing)return;this.active=id;this.playing=playing;this.renderSelection();}
 private renderSelection():void{for(const row of this.list.querySelectorAll<HTMLElement>('[data-care-event]')){const selected=row.dataset.careEvent===this.active;row.classList.toggle('selected',selected);row.setAttribute('aria-pressed',String(selected));const badge=row.querySelector<HTMLElement>('.camera-care-playing');if(badge){badge.hidden=!selected;badge.textContent=this.playing?'Playing':'Paused';}}}
 private renderToolbar():void {
  this.dismissFilter(false);
  const date=button('','camera-care-date-button',()=>{cameraDatePicker(date,this.date,value=>this.read(value));});date.append(element('span','',careDateLabel(this.date)),icon('chevron'));
  const filters=element('div','camera-care-filters');
  const open=()=>{
   if(this.dismissFilter())return;
   const options=dropdownMenu({label:'Filter event type',selection:true,className:'camera-care-filter-options',
    items:['All events',...new Set(this.events.map(e=>e.kind))].map(name=>({value:name,label:name,selected:name===this.filter})),
    choose:name=>{this.dismissFilter();this.filter=name;this.renderList();},
    dismiss:()=>{this.dismissFilter();}});
   filters.append(options);menu.setAttribute('aria-controls',options.id);menu.setAttribute('aria-expanded','true');
   const cleanup=dismissOutsideMenu(menu,options,()=>this.dismissFilter(false));
   this.closeFilter=focus=>{this.closeFilter=undefined;cleanup();options.remove();menu.removeAttribute('aria-controls');menu.setAttribute('aria-expanded','false');if(focus&&menu.isConnected)menu.focus({preventScroll:true});};
   (options.querySelector<HTMLButtonElement>('[aria-checked=true]')??options.querySelector('button'))?.focus({preventScroll:true});
  };
  const menu=button('','camera-care-filter-menu',open);menu.append(careFilterIcon());menu.setAttribute('aria-label','Filter event type');menu.setAttribute('aria-haspopup','menu');menu.setAttribute('aria-expanded','false');
  menu.addEventListener('keydown',event=>{if(event.key==='Escape'&&this.dismissFilter()){event.preventDefault();event.stopPropagation();}else if(['ArrowUp','ArrowDown'].includes(event.key)&&!this.closeFilter){event.preventDefault();open();}});
  filters.append(menu);this.toolbar.replaceChildren(element('div','camera-care-date',date),filters);
  renderCameraWeek(this.week,this.date,key=>this.read(key),{oldest:cameraDate(Date.now()/1000-30*86400)});
 }
 private renderList():void {
  this.observer?.disconnect();for(const job of this.queue)this.requested.delete(job.event.id);this.queue=[];this.list.replaceChildren();
  this.observer=typeof IntersectionObserver==='undefined'?undefined:new IntersectionObserver(entries=>{for(const entry of entries){if(entry.isIntersecting){const image=entry.target as HTMLImageElement,event=this.events.find(e=>e.id===image.dataset.eventId);if(event)this.enqueue(event,image);this.observer?.unobserve(image);}}},{root:this.root,rootMargin:'160px'});
  const filtered=this.events.filter(e=>this.filter==='All events'||e.kind===this.filter);
  for(const event of filtered){
   const glyph=event.kind==='Motion in view'?'camera:care-object':/sound|crying/i.test(event.kind)?'camera:care-sound':'camera:care-motion',mark=element('span','camera-care-event-mark',officialIcon(glyph));
   const image=element('img');image.alt='';image.dataset.eventId=event.id;image.decoding='async';
   const badge=element('span','camera-care-playing','Playing');badge.hidden=true;
   const thumbnail=element('span','camera-care-thumbnail',image,badge);
   if(event.thumbnailAvailable){if(this.images.has(event.id)){image.src=this.images.get(event.id)!;}else if(this.observer)this.observer.observe(image);else this.enqueue(event,image);}
   const time=new Date(event.time*1000).toLocaleTimeString('zh-CN',{timeZone:'Asia/Shanghai',hour:'2-digit',minute:'2-digit',hour12:false});
   const row=button('','camera-care-event',()=>{if(event.playbackAvailable)this.play(event);});row.dataset.careEvent=event.id;row.setAttribute('aria-label',`${event.kind} ${time}`);row.disabled=!event.playbackAvailable;
   row.append(mark,element('span','camera-care-event-text',element('strong','',event.kind),element('span','',time)),thumbnail);this.list.append(row);
  }
  if(!filtered.length){const empty=element('div','camera-care-empty',officialIcon('doorbell:empty'),element('p','',this.events.length?'No matching events':'A quiet day with no events'));empty.setAttribute('role','status');this.list.append(empty);}
  this.renderSelection();
 }
 private enqueue(event:CareEvent,image:HTMLImageElement):void{if(this.requested.has(event.id))return;this.requested.add(event.id);this.queue.push({event,image});this.pump();}
 private resourcePaused=false;
 setResourcePaused(paused:boolean):void{this.resourcePaused=paused;if(!paused)this.pump();}
 private pump():void {
  if(this.resourcePaused)return;
  while(this.workers<3&&this.queue.length&&this.context){const job=this.queue.shift()!,context={...this.context},epoch=this.epoch,date=this.date;++this.workers;
   void this.thumbnail(context,date,job.event.id).then(src=>{if(epoch!==this.epoch||!src.startsWith('data:image/'))return;if(this.images.size>=100)this.images.delete(this.images.keys().next().value!);this.images.set(job.event.id,src);for(const image of this.list.querySelectorAll<HTMLImageElement>('img[data-event-id]'))if(image.dataset.eventId===job.event.id)image.src=src;}).catch(()=>{if(epoch===this.epoch)job.image.classList.add('unavailable');}).finally(()=>{--this.workers;this.pump();});
  }
 }
}

/** Three offset lines, matching the original compact event-list filter glyph. */
export function careFilterIcon():SVGSVGElement{const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('class','icon');svg.setAttribute('aria-hidden','true');svg.dataset.iconName='camera:care-filter-list';const path=document.createElementNS(ns,'path');path.setAttribute('d','M7 7h10M7 12h7M7 17h10');path.setAttribute('stroke','currentColor');path.setAttribute('stroke-width','2');path.setAttribute('stroke-linecap','round');svg.append(path);return svg;}
