import {element,button} from './dom';
import type {AppError,QrView} from '../types';
import {qrImage} from './qr-image';

export interface LoginPageProps {
  qrState:string;qr?:QrView;error?:AppError;
  startQr:()=>void;cancelQr:()=>void;
  openDevices?:()=>void;
  region:string;regions:[string,string][];selectRegion:(region:string)=>void;
}
function regionPicker(p:LoginPageProps):HTMLElement {
  const select=element('select','account-region-select');select.setAttribute('aria-label','Region');
  for(const[value,label]of p.regions){const option=element('option','',label);option.value=value;select.append(option);}
  select.value=p.region;select.disabled=p.qrState==='loading'||p.qrState==='ready';
  select.addEventListener('change',()=>p.selectRegion(select.value));
  return element('label','account-region',element('span','','Region'),select);
}
function qrIcon():SVGSVGElement {
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 32 32');svg.setAttribute('aria-hidden','true');
  svg.innerHTML='<g fill="none" stroke="currentColor" stroke-width="3"><path d="M3 3h9v9H3zM20 3h9v9h-9zM3 20h9v9H3zM20 18v6h9v5h-9M28 17v2"/></g>';
  return svg;
}
export function loginPage(p:LoginPageProps):HTMLElement {
  const root=element('main','login-screen account-login');
  const art=element('aside','account-art');art.setAttribute('aria-hidden','true');
  const content=element('section','account-layout');
  const card=element('section','account-login-content');card.setAttribute('aria-label','Scan to sign in');
  const qr=element('div','account-qr',element('h2','','Scan to sign in'));
  const imageBox=element('div','account-qr-image-box');imageBox.setAttribute('aria-live','polite');
  if(p.qrState==='ready'&&p.qr){
    imageBox.append(qrImage(p.qr.qrDataUrl));
  }else imageBox.append(qrIcon(),element('span','',p.qrState==='loading'?'Getting QR code…':p.qrState==='expired'?'QR code expired':'Get sign-in QR code'));
  qr.append(regionPicker(p),imageBox);
  if(p.qrState==='ready')qr.append(element('p','account-scan-status','Waiting for scan confirmation'),button('Refresh QR code','account-primary login-action',p.startQr));
  else{
    const start=button(p.qrState==='expired'||p.qrState==='error'?'Get a new QR code':'Get sign-in QR code','account-primary login-action',p.startQr);
    start.disabled=p.qrState==='loading';qr.append(start);
  }
  if(p.qrState==='ready'||p.qrState==='loading')qr.append(button('Cancel sign-in','account-cancel',p.cancelQr));
  card.append(qr);
  if(p.error){const error=element('p','account-error',p.error.message);error.setAttribute('role','alert');card.append(error)}
  if(p.openDevices){
    const devices=element('nav','peripheral-login-rooms',button('Devices','button button-secondary',p.openDevices));
    devices.setAttribute('aria-label','Devices');card.append(devices);
  }
  content.append(card);root.append(art,content);return root;
}
