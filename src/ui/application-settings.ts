import {checkbox,statusBadge} from '../ui-kit/controls/form';
import {dropdownSelect} from './dropdown';
import {isTauri} from '@tauri-apps/api/core';
import {api} from '../api';
import type {ApplicationSettingsView,AppUpdateStatus,DesktopOptions} from '../application-settings';
import {mcpHomeSelected,selectMcpHome} from '../application-settings';
import {SHARED_DEVICES_HOME_ID,type Home} from '../types';
import type {SettingsPanelState} from './settings-page';
import {button,element} from './dom';
import {icon} from '../icons';
import {settingsContentIcon,settingsCopy,settingsGroup,settingsSwitch} from './settings-content';
import appIconUrl from '../assets/brand/app-icon-blue.svg?url';
import './settings-mcp.css';
import {showToast} from './toast';
import {updateCheckMessage} from '../update-feedback';
import {AssistantAuthorizationController} from '../assistant-authorization';
import {assistantAuthorization} from './assistant-authorization';

const UPDATE_CHECK_INTERVAL = 6 * 60 * 60 * 1000;
const STAR_DISMISSAL_KEY = 'mijia.about.star-dismissed.';

export class ApplicationSettingsController{
 data?:ApplicationSettingsView;private queue=Promise.resolve();private version=0;private pending=0;private error='';
  constructor(private changed:()=>void,_feedback?:()=>void){void _feedback;}
 private readonly assistant=new AssistantAuthorizationController(api,()=>this.changed(),message=>showToast(document.body,message,false));
 private updateBusy=false;private updateError='';private aboutNotesOpen=false;
 private disposed=false;
 private automaticCheck?:ReturnType<typeof setInterval>;
 private notifiedVersion?:string;
 private dismissedStarVersions=new Set<string>();
 get saving():boolean{return this.pending>0;}

 dispose():void{
  this.disposed=true;
  ++this.version;
  clearInterval(this.automaticCheck);
  this.automaticCheck=undefined;
 }
 private syncAutomaticCheck():void{
  if(this.disposed||!this.data?.desktopOptions.autoCheckUpdates||!this.data.update.supported){
   clearInterval(this.automaticCheck);
   this.automaticCheck=undefined;
   return;
  }
  if(this.automaticCheck!==undefined)return;
  this.automaticCheck=setInterval(()=>{void this.checkUpdate(true);},UPDATE_CHECK_INTERVAL);
  void this.checkUpdate(true);
 }
 private async checkUpdate(automatic=false):Promise<void>{
  const timer=this.automaticCheck;
  if(this.disposed||this.updateBusy||automatic&&timer===undefined)return;
  if(['checking','downloading','ready','installing'].includes(this.data?.update.state??''))return;
  this.updateBusy=true;
  this.updateError='';
  this.changed();
  try{
   const status=await api.checkAppUpdate();
   if(this.disposed||status.revision<(this.data?.update.revision??0))return;
   this.acceptUpdate(status,false);
   if(automatic&&(timer!==this.automaticCheck||status.state!=='available'||status.latestVersion===this.notifiedVersion))return;
   const message=updateCheckMessage(status);
   if(message){
    if(status.state==='available'&&status.latestVersion)this.notifiedVersion=status.latestVersion;
    showToast(document.body,message,status.state!=='error');
   }
  }catch{
   if(!automatic&&!this.disposed)showToast(document.body,'Checking for updates failed. Please try again.',false);
  }finally{
   this.updateBusy=false;
   if(!this.disposed)this.changed();
  }
 }

