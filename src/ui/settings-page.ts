import {checkbox} from '../ui-kit/controls/form';
import type {AppError,Device,Room} from '../types';
import type {LocalPreferences,PreferenceChange} from '../local-preferences';
import {button,element} from './dom';
import {icon,officialIcon} from '../icons';
import {deviceLoading} from './device-loading';
import {monitorEligible} from '../monitor';
import {mediaStorageSettings} from './media-storage-settings';
import {settingsNavigationIcon} from './settings-navigation-icons';
import {settingsCopy,settingsGroup,settingsSwitch} from './settings-content';
import {deviceArtwork} from './device-artwork';
import {desktopGridSettings} from './settings-desktop-grid';
import './settings-page.css';
import {networkSettings} from './network-settings';
import {pluginsSettings,type PluginDeviceRooms} from './plugins-settings';
import type {PluginsController} from '../plugins';
import {monitorMembers,type MonitorCatalogController} from '../monitor-catalog';
import {monitorPaneExcluded,monitorPanes,orderMonitorPanes} from '../monitor-panes';
import {MonitorReorder} from './monitor-reorder';

import {bindSettingsView,captureSettingsView,restoreSettingsView,settingsCategories as categories,type SettingsViewState,type SettingsPanelState,type SettingsList} from './settings-view-state';
export {createSettingsViewState,captureSettingsView,restoreSettingsView,type SettingsCategory,type SettingsViewState,type SettingsPanelState} from './settings-view-state';

