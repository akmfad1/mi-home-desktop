import {describe,it,expect} from 'vitest';
import {updateCheckMessage} from './update-feedback';
import type {AppUpdateStatus} from './application-settings';
describe('explicit update check feedback',()=>{
 const state=(state:AppUpdateStatus['state'],latestVersion:string|null=null)=>({state,latestVersion}) as AppUpdateStatus;
 it('reports current, new version and failure without backend prose',()=>{
  expect(updateCheckMessage(state('current'))).toBe('You have the latest version.');
  expect(updateCheckMessage(state('available','v1.0.1'))).toBe('Version v1.0.1 is available.');
  expect(updateCheckMessage(state('error'))).toBe('Checking for updates failed. Please try again.');
 });
 it('does not turn progress or empty versions into completion notifications',()=>{
  for(const value of ['idle','checking','downloading','ready','installing'] as const)expect(updateCheckMessage(state(value))).toBeUndefined();
  expect(updateCheckMessage(state('available'))).toBeUndefined();
 });
});
