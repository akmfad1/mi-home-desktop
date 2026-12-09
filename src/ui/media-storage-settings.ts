import {api} from '../api';
import {normalizeError} from '../logic';
import {button,element} from './dom';
import {icon} from '../icons';
import {settingsContentIcon,settingsCopy} from './settings-content';
export interface MediaStorageView{directory:string;screenshotDirectory:string;recordingDirectory:string;isDefault:boolean}
/** This preference belongs to the machine, independently of selected homes. */
class MediaStorageSettings{
 readonly root=element('section','settings-card settings-media-storage');
 private path=element('p','settings-media-path','Reading…');private notice=element('p','settings-caption');
 private change=button('Change location','settings-action settings-media-change ui-panel-primary',()=>{void this.write(()=>api.chooseMediaStorage());});
 private reset=button('Restore default','settings-action settings-media-reset',()=>{void this.write(()=>api.resetMediaStorage());});
 private open=button('Open folder','settings-action',()=>{void this.write(async()=>{await api.openMediaStorage();return null;});});
 private retry=button('Retry','settings-action',()=>this.load());
 private view?:MediaStorageView;private reading=false;private busy=false;private loaded=false;private revision=0;
 constructor(){
  this.change.dataset.focusKey='media-directory-change';this.reset.dataset.focusKey='media-directory-reset';this.open.dataset.focusKey='media-directory-open';this.notice.setAttribute('role','status');
  this.path.setAttribute('aria-label','Save location for screenshots and recordings');this.retry.dataset.focusKey='media-directory-retry';this.retry.hidden=true;
  this.change.prepend(icon('edit'));this.open.prepend(settingsContentIcon('folder'));this.reset.prepend(settingsContentIcon('reset'));
  this.root.append(element('div','settings-media-location',settingsCopy('Default save location','Screenshots and recordings are saved in this folder.'),element('div','settings-media-directory',settingsContentIcon('folder'),this.path)),element('div','settings-media-actions',this.change,this.open,this.reset),this.notice,this.retry);
 }
 load():void{
  if(this.loaded||this.reading||this.busy)return;this.reading=true;this.notice.textContent='';this.retry.hidden=true;this.render();const revision=this.revision;
  void api.mediaStorage().then(view=>{if(revision===this.revision){this.view=view;this.loaded=true;}}).catch(error=>{if(revision===this.revision){this.notice.textContent=normalizeError(error).message;this.retry.hidden=false;}}).finally(()=>{if(revision===this.revision){this.reading=false;this.render();}});
 }
 private async write(run:()=>Promise<MediaStorageView|null>):Promise<void>{
  if(this.busy||this.reading)return;const revision=++this.revision;this.busy=true;this.notice.textContent='';this.retry.hidden=true;this.render();
  try{const view=await run();if(revision===this.revision&&view){this.view=view;this.loaded=true;}}
  catch(error){if(revision===this.revision)this.notice.textContent=normalizeError(error).message;}
  finally{if(revision===this.revision){this.busy=false;this.render();}}
 }
 private render():void{
  this.root.setAttribute('aria-busy',String(this.reading||this.busy));this.change.disabled=this.reset.disabled=this.reading||this.busy;
  this.reset.disabled||=this.view?.isDefault===true;
  this.open.disabled=this.reading||this.busy||!this.view;
  this.path.textContent=this.view?this.view.directory:this.reading?'Reading…':'Could not read the save location';
  this.path.setAttribute('aria-description',this.view?`Screenshots: ${this.view.screenshotDirectory}\nRecordings: ${this.view.recordingDirectory}`:'');
 }
}
let settings:MediaStorageSettings|undefined;
export function mediaStorageSettings():HTMLElement{settings??=new MediaStorageSettings();settings.load();return settings.root;}
