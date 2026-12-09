import type {AppError} from './types';
import {cameraDiagnosticMessage} from './camera-diagnostic';

export type PlaybackFailure='network'|'format'|'decode'|'unsupported'|'timeout'|'start'|'policy'|'runtime'|'render';
export const DECODER_WAITING='Waiting for video decoder…';

export function systemPlaybackFailure(code:number|undefined):PlaybackFailure|undefined{
 switch(code){case 2:return 'network';case 3:return 'decode';case 4:return 'unsupported';}
}

export function playbackMessage(kind:PlaybackFailure):string{
 return {network:'The video connection dropped. Please try again.',format:'Video data format error. Please try again.',decode:'The video data cannot be decoded. Please try again.',unsupported:'The video player component is unavailable. Please try again.',timeout:'Video loading timed out. Please try again.',start:'The video player cannot start. Please try again.',policy:'The system blocked autoplay. Click to play.',runtime:'Compatibility playback needs an updated Microsoft Edge WebView2 Runtime.',render:'The video decoded but cannot be displayed.'}[kind];
}

export function playbackIssue(kind:PlaybackFailure):AppError{
 const transient=kind==='timeout'||kind==='network';
 const kinds:Partial<Record<PlaybackFailure,string>>={
  timeout:'videoPresentationTimeout',network:'videoNetwork',render:'videoRender',
  runtime:'videoRuntime',start:'videoDecoderStart',
 };
 return {kind:kinds[kind]??'videoDecode',message:playbackMessage(kind),retryable:transient};
}

export function cameraViewMessage(issue:AppError|undefined,fallback:string):string{
 if(!issue)return fallback;
 const diagnostic=cameraDiagnosticMessage(issue.kind,issue.cameraDiagnostic);
 if(diagnostic)return diagnostic;
 switch(issue.kind){
  case 'videoUnsupported':return 'This device has no available live video protocol.';
  case 'videoProtocolUnsupported':return 'This camera\'s video transport protocol is not supported yet.';
  case 'videoNegotiationInvalid':return 'The Xiaomi service returned invalid video connection details.';
  case 'videoCloudNetwork':case 'network':return 'Cannot reach the Xiaomi service to get video.';
  case 'videoCloudService':return 'The Xiaomi video service is unavailable right now.';
  case 'videoCloudRejected':return 'The Xiaomi service rejected the video request.';
  case 'videoAuthRejected':return 'The camera rejected this video session.';
  case 'videoAuthTimeout':return 'Camera video authentication timed out.';
  case 'videoCodecUnsupported':return 'This lens\'s video codec is not supported yet.';
  case 'videoLensChannelUnsupported':return 'This lens\'s video channel is not supported yet.';
  case 'videoProtocol':case 'videoPacketLoss':return 'Camera video data is incomplete.';
  case 'videoReadTimeout':return 'Reading camera video timed out.';
  case 'cameraInUse':return 'The camera is playing in another window.';
  case 'videoQualityRestore':return 'No video arrived in the selected quality.';
  case 'videoTransportUnavailable':return 'No camera video connection is available.';
  case 'videoConnectTimeout':return 'Connecting to the camera timed out.';
  case 'videoRelayDiscovery':case 'videoRelayTimeout':return 'The Xiaomi remote video server returned no camera connection details.';
  case 'videoRelayRejected':return 'The Xiaomi remote video server rejected the connection to this camera.';
  case 'videoPunchTimeout':return 'The camera did not complete the remote video handshake. Make sure the camera is online.';
  case 'videoDecode':return 'The video cannot be decoded.';
  case 'videoRender':return 'The video decoded but cannot be displayed.';
  case 'videoRuntime':return playbackMessage('runtime');
  case 'videoDecoderStart':return playbackMessage('start');
  case 'videoInputTimeout':return 'Timed out waiting for the camera\'s first frame.';
  case 'videoFrameTimeout':return 'No playable video frames received yet.';
  case 'videoPresentationTimeout':return 'Video data arrived but could not be displayed.';
  case 'videoNetwork':case 'videoDisconnected':case 'videoLensDisconnected':return 'The camera video connection dropped.';
  case 'authExpired':return 'Your sign-in has expired. Please scan the QR code to sign in again.';
  case 'forbidden':case 'permission':case 'permissionDenied':case 'readOnly':return 'This account is not allowed to view this camera.';
  default:return fallback;
 }
}

export function decoderRuntimeMissing(error:unknown):boolean{return (error as {kind?:string}|undefined)?.kind==='decodeRuntime';}

export function playFailure(error:unknown,code?:number):PlaybackFailure|undefined{
 const name=(error as {name?:string}|null)?.name;
 if(name==='AbortError')return;
 if(name==='NotAllowedError')return 'policy';
 return systemPlaybackFailure(code)??(name==='NotSupportedError'?'unsupported':'start');
}

export function canUseSoftware(kind:PlaybackFailure):boolean{return kind==='decode'||kind==='unsupported';}
