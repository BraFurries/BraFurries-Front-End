import { CommonModule } from '@angular/common';
import { CdkDragEnd, CdkDragMove, DragDropModule } from '@angular/cdk/drag-drop';
import { HttpErrorResponse } from '@angular/common/http';
import { AfterViewChecked, Component, ElementRef, inject, Input, NgZone, OnChanges, OnDestroy, OnInit, QueryList, ViewChild, ViewChildren } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { distinctUntilChanged, forkJoin, map, Observable, Subject, takeUntil } from 'rxjs';
import { CreatorCalendarItem, CreatorCalendarKind, CreatorCalendarPage, CreatorCalendarStatusFilter, CreatorStudioService } from '../../../core/services/creator-studio.service';
import { UserService } from '../../../core/services/user.service';
import { CREATOR_STUDIO_BASE } from './creator-studio-base';

interface CalendarDay {
  date: string;
  number: number;
  inMonth: boolean;
  items: CreatorCalendarItem[];
}
interface MonthMotion { direction: 'next' | 'previous'; month: string; days: CalendarDay[]; loading: boolean; }
interface UnplannedGroup { id: number; title: string; clientName: string; items: CreatorCalendarItem[]; }
const STATUS_FILTER_KEY = 'creator_calendar_status_filter';

/** One private calendar and the commission-specific planning editor use the
 * same mutation contract. No progress or due-date changes here. */
@Component({
  selector: 'app-creator-calendar',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, DragDropModule],
  templateUrl: './creator-calendar.component.html',
  styleUrls: ['./creator-calendar.component.css']
})
export class CreatorCalendarComponent implements OnInit, OnChanges, AfterViewChecked, OnDestroy {
  readonly base = inject(CREATOR_STUDIO_BASE);
  @Input() commissionId: number | null = null;
  @ViewChildren('calendarTarget', { read: ElementRef }) private targets!: QueryList<ElementRef<HTMLElement>>;

  @ViewChild('dayDialog') private dayDialog?: ElementRef<HTMLDialogElement>;
  @ViewChildren('agendaHeading', {read: ElementRef}) private agendaHeadings?: QueryList<ElementRef<HTMLElement>>;
  dayModalOpen = false;
  agendaFocusDay: string | null = null;
  private pendingAgendaFocus: string | null = null;
  private pendingDialogFocus = false;
  @ViewChild('dayDialogClose') private dayDialogClose?: ElementRef<HTMLButtonElement>;
  @ViewChild('calendarToolbar') private calendarToolbar?: ElementRef<HTMLElement>;
  readonly visibleItemsPerDay = 2;
  viewMode: 'month' | 'agenda' = 'month';

  readonly weekdays = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  readonly dragDelay = { touch: 200, mouse: 0 };
  readonly today = this.localToday();
  month = this.today.slice(0,7) + '-01';
  selectedDay = this.today;
  monthLabel = '';
  days: CalendarDay[] = [];
  events: CreatorCalendarItem[] = [];
  unplanned: CreatorCalendarItem[] = [];
  groups: UnplannedGroup[] = [];
  plannedGroups: UnplannedGroup[] = [];
  unplannedExpanded = true;
  plannedExpanded = false;
  detail: CreatorCalendarItem[] = [];
  filter: 'ALL' | 'PRODUCTION' | 'DELIVERY' = 'ALL';
  /** Finished work is hidden by default so it is never mistaken for a missed deadline. */
  statusFilter: CreatorCalendarStatusFilter = 'ACTIVE';
  loading = false;
  monthMotion: MonthMotion | null = null;
  private unplannedReady = false;
  loadingMore = false;
  error = '';
  hasMoreEvents = false;
  hasMoreUnplanned = false;
  editing: CreatorCalendarItem | null = null;
  draftDate = '';
  draggedKey: string | null = null;
  hoveredDate: string | null = null;
  /** Items whose new date is on screen but not yet confirmed by the API. */
  readonly pending = new Set<string>();
  private refreshWaiting = false;
  /** A moved item shifts the pages the API has not sent yet. */
  private shifted = { events: false, unplanned: false };
  private destroyed = false;
  private eventPage = 1;
  private unplannedPage = 1;
  private owner: number | null = null;
  private initialized = false;
  private sequence = 0;
  private readonly destroy$ = new Subject<void>();
  private readonly colors = ['border-violet-400 bg-violet-50 text-violet-900',
    'border-blue-400 bg-blue-50 text-blue-900','border-teal-500 bg-teal-50 text-teal-900',
    'border-pink-400 bg-pink-50 text-pink-900','border-indigo-400 bg-indigo-50 text-indigo-900',
    'border-cyan-500 bg-cyan-50 text-cyan-900'];

