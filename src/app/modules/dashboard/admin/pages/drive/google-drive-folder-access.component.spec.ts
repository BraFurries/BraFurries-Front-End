import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { environment } from '../../../../../../environments/environment';
import { GoogleDriveFolderAccessComponent } from './google-drive-folder-access.component';

describe('GoogleDriveFolderAccessComponent',()=>{
  let fixture:ComponentFixture<GoogleDriveFolderAccessComponent>;
  let http:HttpTestingController;
  const root=environment.apiBaseUrl+'/user/me';
  const endpoint=root+'/platform-drive/folders/child_folder/access';
  beforeEach(async()=>{
    await TestBed.configureTestingModule({imports:[GoogleDriveFolderAccessComponent],
      providers:[provideHttpClient(),provideHttpClientTesting()]}).compileComponents();
    fixture=TestBed.createComponent(GoogleDriveFolderAccessComponent);
    http=TestBed.inject(HttpTestingController);
    fixture.componentRef.setInput('folderId','child_folder');
    fixture.detectChanges();
    http.expectOne(endpoint).flush([{principalType:'ROLE',principalId:5,permission:'VIEW'}]);
    http.expectOne(root+'/platform-access/people').flush([{userId:8,name:'Pessoa'}]);
    http.expectOne(root+'/platform-access/team-roles').flush([{roleId:5,name:'Marketing',active:true}]);
  });
  afterEach(()=>{fixture.destroy();http.verify();});

  it('lists configured grants before selecting a principal and supports editing and removal',()=>{
    const c=fixture.componentInstance;
    fixture.detectChanges();
    expect(c.selected).toBeNull();
    expect(c.configuredAccess.map(a=>a.option.key)).toEqual(['ROLE:5']);
    expect(fixture.nativeElement.textContent).toContain('Cargo — Marketing');
    expect(fixture.nativeElement.textContent).toContain('Visualizar arquivos');
    const edit=[...fixture.nativeElement.querySelectorAll('button')].find((b:any)=>b.textContent.includes('Editar acesso')) as HTMLButtonElement;
    edit.click();
    expect(c.selected?.key).toBe('ROLE:5');
    c.clearAccess();
    expect(c.dirty).toBeTrue();
    c.save();
    const req=http.expectOne(endpoint+'/ROLE/5');
    expect(req.request.body).toEqual({expected:['VIEW'],desired:[]});
    req.flush(null);
    fixture.detectChanges();
    expect(c.configuredAccess).toEqual([]);
    expect(fixture.nativeElement.textContent).toContain('Nenhuma concessão cadastrada');
  });

  it('keeps missing principals visible and allows revocation but not new grants',()=>{
    const c=fixture.componentInstance;
    c.load();
    http.expectOne(endpoint).flush([{principalType:'PERSON',principalId:99,permission:'VIEW'},{principalType:'ROLE',principalId:5,permission:'DOWNLOAD'}]);
    http.expectOne(root+'/platform-access/people').flush([]);
    http.expectOne(root+'/platform-access/team-roles').flush([{roleId:5,name:'Marketing',active:false}]);
    expect(c.configuredAccess.length).toBe(2);
    c.select('PERSON:99');
    expect(c.selected?.unavailable).toBeTrue();
    c.toggle('DOWNLOAD',true);
    expect([...c.draft]).toEqual(['VIEW']);
    c.clearAccess();
    c.save();
    http.expectOne(endpoint+'/PERSON/99').flush(null);
    expect(c.configuredAccess.map(a=>a.option.key)).toEqual(['ROLE:5']);
  });

  it('saves one atomic replacement and keeps external access independent',()=>{
    const c=fixture.componentInstance;
    c.select('ROLE:5');
    c.toggle('EXTERNAL_EDIT',true);
    http.expectNone(endpoint+'/ROLE/5');
    c.select('PERSON:8');
    expect(c.selected?.key).toBe('ROLE:5');
    c.save();
    const req=http.expectOne(endpoint+'/ROLE/5');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({expected:['VIEW'],desired:['VIEW','EXTERNAL_EDIT']});
    req.flush(null);
    expect(c.dirty).toBeFalse();
    c.select('PERSON:8');
    expect(c.draft.size).toBe(0);
  });

  it('retains draft on conflict and can discard it without writing',()=>{
    const c=fixture.componentInstance;
    c.select('ROLE:5');
    c.toggle('DOWNLOAD',true);
    c.save();
    http.expectOne(endpoint+'/ROLE/5').flush({}, {status:409,statusText:'Conflict'});
    expect(c.dirty).toBeTrue();
    expect(c.error).toContain('recarregue');
    c.discard();
    expect(c.dirty).toBeFalse();
    http.expectNone(endpoint+'/ROLE/5');
  });
});
