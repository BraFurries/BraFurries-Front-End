import { CommonModule } from '@angular/common';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Component, OnDestroy, OnInit } from '@angular/core';
import { Subject, distinctUntilChanged, map, takeUntil } from 'rxjs';
import { environment } from '../../../../../../environments/environment';
import { UserService } from '../../../../../core/services/user.service';

interface AuditEntry {
  category:string;kind:'EVENT'|'STATE';action:string;status:string|null;actorUserId:number|null;
  resourceId:string;detail:string|null;occurredAt:string;
}
interface AuditPage {items:AuditEntry[];nextOffset:number|null;asOf:string;}
@Component({
  standalone:true,selector:'app-google-drive-audit',imports:[CommonModule],
  template:`
  <section class="rounded-xl border p-4 space-y-3">
    <h3 class="font-bold">Auditoria do Drive</h3>
    <p class="text-sm text-gray-600">Registros da conexão institucional atual. Eventos registrados e estados atuais das operações; não é um histórico completo das atividades no Google.</p>
    <p *ngIf="error" role="alert" class="text-sm text-red-700">{{error}}</p>
    <p *ngIf="!enabled && !busy && !error" class="text-sm">Auditoria desabilitada.</p>
    <ng-container *ngIf="enabled">
      <div class="flex flex-wrap gap-3 items-end">
        <label class="text-sm">Operação
          <select #categorySelect class="block rounded border p-2" [value]="category" (change)="setCategory(categorySelect.value)" [disabled]="busy">
            <option *ngFor="let c of categories" [value]="c.id">{{c.label}}</option>
          </select>
        </label>
        <label class="text-sm">Período
          <select #period class="block rounded border p-2" [value]="days" (change)="setDays(+period.value)" [disabled]="busy">
            <option value="7">7 dias</option><option value="30">30 dias</option><option value="90">90 dias</option>
          </select>
        </label>
        <button type="button" class="rounded border px-3 py-2 text-sm" [disabled]="busy" (click)="load()">Atualizar</button>
      </div>
      <p *ngIf="busy" role="status" class="text-sm">Consultando registros...</p>
      <p *ngIf="!busy && !error && !items.length" class="text-sm">Nenhum registro neste período.</p>
      <div *ngIf="items.length" class="overflow-x-auto">
        <table class="w-full text-sm text-left">
          <thead class="border-b"><tr><th class="p-2">Data</th><th class="p-2">Operação</th><th class="p-2">Responsável</th><th class="p-2">Recurso</th><th class="p-2">Registro</th></tr></thead>
          <tbody class="divide-y">
            <tr *ngFor="let item of items">
              <td class="p-2 whitespace-nowrap">{{item.occurredAt | date:'dd/MM/yyyy HH:mm:ss'}}</td>
              <td class="p-2">{{label(item.action)}}<p class="text-xs text-gray-500">{{categoryLabel(item.category)}}</p></td>
              <td class="p-2">{{item.actorUserId===null?'Sistema / não informado':'Usuário #'+item.actorUserId}}<p *ngIf="item.kind==='STATE'" class="text-xs text-gray-500">Ator registrado</p></td>
              <td class="p-2 min-w-36"><p class="break-all">{{item.detail || '—'}}</p><p class="text-xs text-gray-500 break-all">{{item.resourceId}}</p></td>
              <td class="p-2"><p>{{item.kind==='EVENT'?'Evento':'Estado atual'}}</p><p *ngIf="item.status" class="text-xs">{{label(item.status)}}</p></td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="flex gap-2 items-center">
        <button type="button" *ngIf="offset>0" class="rounded border px-3 py-2 text-sm" [disabled]="busy" (click)="load(offset-50)">Anterior</button>
        <button type="button" *ngIf="nextOffset!==null" class="rounded border px-3 py-2 text-sm" [disabled]="busy" (click)="load(nextOffset)">Próxima</button>
      </div>
      <p class="text-xs text-gray-500">Até 1.050 registros por consulta. Estados podem mudar entre páginas; atualize para consultar novamente.</p>
    </ng-container>
  </section>`
})
export class GoogleDriveAuditComponent implements OnInit,OnDestroy {
  private readonly endpoint=environment.apiBaseUrl+'/user/me/platform-drive/admin/audit';
  private readonly destroyed$=new Subject<void>();private readonly cancel$=new Subject<void>();
  private generation=0;private actor:number|null=null;
  enabled=false;busy=false;error='';category='ALL';days=30;offset=0;nextOffset:number|null=null;asOf:string|null=null;
  items:AuditEntry[]=[];
  readonly categories=[{id:'ALL',label:'Todas'},{id:'ACCESS',label:'Permissões'},{id:'FOLDER',label:'Pastas'},
    {id:'UPLOAD',label:'Uploads'},{id:'RENAME',label:'Renomeações'},{id:'REPLACE',label:'Substituições'},
    {id:'TRANSFER',label:'Movimentações e cópias'},{id:'TRASH',label:'Lixeira'},{id:'EXTERNAL',label:'Acessos externos'}];
  constructor(private readonly http:HttpClient,private readonly users:UserService){}
  ngOnInit():void{
    this.users.user$.pipe(map(u=>u?.id??null),distinctUntilChanged(),takeUntil(this.destroyed$)).subscribe(actor=>{
      this.reset();this.actor=actor;if(actor===null)return;
      const generation=this.generation;this.busy=true;
      this.http.get<{enabled:boolean}>(this.endpoint+'/capability').pipe(takeUntil(this.cancel$)).subscribe({
        next:c=>{if(generation===this.generation){this.busy=false;this.enabled=c.enabled===true;if(this.enabled)this.load();}},
        error:()=>{if(generation===this.generation){this.busy=false;this.error='Auditoria indisponível ou sem acesso.';}}
      });
    });
  }
  setCategory(value:string):void{if(!this.busy&&this.categories.some(c=>c.id===value)){this.category=value;this.asOf=null;this.load();}}
  setDays(value:number):void{if(!this.busy&&[7,30,90].includes(value)){this.days=value;this.asOf=null;this.load();}}
  load(offset?:number):void{
    if(!this.enabled||this.busy||this.actor===null)return;
    if(offset===undefined)this.asOf=null;
    const requested=offset??0;
    const generation=++this.generation;this.cancel$.next();this.items=[];this.nextOffset=null;this.error='';this.busy=true;
    let params=new HttpParams().set('category',this.category).set('days',this.days).set('offset',requested);
    if(this.asOf)params=params.set('asOf',this.asOf);
    this.http.get<AuditPage>(this.endpoint,{params}).pipe(takeUntil(this.cancel$)).subscribe({
      next:p=>{if(generation===this.generation){this.items=p.items;this.offset=requested;this.nextOffset=p.nextOffset;this.asOf=p.asOf;this.busy=false;}},
      error:()=>{if(generation===this.generation){this.busy=false;this.offset=0;this.asOf=null;this.error='Não foi possível consultar a auditoria. Atualize e tente novamente.';}}
    });
  }
  categoryLabel(value:string):string{return this.categories.find(c=>c.id===value)?.label||value;}
  label(value:string):string{return ({
    GRANT:'Conceder permissão',REVOKE:'Revogar permissão',VERIFY_FOLDER:'Última verificação da pasta',
    CREATE_FOLDER:'Criar pasta',RENAME:'Renomear',REPLACE:'Substituir',MOVE:'Mover',COPY:'Copiar',
    TRASHED:'Enviado à lixeira',RESTORED:'Restaurado',TRASH_OPERATION:'Operação de lixeira',
    EXTERNAL_ACCESS:'Concessão externa',REVOCATION_REQUESTED:'Revogação solicitada',ABSENCE_CONFIRMED:'Ausência confirmada',
    RESERVED:'Reservado',OPENED:'Sessão aberta',PUBLISH_STARTED:'Publicação iniciada',PUBLISHED:'Publicado',
    CREATED:'Criado',RENAMED:'Renomeado',APPLIED:'Aplicado',COMPLETED:'Concluído',ACTIVE:'Ativo',
    PENDING:'Pendente',RECONCILE_REQUIRED:'Revisão necessária',ABORTED:'Interrompido',REVOKED:'Revogado',
    GRANTING:'Concedendo',REVOKING:'Revogando',CLEANUP_PENDING:'Limpeza pendente',CLEANED:'Limpeza concluída'
  } as Record<string,string>)[value]||value;}
  private reset():void{++this.generation;this.cancel$.next();this.enabled=false;this.busy=false;this.error='';this.items=[];
    this.category='ALL';this.days=30;this.offset=0;this.nextOffset=null;this.asOf=null;}
  ngOnDestroy():void{this.reset();this.destroyed$.next();this.destroyed$.complete();this.cancel$.complete();}
}