  constructor(private readonly studio: CreatorStudioService, private readonly users: UserService,
              private readonly zone: NgZone) {}

  ngOnInit(): void {
    this.initialized = true;
    this.users.user$.pipe(distinctUntilChanged((a,b)=>a?.id===b?.id), takeUntil(this.destroy$))
      .subscribe(user => {
        this.owner = user?.id ?? null;
        this.pending.clear();
        this.unplannedExpanded = true;
        this.plannedExpanded = false;
        this.filter = 'ALL';
        this.statusFilter = this.storedStatusFilter();
        this.viewMode = 'month';
        this.agendaFocusDay=null;this.pendingAgendaFocus=null;
        this.month = this.today.slice(0,7)+'-01';
        this.selectedDay = this.today;
        this.reload();
      });
  }

  ngOnChanges(): void {
    if (this.initialized) this.reload();
  }

  ngAfterViewChecked(): void {
    if(this.pendingDialogFocus && this.dayDialogClose){
      this.pendingDialogFocus=false;
      this.dayDialogClose.nativeElement.focus({preventScroll:true});
    }
    if(this.viewMode!=='agenda' || this.loading || !this.pendingAgendaFocus)return;
    const date=this.pendingAgendaFocus;
    const heading=this.agendaHeadings?.find(ref=>ref.nativeElement.dataset['agendaHeading']===date)?.nativeElement;
    if(!heading)return;
    this.pendingAgendaFocus=null;
    heading.focus({preventScroll:true});
    heading.scrollIntoView({block:'nearest'});
  }

  ngOnDestroy(): void {
    this.closeDayModal();
    this.destroyed=true;
    this.sequence++;
    this.destroy$.next();
    this.destroy$.complete();
  }

