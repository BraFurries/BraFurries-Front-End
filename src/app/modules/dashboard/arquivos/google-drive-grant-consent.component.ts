import { AfterViewInit, Component, ElementRef, EventEmitter, Input, NgZone, OnDestroy, Output, ViewChild } from '@angular/core';
import { DriveEditorChallenge } from '../../../core/services/google-drive-browser.service';

interface GoogleIdentity {
  initialize(options:{
    client_id:string;nonce:string;login_hint:string;auto_select:boolean;ux_mode:'popup';
    callback:(response:{credential?:string})=>void;
  }):void;
  renderButton(host:HTMLElement,options:{theme:'outline';size:'large';text:'continue_with';locale:string}):void;
}
type GoogleWindow=Window & {google?:{accounts?:{id?:GoogleIdentity}}};
let loading:Promise<void>|undefined;

function loadIdentity(doc:Document):Promise<void>{
  const w=doc.defaultView as GoogleWindow|null;
  if(w?.google?.accounts?.id)return Promise.resolve();
  if(!w)return Promise.reject(new Error('Google indisponível'));
  if(!loading){
    loading=new Promise<void>((resolve,reject)=>{
      const script=doc.createElement('script');
      script.async=true;script.src='https://accounts.google.com/gsi/client';
      const fail=()=>{w.clearTimeout(timer);script.remove();reject(new Error('Google indisponível'));};
      const timer=w.setTimeout(fail,15000);
      script.onerror=fail;
      script.onload=()=>{
        w.clearTimeout(timer);
        if(w.google?.accounts?.id)resolve();else fail();
      };
      doc.head.appendChild(script);
    }).catch(error=>{loading=undefined;throw error;});
  }
  return loading;
}

export function validEditorChallenge(value:DriveEditorChallenge):boolean{
  const expires=Date.parse(value.expires);
  return /^[A-Za-z0-9_-]{43}$/.test(value.nonce)&&/^[A-Za-z0-9._-]+\.apps\.googleusercontent\.com$/.test(value.clientId)&&
    /^[a-z0-9.]+@gmail\.com$/i.test(value.googleEmail)&&Number.isFinite(expires)&&expires>Date.now();
}

/** Explicit Google button, no One Tap or implicit session changes. */
@Component({
  standalone:true,
  selector:'app-google-drive-grant-consent',
  template:`<div #buttonHost class="min-h-10" aria-label="Confirmar conta Google"></div>`
})
export class GoogleDriveGrantConsentComponent implements AfterViewInit,OnDestroy {
  @Input({required:true}) challenge!:DriveEditorChallenge;
  @Output() credential=new EventEmitter<string>();
  @Output() failed=new EventEmitter<void>();
  @ViewChild('buttonHost',{static:true}) host!:ElementRef<HTMLElement>;
  private closed=false;
  private emitted=false;
  constructor(private readonly zone:NgZone){}
  ngAfterViewInit():void {
    const c=this.challenge;
    if(!c||!validEditorChallenge(c)){this.fail();return;}
    const node=this.host.nativeElement;
    const doc=node.ownerDocument;
    loadIdentity(doc).then(()=>{
      if(this.closed)return;
      if(!validEditorChallenge(c)){this.fail();return;}
      const google=(doc.defaultView as GoogleWindow|null)?.google?.accounts?.id;
      if(!google){this.fail();return;}
      google.initialize({client_id:c.clientId,nonce:c.nonce,login_hint:c.googleEmail,
        auto_select:false,ux_mode:'popup',callback:response=>{
          if(this.closed||this.emitted)return;
          if(!validEditorChallenge(c)||typeof response.credential!=='string'||
             !response.credential||response.credential.length>12000){this.fail();return;}
          this.emitted=true;
          this.zone.run(()=>{if(!this.closed)this.credential.emit(response.credential!);});
        }});
      google.renderButton(node,{theme:'outline',size:'large',text:'continue_with',locale:'pt-BR'});
    }).catch(()=>this.fail());
  }
  private fail():void {
    if(this.closed||this.emitted)return;
    this.emitted=true;this.zone.run(()=>{if(!this.closed)this.failed.emit();});
  }
  ngOnDestroy():void {
    this.closed=true;
    // Ignore any callback from a popup opened before the component was removed.
    this.host?.nativeElement.replaceChildren();
  }
}
