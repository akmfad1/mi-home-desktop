import type {DesktopPadding} from '../desktop-widgets';

export type SettingsList='monitor'|'homeHidden'|'hidden'|'hiddenRooms';
export const settingsCategories=[
 {id:'application',title:'App and startup',home:false},
 {id:'display',title:'Display and arrangement',home:true},
 {id:'desktop',title:'Desktop cards',home:false},
 {id:'monitor',title:'Monitor settings',home:false},
 {id:'network',title:'Network',home:false},
 {id:'mcp',title:'MCP',home:false},
 {id:'plugins',title:'Plugins',home:false},
 {id:'hidden',title:'Hidden',home:true},
 {id:'about',title:'About',home:false},
]as const;
export type SettingsCategory=typeof settingsCategories[number]['id'];
/** Transient UI only: never serialize with home or media preferences. */
export interface SettingsPanelState{desktopPaddingDrafts?:Map<string,DesktopPadding>;selectedDesktopDisplayId?:string;expanded?:SettingsList;listContext?:string;scrollTop:number;focusKey:string;focusFallback?:string;focusAlternatives?:string[];inputDrafts?:Record<string,{value:string;baseline:string}>}
export interface SettingsViewState{category:SettingsCategory;panels:Record<SettingsCategory,SettingsPanelState>;sidebarScrollTop:number;focusKey:string}
export function createSettingsViewState(category:SettingsCategory='application'):SettingsViewState{
 const panels=Object.fromEntries(settingsCategories.map(({id})=>[id,{scrollTop:0,focusKey:`settings-section-${id}`}]))as Record<SettingsCategory,SettingsPanelState>;
 return{category,panels,sidebarScrollTop:0,focusKey:`settings-nav-${category}`};
}
interface SettingsOwner{view:SettingsViewState;category:SettingsCategory;panel:SettingsPanelState}
const owners=new WeakMap<HTMLElement,SettingsOwner>();
export function bindSettingsView(page:HTMLElement,view:SettingsViewState):void{
 const owner={view,category:view.category,panel:view.panels[view.category]};
 owners.set(page,owner);
 page.addEventListener('focusin',()=>rememberSettingsFocus(page,owner));
}
function rememberSettingsFocus(page:HTMLElement,owner:SettingsOwner):void{
 const active=document.activeElement;if(!(active instanceof HTMLElement)||!page.contains(active)||!active.dataset.focusKey)return;
 owner.view.focusKey=active.dataset.focusKey;if(!active.closest('.settings-scroll'))return;
 const view=owner.panel;view.focusKey=active.dataset.focusKey;view.focusFallback=active.closest<HTMLElement>('[data-settings-focus-group]')?.dataset.settingsFocusGroup;
 const panel=active.closest('.settings-list-panel'),controls=panel?[...panel.querySelectorAll<HTMLElement>('[data-focus-key]')]:[],index=controls.indexOf(active);
 view.focusAlternatives=index<0?[]:[...controls.slice(index+1),...controls.slice(0,index).reverse()].map(node=>node.dataset.focusKey!);
}
export function captureSettingsView(root:ParentNode,view:SettingsViewState):void{
 const page=root.querySelector<HTMLElement>('.settings-page'),owner=page&&owners.get(page);if(!page||owner?.view!==view)return;
 owner.panel.scrollTop=page.querySelector('.settings-scroll')?.scrollTop??owner.panel.scrollTop;
 // Desktop padding owns per-screen drafts; a second generic copy could revive a reset value.
 for(const input of page.querySelectorAll<HTMLInputElement>('input.settings-number[data-focus-key]')){if(input.closest('.settings-desktop-layout'))continue;const key=input.dataset.focusKey!;if(input.value!==input.defaultValue)(owner.panel.inputDrafts??={})[key]={value:input.value,baseline:input.defaultValue};else if(owner.panel.inputDrafts)delete owner.panel.inputDrafts[key];}
 view.sidebarScrollTop=page.querySelector('.settings-sidebar')?.scrollTop??view.sidebarScrollTop;
 rememberSettingsFocus(page,owner);
}
export function restoreSettingsView(root:ParentNode,view:SettingsViewState):void{
 const page=root.querySelector<HTMLElement>('.settings-page'),owner=page&&owners.get(page);if(!page||owner?.view!==view)return;
 const panel=owner.panel,scroll=page.querySelector<HTMLElement>('.settings-scroll'),sidebar=page.querySelector<HTMLElement>('.settings-sidebar');if(scroll)scroll.scrollTop=panel.scrollTop;if(sidebar)sidebar.scrollTop=view.sidebarScrollTop;
 for(const input of page.querySelectorAll<HTMLInputElement>('input.settings-number[data-focus-key]')){if(input.closest('.settings-desktop-layout'))continue;const key=input.dataset.focusKey!,draft=panel.inputDrafts?.[key];if(draft){if(draft.baseline===input.defaultValue)input.value=draft.value;else delete panel.inputDrafts![key];}}
 // Screen settings arrive asynchronously; wait for their controls before resolving saved focus.
 if(page.querySelector('.settings-desktop-layout[data-loading=true]'))return;
 const controls=[...page.querySelectorAll<HTMLElement>('[data-focus-key]')],available=(node:HTMLElement)=>!node.closest('[hidden]')&&!node.matches(':disabled');
 const byKey=(key?:string)=>controls.find(node=>node.dataset.focusKey===key&&available(node)),saved=byKey(view.focusKey);
 const neighbor=panel.focusAlternatives?.map(key=>byKey(key)).find(node=>!!node);
 const target=saved??neighbor??byKey(panel.focusFallback)??byKey(`settings-section-${owner.category}`)??byKey(`settings-nav-${owner.category}`);
 target?.focus({preventScroll:true});if(!saved&&target)target.scrollIntoView({block:'nearest',inline:'nearest'});
 if(scroll)panel.scrollTop=scroll.scrollTop;if(sidebar)view.sidebarScrollTop=sidebar.scrollTop;
}