 acceptUpdate(status:AppUpdateStatus,notify=true):void{if(this.data&&status.revision>=this.data.update.revision){this.data.update=status;if(status.state!=='error')this.updateError='';if(notify)this.changed();}}
 private async updateAction(operation:()=>Promise<AppUpdateStatus|void>):Promise<void>{
  if(this.updateBusy)return;this.updateBusy=true;this.updateError='';this.changed();
  try{const status=await operation();if(status)this.acceptUpdate(status,false);}
  catch(error){this.updateError=typeof error==='object'&&error&&'message' in error?String(error.message):'The update did not finish. Please try again.';}
  finally{this.updateBusy=false;this.changed();}
 }
 private aboutCard():HTMLElement{
  const status=this.data!.update,card=element('section','settings-card settings-about-card');
  const busy=this.updateBusy||['checking','downloading','ready','installing'].includes(status.state);
  const logo=element('img','settings-about-logo');logo.src=appIconUrl;logo.alt='';logo.draggable=false;
  const identity=element('div','settings-about-identity',element('h2','settings-about-name','Mi Home Desktop'),element('p','settings-about-version',`Version ${status.currentVersion}`));
  const check=button(status.state==='checking'?'Checking…':'Check for updates','settings-action settings-about-button',()=>{void this.checkUpdate();});
  check.dataset.focusKey='app-update-check';check.disabled=busy||!status.supported;
  card.append(element('header','settings-about-header',element('div','settings-about-brand',logo,identity),check));
  const result=element('div','settings-update-result');result.dataset.state=this.updateError?'error':status.state;result.setAttribute('role','status');result.setAttribute('aria-live','polite');
  if(this.updateError||['downloading','ready','installing'].includes(status.state))result.append(element('span','settings-update-message',this.updateError||status.message));
  result.hidden=!result.childElementCount&&status.state!=='downloading';
  if(status.state==='downloading'){
   const progress=element('progress','settings-update-progress');progress.setAttribute('aria-label','Update download progress');
   if(status.totalBytes){progress.max=status.totalBytes;progress.value=Math.min(status.downloadedBytes,status.totalBytes);}
   result.append(progress,element('small','settings-update-checked',`${(status.downloadedBytes/1048576).toFixed(1)} MB${status.totalBytes?` / ${(status.totalBytes/1048576).toFixed(1)} MB`:''}`));
  }
  const updateRow=element('div','settings-about-update-row');
  let notes:HTMLParagraphElement|undefined;
  if(status.notes&&status.latestVersion&&status.latestVersion!==status.currentVersion){
   const content=element('p','settings-update-notes',status.notes.slice(0,16000));
   content.id='settings-update-notes';
   content.hidden=!this.aboutNotesOpen;
   const disclosure=button(`What's new in version ${status.latestVersion}`,'settings-update-disclosure',()=>{
    this.aboutNotesOpen=!this.aboutNotesOpen;
    content.hidden=!this.aboutNotesOpen;
    disclosure.setAttribute('aria-expanded',String(this.aboutNotesOpen));
   });
   disclosure.prepend(icon('chevron','settings-disclosure-arrow'));
   disclosure.dataset.focusKey='app-update-notes';
   disclosure.setAttribute('aria-controls',content.id);
   disclosure.setAttribute('aria-expanded',String(this.aboutNotesOpen));
   updateRow.append(disclosure);
   notes=content;
  }
  if(status.canInstall||status.canDownload){
   let label='Update now';
   if(status.canInstall||status.state==='downloading')label='Updating…';
   if(status.canInstall&&status.state==='error')label='Retry update';
   const action=button(label,'settings-action settings-about-button settings-update-primary ui-panel-primary',()=>{void this.updateAction(()=>api.startAppUpdate());});
   action.dataset.focusKey=status.canInstall?'app-update-install':'app-update-download';
   action.disabled=busy;
   updateRow.append(action);
  }
  if(updateRow.childElementCount||!result.hidden){
   card.append(element('div','settings-about-update',updateRow.childElementCount>0&&updateRow,!result.hidden&&result,notes));
  }
  const links=element('div','settings-about-links');
  const github=button('GitHub','settings-action settings-about-link',()=>{void this.updateAction(()=>api.openAppProject('github'));},'github');
  const feedback=button('Feedback','settings-action settings-about-link',()=>{void this.updateAction(()=>api.openAppProject('issues'));},'info');
  links.append(github,feedback);
  const history=button('Release notes','settings-action settings-about-link',()=>{void this.updateAction(()=>api.openAppReleaseNotes());});history.prepend(icon('records'));history.dataset.focusKey='app-update-history';links.append(history);
  const autoCheck=settingsSwitch('Check for updates automatically',this.data!.desktopOptions.autoCheckUpdates,value=>this.changeDesktopOption('autoCheckUpdates',value));
  autoCheck.dataset.focusKey='app-update-auto';
  autoCheck.disabled=!status.supported;
  card.append(element('footer','settings-about-description',links,
   element('div','settings-about-auto-check',settingsCopy('Check for updates automatically'),autoCheck)));
  const promotion=this.aboutStar(status.currentVersion,links.querySelector('button'));
  if(promotion)card.append(promotion);
  return card;
 }
 private aboutStar(version:string,focusAfterClose:HTMLButtonElement|null):HTMLElement|undefined{
  if(!version)return;
  const key=STAR_DISMISSAL_KEY+version;
  if(this.dismissedStarVersions.has(version))return;
  try{if(localStorage.getItem(key)==='1')return;}catch{/* Remember the dismissal in this window if storage is unavailable. */}
  const star=element('span','settings-about-star','★');
  star.setAttribute('aria-hidden','true');
  const message=element('p','settings-about-star-text',star,element('span','','If Mi Home Desktop helps you, please give it a star on GitHub.'));
  const open=button('Give a star','settings-action settings-about-star-link',()=>{void this.updateAction(()=>api.openAppProject('github'));},'github');
  open.dataset.focusKey='app-project-star';
  const dismiss=button('','settings-about-star-close',()=>{
   this.dismissedStarVersions.add(version);
   try{localStorage.setItem(key,'1');}catch{/* The current window still keeps the choice. */}
   promotion.remove();focusAfterClose?.focus({preventScroll:true});
  },'close');
  dismiss.setAttribute('aria-label','Dismiss the GitHub star prompt');
  dismiss.dataset.focusKey='app-project-star-dismiss';
  const promotion=element('div','settings-about-promotion',message,element('div','settings-about-star-actions',open,dismiss));
  return promotion;
 }
 private read?:{version:number;promise:Promise<void>};
 load(force=false):Promise<void>{
  if(!isTauri()||this.disposed)return Promise.resolve();
  const version=this.version;
  if(!force&&this.read?.version===version)return this.read.promise;
  const request={version,promise:Promise.resolve()};this.read=request;
  request.promise=this.loadCurrent(request,force).finally(()=>{if(this.read===request)this.read=undefined;});
  return request.promise;
 }
 private async loadCurrent(request:{version:number},force:boolean):Promise<void>{
  const current=()=>this.read===request&&request.version===this.version&&!this.disposed;
  const before=JSON.stringify([this.data,this.error]);
  try{
   const data=await api.applicationSettings();
   if(!current())return;
   if(this.data&&this.data.update.revision>data.update.revision)data.update=this.data.update;
   if(data.scope!==this.data?.scope){this.assistant.setAccount(data.scope);++this.version;}
   else if(this.data&&this.pending&&!force){data.settings=this.data.settings;data.desktopOptions=this.data.desktopOptions;data.autostart=this.data.autostart;}
   this.data=data;this.error='';
   if(!this.pending||force)this.syncAutomaticCheck();
  }catch{if(!current())return;this.error='Settings are unavailable';}
  if(!this.disposed&&before!==JSON.stringify([this.data,this.error]))this.changed();
 }
 private save(change:(data:ApplicationSettingsView)=>void,autostart?:boolean):void{
  this.queueSave(change,next=>api.changeApplicationSettings(next.settings,autostart));
 }
 changeDesktopOption(option:keyof DesktopOptions,enabled:boolean):void{
  this.queueSave(data=>{data.desktopOptions[option]=enabled;},()=>api.changeDesktopOption(option,enabled));
 }
 private queueSave(change:(data:ApplicationSettingsView)=>void,save:(next:ApplicationSettingsView)=>Promise<ApplicationSettingsView>):void{
  if(!this.data)return;const next=structuredClone(this.data);change(next);this.data=next;const version=++this.version;++this.pending;this.changed();
  if(!next.desktopOptions.autoCheckUpdates)this.syncAutomaticCheck();
  this.queue=this.queue.catch(()=>{}).then(async()=>{try{const result=await save(next);if(this.version===version){if(this.data&&this.data.update.revision>result.update.revision)result.update=this.data.update;this.data=result;this.error='';this.syncAutomaticCheck();}}catch{if(this.version===version){await this.load(true);this.error='Settings were not saved';}}finally{--this.pending;}if(!this.disposed)this.changed();});
 }
 private row(label:string,control:HTMLElement,description=''):HTMLElement{return element('div','settings-row',settingsCopy(label,description),control);}
 private toggle(key:string,label:string,value:boolean,change:(value:boolean)=>void,description=''):HTMLElement{
  const control=settingsSwitch(label,value,change);control.dataset.focusKey=key;return this.row(label,control,description);
 }
 private choice(key:string,label:string,value:string,options:{value:string;label:string}[],change:(value:string)=>void,description=''):HTMLElement{
     const select=dropdownSelect({label,options,value,className:'settings-select',change});select.dataset.focusKey=key;return this.row(label,select,description);
 }
 private number(key:string,label:string,value:number,change:(value:number)=>void):HTMLElement{
  const input=element('input','settings-number');input.type='text';input.inputMode='numeric';input.pattern='[0-9]*';input.maxLength=5;input.defaultValue=String(value);input.value=String(value);input.dataset.focusKey=key;input.setAttribute('aria-label',label);input.addEventListener('change',()=>{const n=Number(input.value);if(/^\d{4,5}$/.test(input.value)&&Number.isInteger(n)&&n>=1024&&n<=65535)change(n);else input.value=String(value);});return this.row(label,input);
 }
 private async action(operation:()=>Promise<unknown>):Promise<void>{try{await operation();this.error='';}catch{this.error='The action did not finish';}this.changed();}
 private async copy():Promise<void>{const config=await api.mcpConnectionConfig();await navigator.clipboard.writeText(config);}
 card(category:'application'|'mcp'|'about',_view:SettingsPanelState,homes:readonly Home[],currentHome:string):HTMLElement{
  const card=element('div','settings-card');const data=this.data;
  if(!data){card.append(this.row(category==='application'?'App settings':category==='about'?'Version information':'MCP',element('span','settings-list-count',this.error||'--')));return card;}
  if(category==='about')return this.aboutCard();
  const settings=data.settings;
  if(category==='application'){
  const application=element('div','settings-groups'),startup=element('div','settings-card'),background=element('div','settings-card');
  const silent=this.toggle('app-silent-autostart','Start silently',data.desktopOptions.silentAutostart===true,value=>this.changeDesktopOption('silentAutostart',value));
  silent.querySelector<HTMLButtonElement>('button')!.disabled=!data.autostart;
  startup.append(this.toggle('app-autostart','Start at sign-in',data.autostart,value=>this.save(d=>{d.autostart=value;},value),'Start Mi Home Desktop automatically after signing in to Windows'),
   silent,this.toggle('app-start-monitor','Open the monitor at startup',settings.startupMonitor,value=>this.save(d=>{d.settings.startupMonitor=value;if(value&&!d.settings.startupHome&&d.scope){const home=homes.find(h=>h.id===currentHome)??homes[0];if(home)d.settings.startupHome={scope:d.scope,homeId:home.id};}}),'Open the monitor of the chosen home directly when the app starts'));
  const home=this.choice('app-start-home','Home to monitor at startup',settings.startupHome?.scope===data.scope?(settings.startupHome&&'allHomes' in settings.startupHome?'@all':settings.startupHome?.homeId??''):'',
   [{value:'',label:'Choose a home'},{value:'@all',label:'Whole home'},...homes.map(h=>({value:h.id,label:h.name}))],value=>this.save(d=>{d.settings.startupHome=value&&d.scope?(value==='@all'?{scope:d.scope,allHomes:true}:{scope:d.scope,homeId:value}):null;}),'Only applies when the monitor opens at startup');
  home.querySelector<HTMLButtonElement>('.settings-select')!.disabled=!settings.startupMonitor;
  startup.append(home);
  background.append(this.toggle('app-close-tray','Keep running in the background when closed',settings.closeToTray,value=>this.save(d=>{d.settings.closeToTray=value;}),'Keep the tray icon and background services after the window is closed'),
   this.toggle('app-awake','Stay awake during full-screen monitoring',settings.keepAwake,value=>this.save(d=>{d.settings.keepAwake=value;}),'Prevent the computer from sleeping while monitoring'));
  application.append(settingsGroup('Startup',startup),settingsGroup('Background and power',background));
   if(this.error)application.append(element('p','settings-caption',this.error));return application;
  }
  const mcp=element('div','settings-mcp-layout'),connection=element('section','settings-card settings-mcp-connection');
  connection.setAttribute('aria-label','MCP connection settings');
  const realHomes=homes.filter(home=>!home.virtualShared&&home.id!==SHARED_DEVICES_HOME_ID);
  const selectedCount=realHomes.filter(h=>mcpHomeSelected(settings.mcp,data.scope,h.id)).length;
  const state=!settings.mcp.enabled?'stopped':!selectedCount?'waiting':data.mcpStatus.state;
  const status=statusBadge(state==='running'?'Running':state==='waiting'?'Select a home':state==='error'?'Not started':'Off','settings-mcp-status',state,true);
  const service=this.toggle('mcp-enabled','MCP service',settings.mcp.enabled,value=>this.save(d=>{d.settings.mcp.enabled=value;}),'Allow MCP clients on this computer to connect.');service.classList.add('settings-mcp-service');service.insertBefore(status,service.lastElementChild);connection.append(service);
  const portField=this.number('mcp-local-port','Local port',settings.mcp.localPort,value=>this.save(d=>{d.settings.mcp.localPort=value;}));
  portField.classList.add('settings-mcp-field');
  const address=element('div','settings-mcp-endpoint'),url=element('code','settings-mcp-url',`http://127.0.0.1:${settings.mcp.localPort}/mcp`),actions=element('div','settings-mcp-connection-actions');
  const action=(key:string,label:string,run:()=>Promise<unknown>,primary=false)=>{const node=button(label,`settings-action settings-mcp-button${primary?' settings-mcp-button-primary ui-panel-primary':''}`,()=>{void this.action(run);});node.prepend(settingsContentIcon(primary?'copy':'reset'));node.dataset.focusKey=key;actions.append(node);};
  action('mcp-copy-local','Copy local configuration',()=>this.copy(),true);
  action('mcp-key-reset','Reset access key',async()=>{this.data=await api.mcpRotateKey();});
  address.append(element('span','settings-mcp-address-label','Connection address'),element('div','settings-mcp-address-value',url));connection.append(element('div','settings-mcp-fields',address,portField),actions);
  if(data.mcpStatus.state==='error'&&data.mcpStatus.error)connection.append(element('p','settings-caption',data.mcpStatus.error.message));
  this.assistant.setAccount(data.scope);
  mcp.append(settingsGroup('Local service',connection),settingsGroup('Smart home assistant',assistantAuthorization(this.assistant,!!data.scope)));
  const families=element('section','settings-mcp-families');families.setAttribute('aria-label','Controlled homes');
  families.append(element('header','settings-mcp-family-heading',element('h2','settings-group-title','Controlled homes'),element('span','settings-list-count',`${selectedCount} of ${realHomes.length} selected`)));
  const list=element('div','settings-card settings-mcp-family-list');
  for(const home of realHomes){
   const check=checkbox(`Control ${home.name}`,mcpHomeSelected(settings.mcp,data.scope,home.id),`mcp-family-${home.id}`,
    checked=>this.save(d=>{if(d.scope)selectMcpHome(d.settings.mcp,d.scope,home.id,checked);}),!data.scope);
   const copy=element('span','settings-mcp-family-copy',element('strong','',home.name),element('small','',`${home.rooms.length} ${home.rooms.length===1?'room':'rooms'} · ID: ${home.id}`));
   list.append(element('label','settings-mcp-family',copy,check));
  }
  if(!realHomes.length)list.append(element('p','settings-assistant-caption',data.scope?'No homes were read yet. Please refresh the home list.':'Sign in to choose the homes to control.'));
  families.append(list);mcp.append(families);
  if(this.error)mcp.append(element('p','settings-caption',this.error));return mcp;
 }
}
