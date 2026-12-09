import {expect,it} from 'vitest';
import {normalizeError} from './logic';
import {cameraViewMessage} from './playback-error';

it.each([
 ['cloud',{stage:'power',businessCode:-6},'Could not read the camera sleep state (code -6).'],
 ['videoCloudRejected',{stage:'negotiation',businessCode:-6},'Video negotiation was rejected (code -6).'],
 ['videoProtocolUnsupported',{stage:'negotiation',protocolId:6},'Video transport protocol not supported yet (protocol 6).'],
 ['protocol',{stage:'mediaPacket'},'Invalid camera video packet format.'],
])('shows camera diagnostics for %s through IPC normalization and direct events', (kind,cameraDiagnostic,expected)=>{
 const error={kind,message:'private token and address',retryable:false,cameraDiagnostic};
 expect(cameraViewMessage(normalizeError(JSON.stringify(error)),'fallback')).toBe(expected);
 expect(cameraViewMessage(normalizeError(error),'fallback')).toBe(expected);
});

it('drops unknown metadata and never takes a code from the raw message',()=>{
 const malformed={kind:'protocol',retryable:false,message:'token=fixture code -6',cameraDiagnostic:{stage:'power',businessCode:'-6',protocolId:6,uid:'private'}};
 const issue=normalizeError(malformed);
 expect(issue.cameraDiagnostic).toEqual({stage:'power'});
 expect(cameraViewMessage(issue,'fallback')).toBe('Could not read the camera sleep state.');
 expect(cameraViewMessage(normalizeError({...malformed,cameraDiagnostic:{stage:'__proto__',businessCode:-6}}),'fallback')).toBe('fallback');
});
