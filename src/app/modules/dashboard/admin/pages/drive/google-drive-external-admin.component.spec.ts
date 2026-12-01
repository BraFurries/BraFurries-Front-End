import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { BehaviorSubject } from 'rxjs';
import { environment } from '../../../../../../environments/environment';
import { UserService } from '../../../../../core/services/user.service';
import { GoogleDriveExternalAdminComponent } from './google-drive-external-admin.component';

describe('GoogleDriveExternalAdminComponent',()=>{
  let fixture:ComponentFixture<GoogleDriveExternalAdminComponent>;
  let http:HttpTestingController;
  let users:BehaviorSubject<{id:number}|null>;
  const url=environment.apiBaseUrl+'/user/me/platform-drive/admin/external-grants';
  const grant={id:'d15410a1-af3b-4d6f-9941-f8ade811b110',fileId:'file_123',userId:8,googleEmail:'member@gmail.com',
    role:'writer',status:'ACTIVE',expires:'2026-12-01T12:30:00Z',revocationRequested:false,canRequestRevocation:true,canVerifyAbsence:false};
  beforeEach(async()=>{
    users=new BehaviorSubject<{id:number}|null>({id:1});
    await TestBed.configureTestingModule({imports:[GoogleDriveExternalAdminComponent],
      providers:[provideHttpClient(),provideHttpClientTesting(),{provide:UserService,useValue:{user$:users}}]}).compileComponents();
    http=TestBed.inject(HttpTestingController);fixture=TestBed.createComponent(GoogleDriveExternalAdminComponent);
  });
  afterEach(()=>{fixture.destroy();http.verify();});
  function open(){
    fixture.detectChanges();http.expectOne(url+'/capability').flush({enabled:true});
    http.expectOne(url).flush({items:[grant],nextCursor:null});
  }
  it('asks before revocation and shows pending, not confirmed removal',()=>{
    open();const c=fixture.componentInstance;
    spyOn(window,'confirm').and.returnValues(false,true);
    c.act(c.items[0],'revoke');http.expectNone(url+'/'+grant.id+'/revoke');
    c.act(c.items[0],'revoke');
    http.expectOne(url+'/'+grant.id+'/revoke').flush({status:'REVOCATION_REQUESTED'});
    http.expectOne(url).flush({items:[{...grant,revocationRequested:true,canRequestRevocation:false}],nextCursor:null});
    expect(c.label(c.items[0])).toBe('Revogação solicitada');
    expect(c.notice).toContain('Aguarde a confirmação');
  });
  it('does not call an unsupported action and clears records after account switch',()=>{
    open();const c=fixture.componentInstance;const item=c.items[0];
    c.act(item,'verify-absence');http.expectNone(url+'/'+grant.id+'/verify-absence');
    users.next({id:2});expect(c.items).toEqual([]);
    http.expectOne(url+'/capability').flush({}, {status:403,statusText:'Forbidden'});
    c.act(item,'revoke');http.expectNone(url+'/'+grant.id+'/revoke');
    expect(c.enabled).toBeFalse();
  });
  it('does not query grants if administration is disabled',()=>{
    fixture.detectChanges();http.expectOne(url+'/capability').flush({enabled:false});
    http.expectNone(url);expect(fixture.componentInstance.enabled).toBeFalse();
  });
});
