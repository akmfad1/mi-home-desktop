import type {AppUpdateStatus} from './application-settings';
export function updateCheckMessage(status:AppUpdateStatus):string|undefined{
 if(status.state==='current')return 'You have the latest version.';
 if(status.state==='available'&&status.latestVersion)return `Version v${status.latestVersion.replace(/^v/,'')} is available.`;
 if(status.state==='error')return 'Checking for updates failed. Please try again.';
}
