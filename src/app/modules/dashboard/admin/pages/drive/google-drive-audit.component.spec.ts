import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { BehaviorSubject } from 'rxjs';
import { environment } from '../../../../../../environments/environment';
import { UserService } from '../../../../../core/services/user.service';
import { GoogleDriveAuditComponent } from './google-drive-audit.component';

describe('GoogleDriveAuditComponent',()=>{
  let fixture:ComponentFixture<GoogleDriveAuditComponent>;
  let http:HttpTestingController;
  let users:BehaviorSubject<{id:number}|null>;
  const url=environment.apiBaseUrl+'/user/me/platform-drive/admin/audit';
  const asOf='2026-12-01T12:00:00Z';
  const entry={category:'RENAME',kind:'STATE',action:'RENAME',status:'PENDING',actorUserId:8,
    resourceId:'file_123',detail:'a → b',occurredAt:asOf};
  beforeEach(async()=>{
    users=new BehaviorSubject<{id:number}|null>({id:1});
    await TestBed.configureTestingModule({imports:[GoogleDriveAuditComponent],
      providers:[provideHttpClient(),provideHttpClientTesting(),{provide:UserService,useValue:{user$:users}}]}).compileComponents();
    http=TestBed.inject(HttpTestingController);fixture=TestBed.createComponent(GoogleDriveAuditComponent);
  });
  afterEach(()=>{fixture.destroy();http.verify();});
  it('filters and paginates audit records without treating pending operations as completed',()=>{
    fixture.detectChanges();http.expectOne(url+'/capability').flush({enabled:true});
    http.expectOne(r=>r.url===url&&r.params.get('category')==='ALL').flush({items:[entry],nextOffset:50,asOf});
    const c=fixture.componentInstance;
    expect(c.items[0].status).toBe('PENDING');expect(c.label('PENDING')).toBe('Pendente');
    c.load(50);http.expectOne(r=>r.url===url&&r.params.get('offset')==='50'&&r.params.get('asOf')===asOf)
      .flush({items:[],nextOffset:null,asOf});
    c.setCategory('TRASH');http.expectOne(r=>r.url===url&&r.params.get('category')==='TRASH'&&r.params.get('offset')==='0'&&!r.params.has('asOf'))
      .flush({items:[],nextOffset:null,asOf});
  });
  it('clears audit records after account change and does not expose them to non-owners',()=>{
    fixture.detectChanges();http.expectOne(url+'/capability').flush({enabled:true});
    http.expectOne(r=>r.url===url).flush({items:[entry],nextOffset:null,asOf});
    users.next({id:2});expect(fixture.componentInstance.items).toEqual([]);
    http.expectOne(url+'/capability').flush({}, {status:403,statusText:'Forbidden'});
    expect(fixture.componentInstance.enabled).toBeFalse();http.expectNone(r=>r.url===url);
  });
  it('does not query records when disabled',()=>{
    fixture.detectChanges();http.expectOne(url+'/capability').flush({enabled:false});
    http.expectNone(r=>r.url===url);
  });
});