interface SettingsProps{
 plugins?:PluginsController;
 pluginDeviceRooms?:PluginDeviceRooms;
 application?:{card:(category:'application'|'mcp'|'about',view:SettingsPanelState)=>HTMLElement};
 monitorCatalog?:MonitorCatalogController;
 monitorOrder?:{
  ids:readonly string[];
  enabled:boolean;
  commit:(before:readonly string[],from:string,to:string)=>void;
  mounted:(gesture:MonitorReorder)=>void;
  ended:()=>void;
 };
 monitorWindow?:{separate:boolean;splitLenses?:boolean;opening:boolean;saving:boolean;change:(enabled:boolean)=>void;changeSplitLenses?:(enabled:boolean)=>void};
 homeAvailable:boolean;changed:()=>void;
 homeName:string;devices:readonly Device[];preferences?:LocalPreferences;loading:boolean;pending:boolean;error?:AppError;homeRetry?:boolean;
 hiddenRooms?:readonly Room[];restoreRoom?:(id:string)=>void;
 view:SettingsViewState;back:()=>void;retry:()=>void;change:(change:PreferenceChange)=>void;artwork:(device:Device)=>HTMLElement;
}
export function settingsPage(props:SettingsProps):HTMLElement{
 const {view}=props;if(!props.homeAvailable&&categories.find(c=>c.id===view.category)?.home){view.category='application';view.focusKey='settings-nav-application';}
 const category=view.category,panelView=view.panels[category],page=element('main','settings-page');bindSettingsView(page,view);
 const back=button('Back','settings-back',props.back);back.prepend(settingsNavigationIcon('back'));back.setAttribute('aria-label','Back to home');back.dataset.focusKey='settings-back';
 const sidebar=element('nav','settings-sidebar'),tabs=element('div','settings-navigation'),scroll=element('div','settings-scroll'),content=element('div','settings-content');scroll.append(content);sidebar.append(back,tabs);sidebar.setAttribute('aria-label','Settings categories');tabs.setAttribute('role','tablist');tabs.setAttribute('aria-orientation','vertical');tabs.setAttribute('aria-label','Settings categories');
 const navButtons:HTMLButtonElement[]=[];
 for(const item of categories){
  if(item.home&&!props.homeAvailable)continue;
  const selected=category===item.id,nav=button(item.title,'settings-nav-item',()=>{if(view.category===item.id)return;captureSettingsView(page.parentNode??page,view);view.category=item.id;view.focusKey=`settings-nav-${item.id}`;props.changed();});nav.prepend(settingsNavigationIcon(item.id));
  nav.setAttribute('aria-label',item.title);
  nav.id=`settings-nav-${item.id}`;nav.dataset.focusKey=nav.id;nav.setAttribute('role','tab');nav.setAttribute('aria-selected',String(selected));if(selected)nav.setAttribute('aria-controls',`settings-panel-${item.id}`);nav.tabIndex=-1;navButtons.push(nav);tabs.append(nav);
 }
 const focusableNav=navButtons.filter(node=>!node.disabled),navFocus=focusableNav.find(node=>node.id===view.focusKey)??focusableNav.find(node=>node.id===`settings-nav-${category}`);if(navFocus)navFocus.tabIndex=0;
 tabs.addEventListener('focusin',event=>{for(const nav of navButtons)nav.tabIndex=nav===event.target?0:-1;});
 tabs.addEventListener('keydown',event=>{
  const index=focusableNav.indexOf(document.activeElement as HTMLButtonElement);if(index<0)return;
  let target:number|undefined;if(event.key==='ArrowDown')target=(index+1)%focusableNav.length;else if(event.key==='ArrowUp')target=(index-1+focusableNav.length)%focusableNav.length;else if(event.key==='Home')target=0;else if(event.key==='End')target=focusableNav.length-1;
  if(target!==undefined){event.preventDefault();focusableNav[target].focus();}
  else if(event.key==='Tab'&&!event.shiftKey){event.preventDefault();const controls=[...content.querySelectorAll<HTMLElement>('[data-focus-key]')].filter(node=>!node.closest('[hidden]')&&!node.matches(':disabled'));const saved=controls.find(node=>node.dataset.focusKey===panelView.focusKey);(saved??controls.find(node=>node.tabIndex>=0)??scroll).focus({preventScroll:true});}
 });
 scroll.id=`settings-panel-${category}`;scroll.dataset.settingsCategory=category;scroll.setAttribute('role','tabpanel');scroll.setAttribute('aria-labelledby',`settings-nav-${category}`);scroll.tabIndex=-1;
 page.append(element('div','settings-layout',sidebar,scroll));
 scroll.addEventListener('scroll',()=>{if(page.isConnected)panelView.scrollTop=scroll.scrollTop;},{passive:true});
 sidebar.addEventListener('scroll',()=>{if(page.isConnected)view.sidebarScrollTop=sidebar.scrollTop;},{passive:true});
 const section=(id:string,title:string,card:HTMLElement,context='',subsection=false)=>{
  const heading=element(subsection?'h2':'h1','',element('span','',title));heading.tabIndex=-1;heading.dataset.focusKey=`settings-section-${id}`;
  const label=element('header','settings-section-heading',heading);if(context){const name=element('span','settings-section-context',context);name.setAttribute('aria-description',context);label.append(name);}
  const group=element('section','settings-section',label,card);group.setAttribute('aria-label',title);group.dataset.settingsFocusGroup=heading.dataset.focusKey;content.append(group);
 };
 const mediaControls=()=>settingsGroup('Screenshots and recordings',mediaStorageSettings());
 const splitLensesRow=()=>{
  const options=props.monitorWindow;
  if(!options?.changeSplitLenses)return;
  const toggle=settingsSwitch('Split dual lenses',!!options.splitLenses,options.changeSplitLenses);
  toggle.dataset.focusKey='monitor-split-lenses';
  return element('div','settings-row',settingsCopy('Split dual lenses'),toggle);
 };
 if(!props.loading&&(props.homeRetry||props.error)&&(category==='monitor'||categories.find(item=>item.id===category)?.home)){
  const retry=button('Retry','button button-small button-secondary',props.retry);
  retry.dataset.focusKey='settings-preferences-retry';
  content.append(retry);
 }
 if(category==='application'||category==='mcp'||category==='about'){section(category,category==='application'?'App and startup':category==='about'?'About':'MCP',props.application?.card(category,panelView)??element('p','settings-empty','Settings are unavailable right now'));return page;}
 if(category==='network'){section(category,'Network',networkSettings(view));return page;}
 if(category==='plugins'){
  section('plugins','Plugins',props.plugins?pluginsSettings(props.plugins,props.pluginDeviceRooms):element('p','settings-empty','Settings are unavailable right now'));
  const title=content.querySelector<HTMLElement>('.settings-section-heading');
  if(title&&props.plugins?.settingsPlugin)title.hidden=true;
  return page;
 }
 if(category==='desktop'){
  const desktop=desktopGridSettings(panelView.desktopPaddingDrafts??=new Map(),panelView);
  desktop.addEventListener('desktop-settings-ready',()=>{if(page.isConnected&&page.parentNode)restoreSettingsView(page.parentNode,view);},{once:true});
  section('desktop','Desktop cards',desktop);return page;
 }
 const preferences=props.preferences;
 if(!preferences){
  const groups=element('div','settings-groups');
  if(props.loading)groups.append(element('div','settings-card',deviceLoading('Settings',true)));
  else if(props.homeAvailable&&!props.error&&!props.homeRetry)groups.append(element('div','settings-card',element('p','settings-empty','Settings are unavailable right now')));
  if(category==='monitor'){
   const split=splitLensesRow();
   if(split)groups.append(element('div','settings-card',split));
   groups.append(mediaControls());
  }
  section(category,categories.find(item=>item.id===category)!.title,groups);
  return page;
 }
 page.setAttribute('aria-busy',String(props.pending));
 const lists=new Map<SettingsList,{header:HTMLButtonElement;panel:HTMLElement;populate:()=>HTMLElement;ready:boolean;count:number}>();
 const expand=(id?:SettingsList)=>{
  panelView.expanded=id;
  for(const[key,list]of lists){const open=id===key&&list.count>0;if(open&&!list.ready){list.panel.append(list.populate());list.ready=true;}list.panel.hidden=!open;list.header.setAttribute('aria-expanded',String(open));}
 };
 const disclosure=(id:SettingsList,title:string,count:number,summary:string,populate:()=>HTMLElement,description='',outside=false)=>{
  const header=button('',`settings-disclosure${outside?' settings-group-disclosure':''}`,()=>{if(count)expand(panelView.expanded===id?undefined:id);});header.dataset.focusKey=`settings-list-${id}`;
  header.setAttribute('aria-expanded','false');header.setAttribute('aria-controls',`settings-list-panel-${id}`);header.setAttribute('aria-disabled',String(count===0));
  const amount=element('span','settings-list-count',summary);header.append(settingsCopy(title,description),amount,icon('chevron','settings-disclosure-arrow'));
  const panel=element('div',`settings-list-panel${outside?' settings-card':''}`);panel.id=`settings-list-panel-${id}`;panel.hidden=true;panel.setAttribute('role','group');panel.setAttribute('aria-label',title);
  const group=element('div',`settings-list${outside?' settings-group':' settings-card'}`,header,panel);group.dataset.settingsFocusGroup=header.dataset.focusKey;lists.set(id,{header,panel,populate,ready:false,count});return group;
 };
 if(category==='display'){
 const options=element('div','settings-groups'),display=element('div','settings-card'),order=element('div','settings-card');
 for(const[key,label,description,checked,operation,destination]of[
  ['hide-offline','Hide offline devices','Hide devices while offline and show them again when they reconnect',preferences.hideOffline,'setHideOffline',display],
  ['split-switches','Show switch buttons separately','Show each button of a multi-button switch as its own device card',!!preferences.splitSwitches,'setSplitSwitches',display],
  ['drag-locked','Lock device positions','Prevent devices from being dragged by accident',preferences.dragLocked,'setDragLocked',order],
 ]as const){const toggle=settingsSwitch(label,checked,value=>props.change({operation,value}));toggle.dataset.focusKey=key;destination.append(element('div','settings-row',settingsCopy(label,description),toggle));}
 const reset=button('Restore Mi Home order','settings-action',()=>props.change({operation:'resetOrder'}));reset.disabled=!Object.keys(preferences.roomOrders).length;reset.dataset.focusKey='reset-order';
 order.append(element('div','settings-row',settingsCopy('Device order','Clear the custom order and use the order from Mi Home'),reset));options.append(settingsGroup('Device display',display),settingsGroup('Device arrangement',order));section('display','Display and arrangement',options);
 return page;}
 if(category==='monitor'){
 const all=!!preferences.monitorAllHomes,catalog=props.monitorCatalog,view=catalog?.data,monitor=preferences.monitor??{enabled:false,excludedDeviceIds:[]};
 const split=props.monitorWindow?.splitLenses===true;
 const members=all?(view?monitorMembers(view,undefined,undefined,split):[]):
  props.devices.filter(monitorEligible).map(device=>({home:undefined,device,excludedIds:monitor.excludedDeviceIds}));
 const entries=members.flatMap(member=>monitorPanes(member.device,split).map(pane=>({
  ...member,pane,excluded:monitorPaneExcluded(member.device,pane.selection,member.excludedIds),
 })));
 const byId=new Map(entries.map(row=>[row.pane.id,row]));
 const rows=orderMonitorPanes([...byId.keys()],props.monitorOrder?.ids??(all?view?.deviceOrder:monitor.deviceOrder)??[])
  .map(id=>byId.get(id)!);
 const cameraCount=rows.length,selected=rows.filter(row=>!row.excluded).length;
 if(!panelView.listContext){panelView.listContext='monitor';panelView.expanded='monitor';}
 const monitorContent=element('div','settings-groups'),monitorCard=element('div','settings-card'),monitorToggle=settingsSwitch('Monitor mode',monitor.enabled,value=>props.change({operation:'setMonitorEnabled',value}));
 monitorToggle.dataset.focusKey='monitor-mode';
 monitorToggle.disabled=!!(props.monitorWindow?.opening||props.monitorWindow?.saving)||!monitor.enabled&&(selected===0||props.pending||!!(all&&(catalog?.loading||catalog?.pending)));
 const scope=button('Whole-home monitor',`settings-action settings-monitor-scope${all?' checked':''}`,()=>props.change({operation:'setMonitorAllHomes',value:!all}));scope.dataset.focusKey='monitor-all-homes';scope.setAttribute('aria-pressed',String(all));scope.disabled=props.pending||!!catalog?.pending;
 monitorCard.append(element('div','settings-row',settingsCopy('Monitor scope',all?'All homes':'Current home'),scope));
 monitorCard.append(element('div','settings-row',settingsCopy('Monitor mode'),monitorToggle));
 if(props.monitorWindow){
  const separate=settingsSwitch('Separate window',props.monitorWindow.separate,props.monitorWindow.change);
  separate.dataset.focusKey='monitor-separate-window';separate.disabled=props.monitorWindow.opening;
  monitorCard.append(element('div','settings-row',settingsCopy('Separate window'),separate));
 }
 const splitRow=splitLensesRow();
 if(splitRow)monitorCard.append(splitRow);
 monitorContent.append(monitorCard,disclosure('monitor','Monitored devices',cameraCount,`${selected} of ${cameraCount} ${split?(cameraCount===1?'lens':'lenses'):(cameraCount===1?'camera':'cameras')} selected`,()=>{
  const list=element('div','settings-monitor-devices');
  const knownDevices=new Map(props.devices.map(device=>[device.did,device]));
  const items=new Map<string,HTMLElement>();
  const appendDevice=(device:Device,pane:ReturnType<typeof monitorPanes>[number],excluded:boolean,homeId?:string,homeName?:string)=>{
   const title=pane.label?device.name+' · '+pane.label:device.name;
   const check=checkbox(`Monitor ${[homeName,title].filter(Boolean).join(' ')}`,!excluded,`monitor-device-${homeId??''}-${pane.id}`,checked=>{
   if(homeId)catalog?.select(homeId,pane.selection,!checked);
   else props.change({operation:'setMonitorExcluded',did:pane.selection,excluded:!checked,camera:device});
  });
   // Reuse artwork already loaded for this device without fetching full home cards.
   const known=knownDevices.get(device.did),artwork={...device,customIcon:device.customIcon??known?.customIcon,icon:device.icon??known?.icon,productIcon:device.productIcon??known?.productIcon};
   const description=homeName?`${homeName} ${device.roomName||'Unassigned'} ${device.online?'Online':'Offline'}`:`${device.roomName||'Unassigned'} · ${device.online?'Online':'Offline'}`;
   const name=element('strong','',title);name.setAttribute('aria-description',title);const copy=element('span','settings-device-name',name,element('small','',description));
   const row=element('label','settings-monitor-device',deviceArtwork(artwork,'settings-device-artwork'),copy,check);
   row.dataset.monitorOrderId=pane.id;items.set(pane.id,row);list.append(row);
  };
  for(const {home,device,pane,excluded} of rows)appendDevice(device,pane,excluded,home?.id,home?.name);
  const sorting=props.monitorOrder;
  if(sorting){
   const gesture=new MonitorReorder(list,{ids:()=>[...items.keys()],nodes:id=>items.has(id)?[items.get(id)!]:[],
    canStart:()=>sorting.enabled,ignore:'input,.ui-checkbox,button',scroll,
    commit:(before,_after,from,to)=>sorting.commit(before,from,to),ended:sorting.ended});
   sorting.mounted(gesture);
  }
  return list;
 },'',true),mediaControls());
 section('monitor','Monitor settings',monitorContent);
 }else{
 if(!panelView.listContext){panelView.listContext='hidden';panelView.expanded='hidden';}
 const hiddenCard=element('div','settings-groups');
 for(const[id,title,ids,operation,className]of[
  ['homeHidden','Hidden in Whole home only',preferences.homeHiddenDeviceIds??[],'setHomeHidden','home-hidden-devices'],
  ['hidden','Hidden devices',preferences.hiddenDeviceIds,'setHidden','hidden-devices'],
 ]as const){const count=ids.length+Number(id==='homeHidden'&&!!preferences.homeMonitorHidden);
  hiddenCard.append(disclosure(id,title,count,`${count} ${count===1?'item':'items'}`,()=>{
  const list=element('div',`settings-hidden-devices ${className}`);
  if(id==='homeHidden'&&preferences.homeMonitorHidden){
    const label=preferences.cameraGroupAllHomes?'whole-home monitor':'cameras';
    const restore=button('Unhide','settings-action',()=>props.change({operation:'setHomeMonitorHidden',value:false}));
    restore.setAttribute('aria-label','Unhide '+label);restore.dataset.focusKey='restore-home-monitor';
    list.append(element('div','settings-row hidden-device-row',
      element('span','device-artwork settings-device-artwork',officialIcon('home:camera-group')),
      element('div','settings-device-name',element('strong','',label)),restore));
  }
  for(const did of ids){const device=props.devices.find(d=>d.did===did),restore=button('Unhide','settings-action',()=>props.change({operation,did,hidden:false}));restore.setAttribute('aria-label',`${title}, unhide ${device?.name??'removed device'}`);restore.dataset.focusKey=`restore-${operation}-${did}`;
   const titleNode=element('strong','',device?.name??'Removed device');titleNode.setAttribute('aria-description',titleNode.textContent??'');
   const name=element('div','settings-device-name',titleNode,element('small','',device?`${device.roomName||'Unassigned'} · ${device.online?'Online':preferences.hideOffline?'Offline, hidden automatically':'Offline'}`:'This device is no longer in the current home'));
   const artwork=device?props.artwork(device):element('span','device-artwork',icon('device'));artwork.classList.add('settings-device-artwork');
   list.append(element('div','settings-row hidden-device-row',artwork,name,restore));}
  return list;
 },id==='homeHidden'?'Hidden only in the Whole home view and still shown in rooms':'Hidden in Whole home and in rooms; you can unhide them at any time'));}
 const rooms=props.hiddenRooms??[];
 if(props.restoreRoom)hiddenCard.append(disclosure('hiddenRooms','Hidden rooms',rooms.length,`${rooms.length} ${rooms.length===1?'item':'items'}`,()=>{
  const list=element('div','settings-hidden-devices');
  for(const room of rooms){
   const restore=button('Unhide','settings-action',()=>props.restoreRoom?.(room.id));
   restore.setAttribute('aria-label','Unhide room '+room.name);restore.dataset.focusKey=`restore-room-${room.id}`;
   list.append(element('div','settings-row hidden-device-row',
    element('div','settings-device-name',element('strong','',room.name)),restore));
  }
  return list;
 }));
 section('hidden',categories.find(item=>item.id==='hidden')!.title,hiddenCard);
 }
 // A metadata load can temporarily make the all-home list empty. Preserve the
 // user's disclosure state so the grouped list reappears when loading finishes.
 expand(category==='monitor'?panelView.expanded:panelView.expanded&&lists.get(panelView.expanded)?.count?panelView.expanded:undefined);
 return page;
}
