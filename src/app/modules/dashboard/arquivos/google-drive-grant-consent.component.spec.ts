import { ComponentFixture, fakeAsync, flushMicrotasks, TestBed } from '@angular/core/testing';
import { GoogleDriveGrantConsentComponent, validEditorChallenge } from './google-drive-grant-consent.component';

describe('GoogleDriveGrantConsentComponent',()=>{
  let fixture:ComponentFixture<GoogleDriveGrantConsentComponent>;
  const w=window as Window & {google?:unknown};
  let previous:unknown;
  let callback:((r:{credential?:string})=>void)|undefined;
  const challenge=()=>({nonce:'A'.repeat(43),clientId:'test.apps.googleusercontent.com',
    googleEmail:'member@gmail.com',expires:new Date(Date.now()+300000).toISOString()});
  beforeEach(async()=>{
    previous=w.google;callback=undefined;
    w.google={accounts:{id:{
      initialize:(options:{callback:(r:{credential?:string})=>void})=>{callback=options.callback;},
      renderButton:()=>{}
    }}};
    await TestBed.configureTestingModule({imports:[GoogleDriveGrantConsentComponent]}).compileComponents();
    fixture=TestBed.createComponent(GoogleDriveGrantConsentComponent);
    fixture.componentRef.setInput('challenge',challenge());
  });
  afterEach(()=>{w.google=previous;});
  it('emits at most one credential from the Google confirmation',fakeAsync(()=>{
    const emitted=jasmine.createSpy('credential');
    fixture.componentInstance.credential.subscribe(emitted);
    fixture.detectChanges();flushMicrotasks();
    expect(callback).toBeDefined();
    callback?.({credential:'test-token'});callback?.({credential:'another-token'});
    expect(emitted).toHaveBeenCalledOnceWith('test-token');
  }));
  it('ignores a delayed callback after navigation',fakeAsync(()=>{
    const emitted=jasmine.createSpy('credential');
    fixture.componentInstance.credential.subscribe(emitted);
    fixture.detectChanges();flushMicrotasks();fixture.destroy();
    callback?.({credential:'test-token'});
    expect(emitted).not.toHaveBeenCalled();
  }));
  it('rejects malformed or expired challenges',()=>{
    expect(validEditorChallenge(challenge())).toBeTrue();
    expect(validEditorChallenge({...challenge(),nonce:'invalid'})).toBeFalse();
    expect(validEditorChallenge({...challenge(),expires:new Date(Date.now()-1).toISOString()})).toBeFalse();
  });
});
