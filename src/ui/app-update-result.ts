import {mountModal,dialogActions} from '../ui-kit/overlays/modal';
import {isTauri} from '@tauri-apps/api/core';
import {api} from '../api';
import {button,element} from './dom';
import './app-update-result.css';

let opened=false;
/** A separate portal survives the home/settings/monitor render lifecycle. */
export async function showAppUpdateResult():Promise<void>{
 if(!isTauri()||opened)return;
 let result;try{result=await api.appUpdateResult();}catch{return;}
 if(!result||opened)return;opened=true;
 const root=document.getElementById('app'),wasInert=root?.inert??false,previous=document.activeElement;
 if(root)root.inert=true;
 const overlay=element('div','app-update-backdrop'),dialog=element('section','app-update-dialog');
 const title=element('h2','',`Updated to v${result.version}`);title.id='app-update-result-title';
 dialog.append(element('header','app-update-result-heading',title,element('p','',`Updated from v${result.previousVersion} to v${result.version}`)));
 const content=element('div','app-update-result-content');
 content.append(element('h3','',`v${result.version}`));
 const lines=result.notes.split(/\r?\n/).map(line=>line.trim()).filter(Boolean);
 for(const line of lines){
  if(/^#{1,3}\s/.test(line))continue;
  const text=line.replace(/^[-*]\s+/,'').replace(/\*\*(.*?)\*\*/g,'$1');
  const match=/^(新增|修复|改进|优化)[：:\s]?(.*)$/.exec(text);
  if(match)content.append(element('div','app-update-change',element('span','app-update-change-kind',match[1]),element('p','',match[2])));
  else content.append(element('p','app-update-change-text',text));
 }
 if(!lines.length)content.append(element('p','app-update-change-text','The update is complete. You can view the full release notes.'));
 dialog.append(content);
 const error=element('p','app-update-result-error');error.hidden=true;error.setAttribute('role','alert');
 let pending=false;
 let resolveClosed:()=>void=()=>{};
 const closed=new Promise<void>(resolve=>{resolveClosed=resolve;});
 const dismiss=async()=>{
  if(pending)return;pending=true;ack.disabled=true;
  try{await api.acknowledgeAppUpdate(result.id);overlay.remove();if(root)root.inert=wasInert;if(previous instanceof HTMLElement&&previous.isConnected)previous.focus({preventScroll:true});resolveClosed();}
  catch{error.textContent='Could not save the read state. Please try again.';error.hidden=false;}
  finally{pending=false;ack.disabled=false;}
 };
 const details=button('View full release notes','app-update-result-button',()=>{void api.openAppReleaseNotes().catch(()=>{error.textContent='Could not open the release notes. Please try again later.';error.hidden=false;});});
 const ack=button('Got it','app-update-result-button app-update-result-primary',()=>{void dismiss();});
 dialog.append(element('footer','app-update-result-footer',error,dialogActions([details,ack],'app-update-result-actions','div')));
 mountModal({dialog,backdrop:overlay,close:()=>{void dismiss();},labelledBy:title.id,dismissBackdrop:false,dismissible:()=>!pending});
 document.body.append(overlay);
 return closed;
}