  private localToday(): string {
    const now = new Date();
    return [now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),
      String(now.getDate()).padStart(2,'0')].join('-');
  }

  private utcDate(value: string): Date {
    return new Date(value + 'T00:00:00Z');
  }

  private civil(value: Date): string { return value.toISOString().slice(0,10); }

  private buildDays(): void {
    const first = this.utcDate(this.month);
    this.monthLabel = new Intl.DateTimeFormat('pt-BR',{month:'long',year:'numeric',timeZone:'UTC'}).format(first);
    const start = new Date(first);
    start.setUTCDate(start.getUTCDate()-start.getUTCDay());
    const byDate = new Map<string,CreatorCalendarItem[]>();
    for (const item of this.events) {
      if (!item.date || (this.filter === 'DELIVERY' && item.kind !== 'DELIVERY') ||
          (this.filter === 'PRODUCTION' && item.kind === 'DELIVERY') || !this.matchesStatus(item)) continue;
      if (!byDate.has(item.date)) byDate.set(item.date,[]);
      byDate.get(item.date)!.push(item);
    }
    this.days = Array.from({length:42},(_,i)=>{
      const day=new Date(start); day.setUTCDate(day.getUTCDate()+i);
      const date=this.civil(day);
      return {date,number:day.getUTCDate(),inMonth:day.getUTCMonth()===first.getUTCMonth(),
        items:byDate.get(date) || []};
    });
    if (!this.days.some(day=>day.date===this.selectedDay)) this.selectedDay=this.month;
    // Only production in the selected month, not deadlines or spillover dates.
    this.plannedGroups=this.groupItems(this.events.filter(item=>item.kind!=='DELIVERY' &&
      item.date?.startsWith(this.month.slice(0,7)) && this.matchesStatus(item)));
  }

  get selectedItems(): CreatorCalendarItem[] {
    return this.days.find(day=>day.date===this.selectedDay)?.items || [];
  }

  get agendaDays(): CalendarDay[] {
    return this.days.filter(day=>day.inMonth && (day.items.length>0 || day.date===this.agendaFocusDay));
  }

  setViewMode(mode:'month'|'agenda'):void {
    if(this.draggedKey!==null || this.viewMode===mode)return;
    this.closeDayModal();
    this.agendaFocusDay=null;this.pendingAgendaFocus=null;
    this.viewMode=mode;
    this.monthMotion=null;
    this.cancelEdit();
  }

  selectDay(date:string):void {
    if(this.owner===null || this.viewMode!=='month' || this.loading ||
       this.draggedKey!==null || !this.days.some(day=>day.date===date))return;
    const dialog=this.dayDialog?.nativeElement;
    if(!dialog || dialog.open)return;
    this.selectedDay=date;
    this.cancelEdit();
    this.dayModalOpen=true;
    this.pendingDialogFocus=true;
    dialog.showModal();
  }

  closeDayModal():void {
    if(this.dayModalOpen)this.cancelEdit();
    this.dayModalOpen=false;
    this.pendingDialogFocus=false;
    const dialog=this.dayDialog?.nativeElement;
    if(dialog?.open)dialog.close();
  }

  cancelDayModal(event:Event):void {
    event.preventDefault();
    this.closeDayModal();
  }

  openDayInAgenda():void {
    if(!this.dayModalOpen || this.monthNavigationDisabled || this.loading)return;
    const date=this.selectedDay, month=date.slice(0,7)+'-01';
    this.setViewMode('agenda');
    // Adjacent-month cells belong to their actual month in the agenda.
    if(month!==this.month)this.navigateMonth(month,date);
    if(this.error)return;
    this.agendaFocusDay=date;this.pendingAgendaFocus=date;
  }

  get selectedDayLabel(): string {
    return new Intl.DateTimeFormat('pt-BR',{weekday:'long',day:'2-digit',month:'long',year:'numeric',timeZone:'UTC'})
      .format(this.utcDate(this.selectedDay));
  }

  itemStatus(item:CreatorCalendarItem):string {
    if(this.overdue(item))return 'Prazo vencido';
    if(item.kind==='DELIVERY')return this.historical(item) ? 'Entregue' : 'Prazo de entrega';
    if(this.historical(item))return 'Finalizado';
    if(item.kind==='STEP'){
      switch(item.stepStatus){
        case 'IN_PROGRESS': return 'Em execução';
        case 'WAITING_APPROVAL': return 'Aguardando aprovação';
        default: return 'Pendente';
      }
    }
    switch(item.commissionStatus){
      case 'IN_PROGRESS': return 'Em produção';
      case 'WAITING': return 'Aguardando retorno';
      case 'PAUSED': return 'Em pausa';
      default: return 'Na fila';
    }
  }

  trackDay(_index:number,day:CalendarDay):string { return day.date; }
  readonly trackItem = (_index:number,item:CreatorCalendarItem):string => this.key(item);
  trackGroup(_index:number,group:UnplannedGroup):number { return group.id; }
  key(item:CreatorCalendarItem):string {return item.kind+':'+item.commissionId+':'+(item.stepId??'');}
  label(item:CreatorCalendarItem):string {
    return item.kind==='DELIVERY' ? 'Prazo de entrega' : item.kind==='PRODUCTION' ? 'Produção' : item.stepName || 'Etapa';
  }
  historical(item:CreatorCalendarItem):boolean {
    return item.commissionStatus==='COMPLETED' || item.stepStatus==='DONE';
  }
  /** A delivery date that passed while the commission is still open. */
  overdue(item:CreatorCalendarItem):boolean {
    return item.kind==='DELIVERY' && !!item.date && item.date<this.today && !this.historical(item);
  }
  /** The API filters by status; this only guards against an older API that ignores the parameter. */
  matchesStatus(item:CreatorCalendarItem):boolean {
    if(this.statusFilter==='ALL')return true;
    return this.statusFilter==='DONE' ? this.historical(item) : !this.historical(item);
  }
  color(item:CreatorCalendarItem):string {
    if(this.overdue(item))return 'border-red-500 bg-red-50 text-red-900';
    return item.kind==='DELIVERY' ? 'border-amber-500 bg-amber-50 text-amber-900' :
      this.colors[Math.abs(item.commissionId)%this.colors.length];
  }
  /** Finished items stay recognisable even where opacity alone is too subtle. */
  stateClasses(item:CreatorCalendarItem):string {
    return this.historical(item) ? 'opacity-60 line-through decoration-1' : this.overdue(item) ? 'font-semibold' : '';
  }
  chipPrefix(item:CreatorCalendarItem):string {
    return this.historical(item) ? '✓ ' : this.overdue(item) ? '! ' : '';
  }
  movable(item:CreatorCalendarItem):boolean {
    return item.kind!=='DELIVERY' && !this.historical(item) && !this.loading &&
      !this.loadingMore && !this.pending.has(this.key(item)) && this.owner!==null && this.filter!=='DELIVERY';
  }

  private clearDrag():void {this.draggedKey=null;this.hoveredDate=null;}
  cancelEdit():void {this.editing=null;this.draftDate='';}
  private current(seq:number,owner:number):boolean {
    return seq===this.sequence && this.owner===owner && this.users.getUser()?.id===owner;
  }

  private resetData(preserveDayModal=false):void {
    if(!preserveDayModal)this.closeDayModal();
    this.agendaFocusDay=null;this.pendingAgendaFocus=null;
    this.monthMotion=null;this.unplannedReady=false;
    this.events=[];this.unplanned=[];this.groups=[];this.detail=[];
    this.eventPage=1;this.unplannedPage=1;
    this.hasMoreEvents=false;this.hasMoreUnplanned=false;
    this.loadingMore=false;this.error='';
    this.shifted={events:false,unplanned:false};this.refreshWaiting=false;
    this.clearDrag();this.cancelEdit();this.buildDays();
  }

  reload(preserveDayModal=false):void {
    const seq=++this.sequence, owner=this.owner;
    const focus=this.agendaFocusDay;
    this.resetData(preserveDayModal && owner!==null);
    if(this.viewMode==='agenda' && owner!==null)this.agendaFocusDay=focus;
    this.loading=owner!==null;
    if (owner===null) return;
    if (this.commissionId!==null) {
      this.studio.commissionPlanning(this.commissionId).pipe(takeUntil(this.destroy$)).subscribe({
        next:items=>{if(this.current(seq,owner)){this.detail=items;this.loading=false;}},
        error:err=>this.fail(seq,owner,err)
      });
      return;
    }
    forkJoin({
      month:this.studio.calendar(this.days[0].date,this.days[41].date,1,100,this.statusFilter),
      unplanned:this.studio.unplannedCalendar(1,40)
    }).pipe(takeUntil(this.destroy$)).subscribe({
      next:result=>{
        if(!this.current(seq,owner))return;
        this.events=result.month.items;this.hasMoreEvents=result.month.hasMore;
        this.unplanned=result.unplanned.items;this.hasMoreUnplanned=result.unplanned.hasMore;
        this.unplannedReady=true;
        this.buildDays();this.buildGroups();this.loading=false;
      },
      error:err=>this.fail(seq,owner,err)
    });
  }

  private fail(seq:number,owner:number,err:unknown):void {
    if(!this.current(seq,owner))return;
    this.loading=false;this.loadingMore=false;this.clearDrag();
    if(err instanceof HttpErrorResponse && [401,403,404].includes(err.status)){
      this.resetData();
      this.error='Acesso ou pedido indisponível. Verifique sua assinatura.';
    }else this.error='Não foi possível carregar ou salvar o planejamento. Tente novamente.';
  }

  toggleSidebar(section:'unplanned'|'planned'):void {
    if(this.draggedKey!==null)return;
    if(section==='unplanned')this.unplannedExpanded=!this.unplannedExpanded;
    else this.plannedExpanded=!this.plannedExpanded;
  }

  get plannedCount():number {
    return this.plannedGroups.reduce((total,group)=>total+group.items.length,0);
  }

  private buildGroups():void { this.groups=this.groupItems(this.unplanned); }

  private groupItems(items:CreatorCalendarItem[]):UnplannedGroup[] {
    const groups=new Map<number,UnplannedGroup>();
    for(const item of items){
      if(!groups.has(item.commissionId))groups.set(item.commissionId,{id:item.commissionId,
        title:item.title,clientName:item.clientName,items:[]});
      groups.get(item.commissionId)!.items.push(item);
    }
    return [...groups.values()];
  }

  private mergeItems(old:CreatorCalendarItem[],extra:CreatorCalendarItem[]):CreatorCalendarItem[]{
    const unique=new Map(old.map(item=>[this.key(item),item]));
    extra.forEach(item=>unique.set(this.key(item),item));
    return [...unique.values()];
  }

  loadMore(kind:'events'|'unplanned'):void {
    const owner=this.owner,seq=this.sequence;
    if(owner===null||this.loading||this.loadingMore||this.draggedKey!==null||
       !(kind==='events'?this.hasMoreEvents:this.hasMoreUnplanned))return;
    this.loadingMore=true;this.error='';
    const next=(kind==='events'?this.eventPage:this.unplannedPage)+1;
    // After a move, the next page alone could skip an item: read them all again.
    const pages=this.shifted[kind]?this.pages(kind,next):this.page(kind,next);
    pages.pipe(takeUntil(this.destroy$)).subscribe({
      next:page=>{
        if(!this.current(seq,owner))return;
        if(kind==='events'){
          this.eventPage=next;this.events=this.mergeItems(this.events,page.items);
          this.hasMoreEvents=page.hasMore;this.buildDays();
        }else{
          this.unplannedPage=next;this.unplanned=this.mergeItems(this.unplanned,page.items);
          this.hasMoreUnplanned=page.hasMore;this.buildGroups();
        }
        this.loadingMore=false;this.settle();
      },error:err=>this.fail(seq,owner,err)
    });
  }

  private page(kind:'events'|'unplanned',page:number):Observable<CreatorCalendarPage> {
    return kind==='events'
      ?this.studio.calendar(this.days[0].date,this.days[41].date,page,100,this.statusFilter)
      :this.studio.unplannedCalendar(page,40);
  }
  /** Every page up to this one, as a single list. */
  private pages(kind:'events'|'unplanned',last:number):Observable<CreatorCalendarPage> {
    return forkJoin(Array.from({length:last},(_,index)=>this.page(kind,index+1))).pipe(map(all=>({
      items:all.reduce<CreatorCalendarItem[]>((items,page)=>this.mergeItems(items,page.items),[]),
      hasMore:all[all.length-1].hasMore})));
  }

  /** Brings what changed elsewhere without emptying the screen or losing the place. */
  refresh():void {
    const owner=this.owner,seq=this.sequence;
    if(owner===null)return;
    if(this.loading||(this.commissionId===null&&!this.unplannedReady)){this.reload(this.dayModalOpen);return;}
    if(!this.idle){this.refreshWaiting=true;return;}
    this.refreshWaiting=false;
    // What is on screen stays valid enough if this fails; the next change tries again.
    const apply=(change:()=>void)=>{
      if(!this.current(seq,owner))return;
      if(!this.idle){this.refreshWaiting=true;return;}
      change();
    };
    if(this.commissionId!==null){
      this.studio.commissionPlanning(this.commissionId).pipe(takeUntil(this.destroy$)).subscribe({
        next:items=>apply(()=>this.detail=items),error:()=>undefined});
      return;
    }
    forkJoin({events:this.pages('events',this.eventPage),unplanned:this.pages('unplanned',this.unplannedPage)})
      .pipe(takeUntil(this.destroy$)).subscribe({next:result=>apply(()=>{
        this.events=result.events.items;this.hasMoreEvents=result.events.hasMore;
        this.unplanned=result.unplanned.items;this.hasMoreUnplanned=result.unplanned.hasMore;
        this.shifted={events:false,unplanned:false};
        this.buildDays();this.buildGroups();
      }),error:()=>undefined});
  }
  private get idle():boolean { return !this.pending.size && this.draggedKey===null && !this.loadingMore; }
  private settle():void { if(this.refreshWaiting && this.idle)this.refresh(); }

  get unplannedLoading():boolean { return this.loading && !this.unplannedReady; }

  get monthNavigationDisabled():boolean {
    return this.owner===null || this.draggedKey!==null || this.loadingMore ||
      (this.loading && !this.unplannedReady);
  }

  private navigateMonth(month:string,selectedDay:string):void {
    const owner=this.owner;
    if(owner===null || this.monthNavigationDisabled)return;
    this.closeDayModal();
    this.agendaFocusDay=null;this.pendingAgendaFocus=null;
    if(month===this.month){this.selectedDay=selectedDay;return;}
    if(!this.unplannedReady){
      this.month=month;this.selectedDay=selectedDay;this.reload();return;
    }
    // The unplanned queue is independent of the visible month. Keep its
    // loaded pages and scroll position, but disable writes during navigation.
    const seq=++this.sequence;
    this.monthMotion=this.viewMode==='month'?{direction:month>this.month?'next':'previous',month,days:this.days,loading:this.loading}:null;
    this.month=month;this.selectedDay=selectedDay;
    this.fetchEvents(seq,owner);
  }

  /** Reloads only the visible month's events; the unplanned queue keeps its pages. */
  private fetchEvents(seq:number,owner:number):void {
    this.events=[];this.eventPage=1;this.hasMoreEvents=false;
    this.error='';this.cancelEdit();this.clearDrag();this.loading=true;this.buildDays();
    this.studio.calendar(this.days[0].date,this.days[41].date,1,100,this.statusFilter)
      .pipe(takeUntil(this.destroy$)).subscribe({
        next:page=>{
          if(!this.current(seq,owner))return;
          this.events=page.items;this.hasMoreEvents=page.hasMore;
          this.buildDays();this.loading=false;
        },error:err=>this.fail(seq,owner,err)
      });
  }

  finishMonthMotion(event:AnimationEvent,month:string):void {
    if(event.target===event.currentTarget && this.monthMotion?.month===month &&
       (event.animationName.endsWith('creator-calendar-enter-next') ||
        event.animationName.endsWith('creator-calendar-enter-previous')))this.monthMotion=null;
  }

  changeMonth(delta:number):void {
    if(this.monthNavigationDisabled)return;
    const first=this.utcDate(this.month);first.setUTCMonth(first.getUTCMonth()+delta);
    if(first.getUTCFullYear()<1901||first.getUTCFullYear()>9998)return;
    const month=this.civil(first);
    this.navigateMonth(month,month);
  }
  goToday():void {
    this.navigateMonth(this.today.slice(0,7)+'-01',this.today);
  }
  setFilter(filter:'ALL'|'PRODUCTION'|'DELIVERY'):void {
    if(this.draggedKey!==null)return;
    this.filter=filter;this.cancelEdit();this.buildDays();
  }
  setStatusFilter(filter:CreatorCalendarStatusFilter):void {
    if(this.draggedKey!==null||this.loadingMore||filter===this.statusFilter)return;
    this.statusFilter=filter;
    try{localStorage.setItem(STATUS_FILTER_KEY,filter);}catch{/* preference is optional */}
    const owner=this.owner;
    if(owner===null||this.commissionId!==null)return;
    if(!this.unplannedReady){this.reload(this.dayModalOpen);return;}
    this.monthMotion=null;
    this.fetchEvents(++this.sequence,owner);
  }
  private storedStatusFilter():CreatorCalendarStatusFilter {
    try{
      const value=localStorage.getItem(STATUS_FILTER_KEY);
      if(value==='ACTIVE'||value==='DONE'||value==='ALL')return value;
    }catch{/* storage may be unavailable */}
    return 'ACTIVE';
  }
  openEditor(item:CreatorCalendarItem):void {
    if(!this.movable(item)||this.draggedKey!==null)return;
    this.editing=item;this.draftDate=item.date||this.selectedDay;this.error='';
    // Day details and agenda may be far below the shared editor.
    if(this.commissionId===null && !this.dayModalOpen)this.calendarToolbar?.nativeElement.parentElement?.scrollIntoView({block:'start'});
  }
  saveEditor(remove=false):void {
    const item=this.editing;
    if(!item)return;
    if(!remove&&!this.validDate(this.draftDate)){
      this.error='Informe uma data válida.';return;
    }
    this.saveDate(item,remove?null:this.draftDate);
  }
  private validDate(date:string):boolean {
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||date<'1900-01-01'||date>'9999-12-31')return false;
    const parsed=this.utcDate(date);
    return Number.isFinite(parsed.getTime())&&this.civil(parsed)===date;
  }
  saveDate(item:CreatorCalendarItem,date:string|null):void {
    const owner=this.owner,seq=this.sequence;
    if(owner===null||!this.current(seq,owner)||!this.movable(item)||
       (date!==null&&!this.validDate(date)))return;
    const source=this.commissionId!==null?this.detail:[...this.events,...this.unplanned];
    if(!source.some(value=>this.key(value)===this.key(item)))return;
    if(date===item.date){this.cancelEdit();return;}
    const key=this.key(item);
    this.error='';
    this.pending.add(key);
    this.place(item,date);
    this.cancelEdit();
    if(this.dayModalOpen)this.pendingDialogFocus=true;
    // Not cancelled when the page closes: the artist already saw it moved.
    this.studio.setPlanningDate(item.commissionId,item.stepId,date).subscribe({
      next:()=>{
        if(this.destroyed||this.owner!==owner)return;
        this.pending.delete(key);
        // Another month may have been read before this was saved, and only the
        // API knows where an item without a date goes in the queue.
        if(seq!==this.sequence||date===null)this.refreshWaiting=true;
        this.settle();
      },
      error:err=>{
        if(this.destroyed||this.owner!==owner)return;
        this.pending.delete(key);
        const status=err instanceof HttpErrorResponse?err.status:0;
        if(status===401||status===403){this.fail(this.sequence,owner,err);return;}
        if(seq===this.sequence)this.place({...item,date},item.date);
        this.error=`Não deu para salvar a data de ${this.label(item)}, em ${item.title}. `+
          (status===404||status===409?'O pedido mudou; mostramos como ele está agora.':'Ela voltou para onde estava.');
        if(seq!==this.sequence||status===404||status===409)this.refreshWaiting=true;
        this.settle();
      }
    });
  }

  /** Moves one item between the queue and the days, leaving everything else in place. */
  private place(item:CreatorCalendarItem,date:string|null):void {
    const key=this.key(item),moved={...item,date};
    if(this.commissionId!==null){
      this.detail=this.detail.map(value=>this.key(value)===key?moved:value);
      return;
    }
    const others=(items:CreatorCalendarItem[])=>items.filter(value=>this.key(value)!==key);
    if(this.hasMoreEvents)this.shifted.events=true;
    if((item.date===null)!==(date===null)&&this.hasMoreUnplanned)this.shifted.unplanned=true;
    this.events=others(this.events);
    if(date!==null)this.events=[...this.events,moved].sort((a,b)=>(a.date??'').localeCompare(b.date??'')
      ||a.commissionId-b.commissionId||(a.stepId??0)-(b.stepId??0));
    if((item.date===null)!==(date===null)){
      this.unplanned=others(this.unplanned);
      if(date===null){
        // Beside the other steps of its order, or last until the API answers.
        const next=this.unplanned.findIndex(value=>value.commissionId===item.commissionId&&(value.stepId??0)>(item.stepId??0));
        const last=this.unplanned.map(value=>value.commissionId).lastIndexOf(item.commissionId);
        this.unplanned.splice(next>=0?next:last>=0?last+1:this.unplanned.length,0,moved);
      }
      this.buildGroups();
    }
    this.buildDays();
  }

  dragStart(item:CreatorCalendarItem):void {
    if(this.viewMode==='month' && !this.dayModalOpen && this.movable(item)){
      this.cancelEdit();this.draggedKey=this.key(item);this.hoveredDate=null;
    }
  }
  private targetAt(event:MouseEvent|TouchEvent):string|null {
    const point='changedTouches' in event ? (event.changedTouches[0]||event.touches[0]) : event;
    if(!point||!Number.isFinite(point.clientX)||!Number.isFinite(point.clientY))return null;
    for(const target of this.targets?.toArray()||[]){
      const el=target.nativeElement, rect=el.getBoundingClientRect();
      if(rect.width>0&&rect.height>0&&point.clientX>=rect.left&&point.clientX<=rect.right&&
         point.clientY>=rect.top&&point.clientY<=rect.bottom)return el.dataset['calendarDate']||null;
    }
    return null;
  }
  dragMove(event:CdkDragMove<CreatorCalendarItem>):void {
    if(this.draggedKey!==this.key(event.source.data))return;
    const target=this.targetAt(event.event);
    if(target!==this.hoveredDate)this.zone.run(()=>this.hoveredDate=target);
  }
  dragEnd(event:CdkDragEnd<CreatorCalendarItem>,item:CreatorCalendarItem):void {
    if(this.draggedKey!==this.key(item))return;
    const target=this.targetAt(event.event);
    this.zone.run(()=>{
      this.clearDrag();
      if(target!==null)this.saveDate(item,target==='unplanned'?null:target);
      this.settle();
    });
  }
}
