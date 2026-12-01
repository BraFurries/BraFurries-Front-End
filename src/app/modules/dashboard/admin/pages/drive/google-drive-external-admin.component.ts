import { CommonModule } from '@angular/common';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Component, OnInit, OnDestroy } from '@angular/core';
import { Subject, distinctUntilChanged, map, takeUntil } from 'rxjs';
import { environment } from '../../../../../../environments/environment';
import { UserService } from '../../../../../core/services/user.service';

interface ExternalGrant {
  id:string;fileId:string;userId:number;googleEmail:string;role:string;status:string;
  expires:string;revocationRequested:boolean;canRequestRevocation:boolean;canVerifyAbsence:boolean;
}
interface GrantPage {items:ExternalGrant[];nextCursor:string|null;}

@Component({
  standalone:true,
  selector:'app-google-drive-external-admin',
  imports:[CommonModule],
  template:`
    <section class="rounded-xl border p-4 space-y-3">
      <h3 class="font-bold">Acessos externos</h3>
      <p class="text-sm text-gray-600">Concessões temporárias da conexão institucional atual. A revogação encerra a concessão, mas não altera a política da equipe.</p>
      <p *ngIf="error" role="alert" class="text-sm text-red-700">{{error}}</p>
      <p *ngIf="notice" role="status" class="text-sm">{{notice}}</p>
      <p *ngIf="!enabled && !busy && !error" class="text-sm text-gray-600">Administração de acessos externos desabilitada.</p>
      <div *ngIf="enabled" class="space-y-3">
        <button type="button" [disabled]="busy" (click)="load()" class="rounded border px-3 py-2 text-sm">Atualizar</button>
        <p *ngIf="busy" role="status" class="text-sm">Consultando acessos...</p>
        <p *ngIf="!busy && !error && !items.length" class="text-sm text-gray-600">Nenhuma concessão pendente ou ativa nesta página.</p>
        <ul *ngIf="items.length" class="divide-y border rounded-lg">
          <li *ngFor="let item of items" class="p-3 space-y-2">
            <div class="flex flex-wrap justify-between gap-2">
              <div class="min-w-0">
                <p class="font-semibold break-all">{{item.googleEmail}}</p>
                <p class="text-xs text-gray-600">Membro #{{item.userId}} · {{item.role==='writer'?'Editor':'Leitor'}}</p>
              </div>
              <span class="text-sm font-semibold">{{label(item)}}</span>
            </div>
            <p class="text-xs text-gray-600 break-all">Arquivo: {{item.fileId}}</p>
            <p class="text-xs text-gray-600">Validade: {{item.expires | date:'dd/MM/yyyy HH:mm'}}</p>
            <p *ngIf="item.status==='RECONCILE_REQUIRED'" class="text-sm text-amber-800">Resultado incerto. Nenhuma permissão desconhecida será removida automaticamente.</p>
            <div class="flex flex-wrap gap-2">
              <button *ngIf="item.canRequestRevocation" type="button" [disabled]="busy" (click)="act(item,'revoke')" class="rounded border px-3 py-2 text-sm text-red-700">Solicitar revogação</button>
              <button *ngIf="item.canVerifyAbsence" type="button" [disabled]="busy" (click)="act(item,'verify-absence')" class="rounded border px-3 py-2 text-sm">Verificar ausência</button>
            </div>
          </li>
        </ul>
        <button *ngIf="nextCursor" type="button" [disabled]="busy" (click)="load(nextCursor)" class="rounded border px-3 py-2 text-sm">Próxima página</button>
      </div>
    </section>`
})
export class GoogleDriveExternalAdminComponent implements OnInit,OnDestroy {
  private readonly endpoint=environment.apiBaseUrl+'/user/me/platform-drive/admin/external-grants';
  private readonly destroyed$=new Subject<void>();
  private readonly cancel$=new Subject<void>();
  private generation=0;
  private actor:number|null=null;
  enabled=false;busy=false;error='';notice='';
  items:ExternalGrant[]=[];nextCursor:string|null=null;
  constructor(private readonly http:HttpClient,private readonly users:UserService){}
  ngOnInit():void{
    this.users.user$.pipe(map(u=>u?.id??null),distinctUntilChanged(),takeUntil(this.destroyed$)).subscribe(actor=>{
      this.reset();this.actor=actor;
      if(actor===null)return;
      const generation=this.generation;this.busy=true;
      this.http.get<{enabled:boolean}>(this.endpoint+'/capability').pipe(takeUntil(this.cancel$)).subscribe({
        next:c=>{if(generation===this.generation){this.busy=false;this.enabled=c.enabled===true;if(this.enabled)this.load();}},
        error:()=>{if(generation===this.generation){this.busy=false;this.error='Administração indisponível ou sem acesso.';}}
      });
    });
  }
  load(cursor?:string):void{
    if(!this.enabled||this.busy||this.actor===null)return;
    const generation=++this.generation;this.cancel$.next();
    this.busy=true;this.error='';this.items=[];this.nextCursor=null;
    const params=cursor?new HttpParams().set('cursor',cursor):new HttpParams();
    this.http.get<GrantPage>(this.endpoint,{params}).pipe(takeUntil(this.cancel$)).subscribe({
      next:p=>{if(generation===this.generation){this.items=p.items;this.nextCursor=p.nextCursor;this.busy=false;}},
      error:()=>{if(generation===this.generation){this.busy=false;this.error='Não foi possível consultar as concessões.';}}
    });
  }
  label(item:ExternalGrant):string{
    if(item.status==='ACTIVE'&&item.revocationRequested)return 'Revogação solicitada';
    return ({GRANTING:'Concedendo',ACTIVE:'Concessão registrada',REVOKING:'Revogando',RECONCILE_REQUIRED:'Revisão necessária'} as Record<string,string>)[item.status]||item.status;
  }
  act(item:ExternalGrant,action:'revoke'|'verify-absence'):void{
    if(this.busy||!this.enabled||this.actor===null||!this.items.includes(item)||
      (action==='revoke'?!item.canRequestRevocation:!item.canVerifyAbsence))return;
    const question=action==='revoke'?'Solicitar a revogação desta concessão?':'Confirmar consulta ao Google para verificar a ausência desta permissão?';
    if(!window.confirm(question))return;
    const generation=++this.generation;this.cancel$.next();this.busy=true;this.error='';this.notice='';
    this.http.post<{status:string}>(this.endpoint+'/'+encodeURIComponent(item.id)+'/'+action,{}).pipe(takeUntil(this.cancel$)).subscribe({
      next:r=>{
        if(generation!==this.generation)return;
        this.busy=false;
        this.notice=r.status==='REVOCATION_REQUESTED'?'Revogação registrada. Aguarde a confirmação do Google.':
          r.status==='ABSENCE_CONFIRMED'?'Ausência da permissão individual confirmada.':'Resultado não confirmado.';
        this.load();
      },
      error:()=>{
        if(generation!==this.generation)return;
        this.busy=false;this.notice='';this.load();
        this.error='Operação não confirmada. Confira o estado atualizado antes de repetir.';
      }
    });
  }
  private reset():void{
    ++this.generation;this.cancel$.next();this.enabled=false;this.busy=false;
    this.items=[];this.nextCursor=null;this.error='';this.notice='';
  }
  ngOnDestroy():void{this.reset();this.destroyed$.next();this.destroyed$.complete();this.cancel$.complete();}
}
