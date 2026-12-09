import type {CameraDiagnostic} from './types';

const labels:Record<CameraDiagnostic['stage'], string> = {
 spec:'Could not read the camera description',
 power:'Could not read the camera sleep state',
 homeInventory:'Could not read the home camera list',
 sharedInventory:'Could not read the shared camera list',
 negotiation:'Xiaomi video negotiation failed',
 transport:'Camera video transport connection failed',
 mediaPacket:'Invalid camera video packet format',
};

export function parseCameraDiagnostic(value:unknown):CameraDiagnostic|undefined {
 if(!value||typeof value!=='object')return;
 const {stage,businessCode,protocolId}=value as Record<string,unknown>;
 if(typeof stage!=='string'||!Object.hasOwn(labels,stage))return;
 const result:CameraDiagnostic={stage:stage as CameraDiagnostic['stage']};
 if(typeof businessCode==='number'&&Number.isSafeInteger(businessCode)&&businessCode!==0)result.businessCode=businessCode;
 if(stage==='negotiation'&&typeof protocolId==='number'&&Number.isInteger(protocolId)&&protocolId>=1&&protocolId<=255)result.protocolId=protocolId;
 return result;
}

export function cameraDiagnosticMessage(kind:string,value:unknown):string|undefined {
 const diagnostic=parseCameraDiagnostic(value);
 if(!diagnostic)return;
 const {stage,businessCode,protocolId}=diagnostic;
 if(protocolId!==undefined)return `Video transport protocol not supported yet (protocol ${protocolId}).`;
 const title=stage==='negotiation'&&kind==='videoCloudRejected'?'Video negotiation was rejected'
  :stage==='negotiation'&&kind==='videoNegotiationInvalid'?'The Xiaomi service returned invalid video connection details'
  :labels[stage];
 return businessCode===undefined?`${title}.`:`${title} (code ${businessCode}).`;
}
