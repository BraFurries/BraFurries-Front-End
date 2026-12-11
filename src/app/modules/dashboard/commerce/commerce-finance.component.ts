import { Component, ElementRef, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { contractRoyaltyDetails } from './commerce-contract-labels';
import { Observable, Subject, forkJoin, of, takeUntil, catchError, from, switchMap, mergeMap, map, toArray } from 'rxjs';
import { PlatformAccess, PlatformAccessService, PlatformPermissionCode } from
  '../../../core/services/platform-access.service';
import {
  CommerceBatchForSale, CommerceFinanceService, CommercePhysicalSale, CommerceRoyaltyEvent,
  CommerceStatement, CommerceStatementItem, CommercePayment, CommerceSaleItem, SaleLineInput,
  CommerceCashMovement, CommerceCashSummary, CommerceContributorChoice, CashMovementType, ContributionNature, ContributionSource,
  CommercePaymentMetadataRevision, CommerceCashMetadataRevision,
  CommerceOrder, CommerceOrderLineInput, CommerceOrderPayment, CommerceOrderStatus,
  CommerceOrderProductChoice
} from '../../../core/services/commerce-finance.service';

type FinanceTab = 'sales' | 'orders' | 'royalties' | 'statements' | 'cash';
type FinanceForm = 'sale' | 'order' | 'order-receipt' | 'cash' |
  'statement' | 'payment' | 'cash-metadata' | 'payment-metadata';

type OrderAction = 'production' | 'ready' | 'delivery' | 'cancel' | 'receipt' | 'reversal';

interface SaleDraftLine {
  batchId: number | null;
  quantity: number;
  unitPrice: number;
}

function brazilToday(): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(new Date());
  const field = (type: string) => parts.find(p => p.type === type)?.value || '01';
  return `${field('year')}-${field('month')}-${field('day')}`;
}

/**
 * UI-only permission hints. Every API endpoint independently verifies grants,
 * settlement state, historical snapshots and batch availability.
 */
@Component({
  selector: 'app-commerce-finance',
  standalone: false,
  templateUrl: './commerce-finance.component.html',
  styles: [':host { display: block; height: 100%; min-width: 0; }']
})
export class CommerceFinanceComponent implements OnInit, OnDestroy {
  readonly royaltyDetails = contractRoyaltyDetails;
  readonly tabs: { key: FinanceTab; label: string; permissions: PlatformPermissionCode[] }[] = [
    { key: 'sales', label: 'Vendas físicas', permissions: ['SALES_MANAGE'] },
    { key: 'orders', label: 'Encomendas', permissions: ['SALES_MANAGE'] },
    { key: 'royalties', label: 'Royalties', permissions: ['FINANCE_VIEW'] },
    { key: 'statements', label: 'Fechamentos e repasses', permissions: ['FINANCE_VIEW'] },
    { key: 'cash', label: 'Caixa, despesas e aportes', permissions: ['FINANCE_VIEW'] }
  ];

  access: PlatformAccess | null = null;
  activeTab: FinanceTab = 'sales';
  screen: 'browse' | 'form' = 'browse';
  formKind: FinanceForm | null = null;
  loading = true;
  saving = false;
  errorMessage = '';
  successMessage = '';
  batches: CommerceBatchForSale[] = [];
  sales: CommercePhysicalSale[] = [];
  orders: CommerceOrder[] = [];
  orderProductChoices: CommerceOrderProductChoice[] = [];
  orderPayments: CommerceOrderPayment[] = [];
  selectedOrderId: number | null = null;
  @ViewChild('orderActionDialog') orderActionDialog?: ElementRef<HTMLDialogElement>;
  orderAction: OrderAction | null = null;
  orderActionOrderId: number | null = null;
  orderActionLoading = false;
  orderActionPaymentsError = false;
  orderReversalSelectedId: number | null = null;
  private orderActionRequest = 0;
  editingOrderId: number | null = null;
  orderRequestKey = '';
  orderBuyer = '';
  orderChannel: 'EVENT' | 'DIRECT' | 'ONLINE' | 'OTHER' = 'DIRECT';
  orderReference = '';
  orderDate = brazilToday();
  orderDueDate = '';
  orderNotes = '';
  orderDraftLines: CommerceOrderLineInput[] = [];
  orderDeliveryDate = brazilToday();
  orderCancellationReason = '';
  orderReceiptKey = '';
  orderReceiptAmount = 0;
  orderReceiptDate = brazilToday();
  orderReceiptMethod = 'PIX';
  orderReceiptReference = '';
  orderReceiptNotes = '';
  orderReversalReason = '';
  orderReversalKey = '';
  orderReversalDate = '';
  orderReversalTargetId: number | null = null;
  saleDetails: CommerceSaleItem[] = [];
  selectedSaleId: number | null = null;
  royalties: CommerceRoyaltyEvent[] = [];
  statements: CommerceStatement[] = [];
  statementDetails: CommerceStatementItem[] = [];
  payments: CommercePayment[] = [];
  selectedStatementId: number | null = null;
  cashMovements: CommerceCashMovement[] = [];
  cashSummary: CommerceCashSummary | null = null;
  cashReversalId: number | null = null;
  cashReversalReason = '';
  editingCashMetadataId: number | null = null;
  cashMetadataDescription = '';
  cashMetadataReference = '';
  cashMetadataNotes = '';
  cashMetadataReason = '';
  cashMetadataHistoryId: number | null = null;
  cashMetadataHistoryRows: CommerceCashMetadataRevision[] = [];
  cashMetadataHistoryLoading = false;

  periodYear = Number(brazilToday().slice(0, 4));
  periodMonth = Number(brazilToday().slice(5, 7));
  statementArtistId: number | null = null;

  saleRequestKey = '';
  saleChannel: 'EVENT' | 'DIRECT' | 'ONLINE' | 'OTHER' = 'DIRECT';
  saleReference = '';
  buyerLabel = '';
  saleDate = brazilToday();
  saleNotes = '';
  salePaymentMethod = 'PIX';
  saleProcessingProvider = '';
  saleProcessingFeePercent = 0;
  saleProcessingFeeFixed = 0;
  saleLines: SaleDraftLine[] = [];
  saleQuery = '';
  salePickerOpen = true;
  saleDetailsOpen = false;
  saleFeesOpen = false;
  readonly quickPaymentMethods = [
    {value:'PIX',label:'Pix'}, {value:'CASH',label:'Dinheiro'},
    {value:'CARD_DEBIT',label:'Débito'}, {value:'CARD_CREDIT',label:'Crédito'}
  ];

  cashRequestKey = '';
  contributorMode: 'search' | 'manual' = 'manual';
  contributorQuery = '';
  contributorChoices: CommerceContributorChoice[] = [];
  selectedContributor: CommerceContributorChoice | null = null;
  contributorLoading = false;
  contributorSearched = false;
  contributorError = '';
  private contributorLookupVersion = 0;
  cashForm: {
    movementType: CashMovementType;
    amount: number;
    occurredOn: string;
    category: string;
    description: string;
    counterpartyLabel: string;
    counterpartyUserId: number | null;
    contributorType: ContributionSource;
    contributionNature: ContributionNature;
    paymentMethod: string;
    externalReference: string;
    notes: string;
  } = {
    movementType: 'EXPENSE', amount: 0, occurredOn: brazilToday(),
    category: 'MATERIAIS', description: '', counterpartyLabel: '',
    counterpartyUserId: null, contributorType: 'OWNER',
    contributionNature: 'NON_REPAYABLE',
    paymentMethod: 'PIX',externalReference: '',notes: ''
  };
  cancellationTarget: number | null = null;
  cancellationReason = '';

  paymentRequestKey = '';
  paymentAmount = 0;
  paymentDate = brazilToday();
  paymentReference = '';
  paymentNotes = '';
  reversingArtistPaymentId: number | null = null;
  reversingArtistPaymentReason = '';
  reversingArtistPaymentDate = brazilToday();
  editingPaymentMetadataId: number | null = null;
  paymentMetadataReference = '';
  paymentMetadataNotes = '';
  paymentMetadataReason = '';
  paymentMetadataHistoryId: number | null = null;
  paymentMetadataHistoryRows: CommercePaymentMetadataRevision[] = [];
  paymentMetadataHistoryLoading = false;

  private readonly destroy$ = new Subject<void>();

  constructor(
    private readonly authorizer: PlatformAccessService,
    private readonly finance: CommerceFinanceService
  ) {}

  ngOnInit(): void {
    this.authorizer.myAccess().pipe(takeUntil(this.destroy$)).subscribe({
      next: access => {
        this.access = access;
        this.activeTab = this.visibleTabs()[0]?.key ?? 'sales';
        this.reload();
      },
      error: () => {
        this.errorMessage = 'Não foi possível verificar o acesso financeiro.';
        this.loading = false;
      }
    });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  can(permission: PlatformPermissionCode): boolean {
    return this.access?.enabled === true &&
      (this.access.owner || this.access.permissions.includes(permission));
  }

  visibleTabs(): typeof this.tabs {
    return this.tabs.filter(tab => tab.permissions.every(code => this.can(code)));
  }

  get artistChoices(): { id: number; name: string }[] {
    const names = new Map<number,string>();
    for (const event of this.royalties) {
      names.set(event.artistUserId,event.artistName);
    }
    return [...names.entries()].map(([id,name]) => ({ id,name }));
  }

  get selectedStatement(): CommerceStatement | undefined {
    return this.statements.find(s => s.id === this.selectedStatementId);
  }

  get statementBalance(): number | null {
    const statement = this.selectedStatement;
    return statement ? Math.max(0,statement.totalAmount - statement.paidAmount) : null;
  }

  get selectedOrder(): CommerceOrder | undefined {
    return this.orders.find(o => o.id === (this.orderActionOrderId ?? this.selectedOrderId));
  }

  get selectedSale(): CommercePhysicalSale | undefined {
    return this.sales.find(s => s.id === this.selectedSaleId);
  }

  selectTab(tabKey: string): void {
    if (this.orderAction) this.closeOrderAction();
    const tab = this.visibleTabs().find(item => item.key === tabKey)?.key;
    if (!tab) return;
    this.backToList();
    this.activeTab = tab;
    this.errorMessage = '';
    this.successMessage = '';
  }

  /** All financial entry/correction forms are exclusive to the record lists. */
  openForm(kind: FinanceForm): void {
    const has = (p: PlatformPermissionCode) => this.can(p);
    const allowed =
      (kind === 'sale' || kind === 'order' || kind === 'order-receipt')
        ? has('SALES_MANAGE')
        : (kind === 'cash' || kind === 'cash-metadata')
          ? has('FINANCE_VIEW') && has('CASHFLOW_MANAGE')
          : kind === 'statement'
            ? has('FINANCE_VIEW') && has('SETTLEMENTS_MANAGE')
            : has('FINANCE_VIEW') && has('PAYMENTS_RECORD');
    if (!allowed) return;
    const tab: FinanceTab =
      kind === 'sale' ? 'sales'
        : kind === 'order' ? 'orders'
        : kind === 'cash' || kind === 'cash-metadata' ? 'cash' : 'statements';
    if (kind === 'order-receipt') {
      if(this.selectedOrder) this.openOrderAction(this.selectedOrder,'receipt');
      return;
    }
    if ((kind === 'payment' || kind === 'payment-metadata') && !this.selectedStatement) return;
    if (kind === 'payment' && !['APPROVED', 'PARTIALLY_PAID'].includes(this.selectedStatement!.status)) return;
    if (kind === 'cash-metadata' && this.editingCashMetadataId == null) return;
    if (kind === 'payment-metadata' && this.editingPaymentMetadataId == null) return;
    if (kind === 'sale' && this.formKind !== 'sale') {
      this.saleDate = brazilToday();
      this.saleQuery = '';
      this.salePickerOpen = true;
      this.saleDetailsOpen = false;
      this.saleFeesOpen = false;
    }
    if (kind === 'order') this.cancelEditOrder();
    if (kind === 'cash') this.setContributorMode(this.cashForm.movementType === 'CONTRIBUTION' ? 'search' : 'manual');
    this.activeTab = tab;
    this.formKind = kind;
    this.screen = 'form';
    this.errorMessage = '';
    this.successMessage = '';
  }

  backToList(): void {
    if (this.saving) return;
    // Explicitly leaving a form abandons its draft. An in-flight failed request
    // stays on the form with its idempotency key so retry is still safe.
    if (this.formKind === 'sale') {
      this.saleRequestKey = '';
      this.saleLines = [];
      this.saleReference = '';
      this.buyerLabel = '';
      this.saleNotes = '';
      this.saleProcessingProvider = '';
      this.saleProcessingFeePercent = 0;
      this.saleProcessingFeeFixed = 0;
    }
    if (this.formKind === 'order') this.cancelEditOrder();
    if (this.formKind === 'order-receipt') {
      this.orderReceiptKey = '';
      this.orderReceiptAmount = 0;
      this.orderReceiptReference = '';
      this.orderReceiptNotes = '';
    }
    if (this.formKind === 'cash') {
      this.cashRequestKey = '';
      this.cashForm.amount = 0;
      this.cashForm.description = '';
      this.setContributorMode('manual');
      this.cashForm.externalReference = '';
      this.cashForm.notes = '';
    }
    if (this.formKind === 'statement') this.statementArtistId = null;
    if (this.formKind === 'payment') {
      this.paymentRequestKey = '';
      this.paymentAmount = 0;
      this.paymentReference = '';
      this.paymentNotes = '';
    }
    if (this.formKind === 'cash-metadata') this.cancelCashMetadataEdit();
    if (this.formKind === 'payment-metadata') this.cancelPaymentMetadataEdit();
    this.formKind = null;
    this.screen = 'browse';
    this.errorMessage = '';
  }

  get formTitle(): string {
    const titles: Record<FinanceForm, string> = {
      sale: 'Nova venda física', order: this.editingOrderId == null
        ? 'Nova encomenda' : 'Corrigir encomenda',
      'order-receipt': 'Anotar recebimento da encomenda',
      cash: 'Nova movimentação de caixa',
      statement: 'Novo fechamento mensal',
      payment: 'Registrar pagamento ao artista',
      'cash-metadata': 'Retificar lançamento de caixa',
      'payment-metadata': 'Retificar registro de pagamento'
    };
    return this.formKind ? titles[this.formKind] : '';
  }

  get addAction(): { kind: FinanceForm; label: string } | null {
    switch (this.activeTab) {
      case 'sales': return this.can('SALES_MANAGE')
        ? { kind: 'sale', label: 'Nova venda' } : null;
      case 'orders': return this.can('SALES_MANAGE')
        ? { kind: 'order', label: 'Nova encomenda' } : null;
      case 'cash': return this.can('CASHFLOW_MANAGE') && this.can('FINANCE_VIEW')
        ? { kind: 'cash', label: 'Nova movimentação' } : null;
      case 'statements': return this.can('SETTLEMENTS_MANAGE') && this.can('FINANCE_VIEW')
        ? { kind: 'statement', label: 'Novo fechamento' } : null;
      default: return null;
    }
  }

  reload(): void {
    if (!this.access?.enabled) {
      this.loading = false;
      return;
    }
    this.loading = true;
    this.errorMessage = '';
    const canReadSales = this.can('SALES_MANAGE') || this.can('FINANCE_VIEW');
    forkJoin({
      batches: this.safe(this.can('SALES_MANAGE') ? this.finance.availableBatches() : of([])),
      sales: this.safe(canReadSales ? this.finance.sales() : of([])),
      orders: this.safe(this.can('SALES_MANAGE') ? this.loadOrdersWithItems() : of([])),
      orderChoices: this.safe(this.can('SALES_MANAGE') ? this.finance.orderProductChoices() : of([])),
      royalties: this.safe(this.can('FINANCE_VIEW') ?
        this.finance.royalties(this.periodYear,this.periodMonth) : of([])),
      statements: this.safe(this.can('FINANCE_VIEW') ?
        this.finance.statements(this.periodYear,this.periodMonth) : of([])),
      cashMovements: this.safe(this.can('FINANCE_VIEW') ?
        this.finance.cashMovements(this.periodYear,this.periodMonth) : of([])),
      cashSummary: this.can('FINANCE_VIEW')
        ? this.finance.cashSummary(this.periodYear,this.periodMonth).pipe(
            catchError(() => {
              this.errorMessage = 'Não foi possível carregar o resumo financeiro.';
              return of(null);
            }))
        : of(null)
    }).pipe(takeUntil(this.destroy$)).subscribe({
      next: ({ batches, sales, orders, orderChoices, royalties, statements, cashMovements, cashSummary }) => {
        this.batches = batches;
        this.sales = sales;
        this.orders = orders;
        this.orderProductChoices = orderChoices;
        if (this.selectedOrderId != null && !orders.some(o => o.id === this.selectedOrderId)) {
          this.selectedOrderId = null;
          this.orderPayments = [];
        }
        this.royalties = royalties;
        this.statements = statements;
        this.cashMovements = cashMovements;
        this.cashSummary = cashSummary;
        this.loading = false;
        if (this.selectedStatementId != null &&
            !statements.some(s => s.id === this.selectedStatementId)) {
          this.selectedStatementId = null;
          this.statementDetails = [];
          this.payments = [];
        }
        if (this.selectedStatementId != null) this.loadStatementDetails();
      },
      error: () => {
        this.loading = false;
        this.errorMessage = 'Falha ao carregar os dados financeiros.';
      }
    });
  }

  private safe<T>(request: Observable<T>): Observable<T> {
    return request.pipe(catchError(() => {
      this.errorMessage = 'Algumas informações não puderam ser carregadas.';
      return of([] as unknown as T);
    }));
  }

  get filteredSaleBatches(): CommerceBatchForSale[] {
    const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const terms = normalize(this.saleQuery.trim()).split(/\s+/).filter(Boolean);
    return this.batches.filter(batch => {
      const text = normalize([batch.productName, batch.sku, batch.variantLabel || '',
        String(batch.batchId), String(batch.lotGroupId ?? '')].join(' '));
      return batch.availableUnits > 0 && terms.every(term => text.includes(term));
    });
  }

  get saleProductGroups(): {productId:number; name:string; batches:CommerceBatchForSale[]}[] {
    const groups = new Map<number,{productId:number; name:string; batches:CommerceBatchForSale[]}>();
    for (const batch of this.filteredSaleBatches) {
      let group = groups.get(batch.productId);
      if (!group) {
        group = {productId:batch.productId, name:batch.productName, batches:[]};
        groups.set(batch.productId,group);
      }
      group.batches.push(batch);
    }
    return [...groups.values()];
  }

  trackSaleProduct(_: number, group: {productId:number}): number { return group.productId; }
  trackSaleBatch(_: number, batch: CommerceBatchForSale): number { return batch.batchId; }

  saleVariantLabel(batch: CommerceBatchForSale): string {
    return batch.variantLabel?.replace(/(?:^|·\s*)(?:Tamanho|Cor):\s*/gi, match =>
      match.startsWith('·') ? '· ' : '') ||
      (batch.variantRequired ? 'Legado sem classificação' : 'Única');
  }

  saleNeedsBatchLabel(batch: CommerceBatchForSale): boolean {
    return this.batches.some(other => other.batchId !== batch.batchId &&
      other.productId === batch.productId &&
      this.saleVariantLabel(other) === this.saleVariantLabel(batch));
  }

  showSaleReview(review: boolean, anchor: HTMLElement): void {
    if (this.saving || !this.can('SALES_MANAGE')) return;
    this.salePickerOpen = !review;
    if (typeof anchor.scrollIntoView === 'function') anchor.scrollIntoView({block:'start'});
  }

  saleBatch(batchId: number | null): CommerceBatchForSale | undefined {
    return this.batches.find(batch => batch.batchId === batchId);
  }

  saleBatchLabel(batch: CommerceBatchForSale): string {
    const variant = batch.variantLabel || (batch.variantRequired ? 'Legado sem classificação' : '');
    return [variant, batch.lotGroupId != null ? 'Grupo #' + batch.lotGroupId : '',
      'Lote #' + batch.batchId].filter(Boolean).join(' · ');
  }

  saleRemaining(batch: CommerceBatchForSale): number {
    const quantity = this.saleLines.find(line => line.batchId === batch.batchId)?.quantity ?? 0;
    return Math.max(0, batch.availableUnits - (Number.isInteger(quantity) && quantity > 0 ? quantity : 0));
  }

  addBatchToSale(batchId: number): void {
    if (this.saving || !this.can('SALES_MANAGE')) return;
    const batch = this.saleBatch(batchId);
    if (!batch || this.saleRemaining(batch) < 1) return;
    const existing = this.saleLines.find(line => line.batchId === batchId);
    if (existing) {
      if (!Number.isInteger(existing.quantity) || existing.quantity < 1) return;
      existing.quantity++;
    } else {
      this.saleLines.push({batchId, quantity:1, unitPrice:batch.suggestedPrice});
    }
  }

  changeSaleQuantity(line: SaleDraftLine, delta: number): void {
    if (this.saving || !this.can('SALES_MANAGE')) return;
    const batch = this.saleBatch(line.batchId);
    const next = line.quantity + delta;
    if (!batch || !Number.isInteger(next) || next < 1 || next > batch.availableUnits) return;
    line.quantity = next;
  }

  get salePaymentLabel(): string {
    return this.quickPaymentMethods.find(method => method.value === this.salePaymentMethod)?.label ||
      ({BANK_TRANSFER:'Transferência',BANK_SLIP:'Boleto',OTHER:'Outro'} as Record<string,string>)[this.salePaymentMethod] || 'Pagamento';
  }

  get saleItemCount(): number {
    return this.saleLines.reduce((count,line) =>
      count + (Number.isInteger(line.quantity) && line.quantity > 0 ? line.quantity : 0), 0);
  }

  saleLineEstimate(line: SaleDraftLine): number {
    return Number.isInteger(line.quantity) && line.quantity > 0 &&
      Number.isFinite(line.unitPrice) && line.unitPrice >= 0
      ? Math.round(line.unitPrice * 100) * line.quantity / 100 : 0;
  }

  get saleGrossEstimate(): number {
    return this.saleLines.reduce((sum,line) => sum + Math.round(this.saleLineEstimate(line) * 100), 0) / 100;
  }

  get saleHasFees(): boolean {
    return this.saleProcessingFeePercent > 0 || this.saleProcessingFeeFixed > 0 ||
      !!this.saleProcessingProvider.trim();
  }

  get saleQuickPayment(): boolean {
    return this.quickPaymentMethods.some(method => method.value === this.salePaymentMethod);
  }

  chooseSalePayment(method: string): void {
    if (this.saving || !this.can('SALES_MANAGE')) return;
    this.salePaymentMethod = method;
    if (method === 'CARD_DEBIT' || method === 'CARD_CREDIT' || this.saleHasFees) this.saleFeesOpen = true;
  }

  addSaleLine(): void {
    if (!this.can('SALES_MANAGE')) return;
    const first = this.batches.find(b =>
      !this.saleLines.some(x => x.batchId === b.batchId));
    if (!first) {
      this.errorMessage = 'Não há outros lotes disponíveis para incluir na venda.';
      return;
    }
    this.saleLines.push({
      batchId: first.batchId,quantity: 1,unitPrice: first.suggestedPrice
    });
  }

  onBatchSelected(line: SaleDraftLine): void {
    const batch = this.batches.find(b => b.batchId === line.batchId);
    if (batch) line.unitPrice = batch.suggestedPrice;
  }

  removeSaleLine(index: number): void {
    this.saleLines.splice(index,1);
  }

  createSale(): void {
    if (this.saving) return;
    this.salePickerOpen = false;
    if (!this.can('SALES_MANAGE') || this.saleLines.length === 0) {
      this.errorMessage = 'Adicione pelo menos um lote à venda.';
      return;
    }
    const items: SaleLineInput[] = [];
    const ids = new Set<number>();
    for (const line of this.saleLines) {
      if (line.batchId == null || !Number.isInteger(line.quantity) || line.quantity <= 0
        || !Number.isFinite(line.unitPrice) || line.unitPrice < 0
        || ids.has(line.batchId)) {
        this.errorMessage = 'Confira os lotes, quantidades, preços e eventuais duplicidades.';
        return;
      }
      ids.add(line.batchId);
      items.push({batchId: line.batchId,quantity: line.quantity,unitPrice: line.unitPrice});
    }
    if (!this.saleRequestKey) this.saleRequestKey = crypto.randomUUID();
    this.mutate(this.finance.createSale({
      requestKey: this.saleRequestKey,channel: this.saleChannel,
      externalReference: this.saleReference.trim() || null,
      buyerLabel: this.buyerLabel.trim() || null,soldOn: this.saleDate,
      notes: this.saleNotes.trim() || null,items,
      paymentMethod: this.salePaymentMethod,
      processingProvider: this.saleProcessingProvider.trim() || null,
      processingFeePercent: this.saleProcessingFeePercent,
      processingFeeFixed: this.saleProcessingFeeFixed
    }), 'Venda registrada e royalties apurados.', () => {
      this.formKind = null;
      this.screen = 'browse';
      this.saleRequestKey = '';
      this.saleLines = [];
      this.saleReference = '';
      this.buyerLabel = '';
      this.saleNotes = '';
      this.saleProcessingProvider = '';
      this.saleProcessingFeePercent = 0;
      this.saleProcessingFeeFixed = 0;
    });
  }


  addOrderLine(): void {
    if (!this.can('SALES_MANAGE')) return;
    this.orderDraftLines.push({ productId:null,label:'',size:null,quantity:1,unitPrice:0 });
  }

  onOrderProductSelected(line: CommerceOrderLineInput): void {
    const product = this.orderProductChoices.find(item => item.id === line.productId);
    line.variantId=null;
    line.size=null;
    if (product) {
      line.label = product.name;
      line.unitPrice = product.suggestedPrice;
    }
  }

  orderProduct(line: CommerceOrderLineInput): CommerceOrderProductChoice | undefined {
    return this.orderProductChoices.find(p=>p.id===line.productId);
  }

  onOrderVariantSelected(line: CommerceOrderLineInput): void {
    const product=this.orderProduct(line);
    const variant=product?.variants?.find(v=>v.id===line.variantId);
    if(variant) line.unitPrice=variant.suggestedPrice;
    line.size=null;
  }

  removeOrderLine(index: number): void {
    this.orderDraftLines.splice(index,1);
  }

  createOrder(): void {
    if (!this.can('SALES_MANAGE') || !this.orderBuyer.trim() ||
        !this.orderDraftLines.length || !this.orderDate) {
      this.errorMessage = 'Informe comprador, data e pelo menos um item.';
      return;
    }
    if(this.orderDraftLines.some(line=>line.productId!=null && !!line.size?.trim())) {
      this.errorMessage='Classifique a variação antiga ou confirme a remoção do texto antigo.';
      return;
    }
    if(this.orderDraftLines.some(line=>line.productId!=null && this.orderProduct(line)?.variantRequired &&
        !this.orderProduct(line)?.variants?.some(v=>v.id===line.variantId))) {
      this.errorMessage='Selecione uma variação ativa para cada produto com variações.';
      return;
    }
    const lines = this.orderDraftLines.map(item => ({
      productId: item.productId || null,
      label: item.label.trim(),
      size: item.productId==null ? item.size?.trim() || null : null,
      ...(item.variantId!=null?{variantId:item.variantId}:{}),
      quantity: item.quantity,
      unitPrice: item.unitPrice
    }));
    if (lines.some(item => !item.label || !Number.isInteger(item.quantity) ||
        item.quantity < 1 || item.quantity > 100000 ||
        !Number.isFinite(item.unitPrice) || item.unitPrice < 0 ||
        Math.abs(Math.round(item.unitPrice * 100) - item.unitPrice * 100) > 0.0000001 ||
        (item.productId != null && (!Number.isInteger(item.productId) || item.productId < 1)))) {
      this.errorMessage = 'Revise descrições, tamanhos, quantidades e preços.';
      return;
    }
    const payload={
      buyerLabel:this.orderBuyer.trim(),channel:this.orderChannel,
      externalReference:this.orderReference.trim() || null,
      orderedOn:this.orderDate,expectedDeliveryOn:this.orderDueDate || null,
      notes:this.orderNotes.trim() || null,items:lines
    };
    const editing=this.editingOrderId;
    if(editing==null && !this.orderRequestKey) this.orderRequestKey=crypto.randomUUID();
    const request: Observable<unknown>=editing==null
      ? this.finance.createOrder({...payload,requestKey:this.orderRequestKey})
      : this.finance.updateOrder(editing,payload);
    this.mutate(request,editing==null
      ? 'Encomenda cadastrada sem movimentação de estoque ou royalties.'
      : 'Encomenda aberta corrigida; histórico financeiro preservado.', () => {
      this.cancelEditOrder();
      this.formKind = null;
      this.screen = 'browse';
    });
  }

  editOpenOrder(order: CommerceOrder): void {
    if(!this.can('SALES_MANAGE') || this.saving || order.status!=='OPEN') return;
    // Net paid = zero is insufficient: reversed receipts also freeze the
    // original order amount. The API rechecks this under the order lock.
    forkJoin({
      items:this.finance.orderItems(order.id),
      payments:this.finance.orderPayments(order.id)
    }).pipe(takeUntil(this.destroy$)).subscribe({
      next:({items,payments})=>{
        if(payments.length) {
          this.errorMessage='Há recebimentos registrados nesta encomenda. Não é possível alterar valores.';
          return;
        }
        this.editingOrderId=order.id;
        this.orderBuyer=order.buyerLabel;
        this.orderChannel=order.channel as 'EVENT'|'DIRECT'|'ONLINE'|'OTHER';
        this.orderReference=order.externalReference || '';
        this.orderDate=order.orderedOn;
        this.orderDueDate=order.expectedDeliveryOn || '';
        this.orderNotes=order.notes || '';
        this.orderDraftLines=items.map(item=>({
          productId:item.productId,label:item.label,size:item.size,variantId:item.variantId ?? null,
          quantity:item.quantity,unitPrice:item.unitPrice
        }));
        this.activeTab = 'orders';
        this.formKind = 'order';
        this.screen = 'form';
        this.errorMessage='';
      },
      error:()=>this.errorMessage='Não foi possível carregar os dados para correção.'
    });
  }

  cancelEditOrder(): void {
    this.editingOrderId=null;
    this.orderRequestKey='';
    this.orderBuyer='';
    this.orderChannel='DIRECT';
    this.orderReference='';
    this.orderDate=brazilToday();
    this.orderDueDate='';
    this.orderNotes='';
    this.orderDraftLines=[];
  }

  deleteUnusedOrder(order: CommerceOrder): void {
    if(!this.can('SALES_MANAGE') || this.saving || order.status!=='OPEN' ||
       !window.confirm('Excluir definitivamente esta encomenda sem recebimentos?')) return;
    this.mutate(this.finance.deleteUnusedOrder(order.id),
      'Encomenda nunca utilizada excluída.',()=>{
        if(this.editingOrderId===order.id) this.cancelEditOrder();
        if(this.selectedOrderId===order.id) this.selectedOrderId=null;
      });
  }

  selectOrder(order: CommerceOrder): void {
    if (!this.can('SALES_MANAGE') || this.saving || this.orderAction) return;
    this.selectedOrderId=this.selectedOrderId===order.id ? null : order.id;
  }

  /** Current API embeds item snapshots; older responses are hydrated automatically.
   * Bound fallback concurrency and preserve the original list order.
   * A failed item read must not hide the other orders or require expanding a card.
   */
  private loadOrdersWithItems(): Observable<CommerceOrder[]> {
    return this.finance.orders().pipe(
      switchMap(orders=>from(orders).pipe(
        mergeMap((order,index)=>{
          if(Array.isArray(order.items) && order.items.length>0) return of({index,order});
          return this.finance.orderItems(order.id).pipe(
            map(items=>({index,order:{...order,items}})),
            catchError(()=>of({index,order:{...order,items:undefined}}))
          );
        },6),
        toArray(),
        map(rows=>rows.sort((a,b)=>a.index-b.index).map(row=>row.order))
      ))
    );
  }

  get orderActionTitle(): string {
    const titles: Record<OrderAction,string>={
      production:'Encaminhar à produção',ready:'Marcar encomenda pronta',delivery:'Registrar entrega',
      cancel:'Cancelar encomenda',receipt:'Gerenciar recebimentos',reversal:'Estornar recebimento'
    };
    return this.orderAction ? titles[this.orderAction] : '';
  }

  get reversibleOrderPayments(): CommerceOrderPayment[] {
    return this.orderPayments.filter(p=>p.eventKind==='RECEIPT'&&!this.hasOrderPaymentReversal(p.id));
  }

  openOrderAction(order: CommerceOrder,action: OrderAction): void {
    if(!this.can('SALES_MANAGE')||this.saving||this.orderAction) return;
    if(action==='production'&&order.status!=='OPEN'||
       action==='ready'&&order.status!=='IN_PRODUCTION'||
       action==='delivery'&&order.status!=='READY'||
       action==='cancel'&&!['OPEN','IN_PRODUCTION','READY'].includes(order.status)) return;
    this.orderActionOrderId=order.id;
    this.orderAction=action;
    this.errorMessage='';
    this.orderCancellationReason='';
    this.orderDeliveryDate=brazilToday();
    this.orderReceiptKey='';
    this.orderReceiptAmount=0;
    this.orderReceiptDate=brazilToday();
    this.orderReceiptMethod='PIX';
    this.orderReceiptReference='';
    this.orderReceiptNotes='';
    this.orderReversalReason='';
    this.orderReversalKey='';
    this.orderReversalDate='';
    this.orderReversalTargetId=null;
    this.orderReversalSelectedId=null;
    this.orderPayments=[];
    this.orderActionLoading=false;
    this.orderActionPaymentsError=false;
    this.orderActionDialog?.nativeElement.showModal();
    if(action==='receipt'||action==='reversal') {
      const request=++this.orderActionRequest;
      this.orderActionLoading=true;
      this.finance.orderPayments(order.id).pipe(takeUntil(this.destroy$)).subscribe({
        next:payments=>{
          if(this.orderActionRequest!==request||this.orderActionOrderId!==order.id) return;
          this.orderPayments=payments;
          this.orderActionLoading=false;
        },
        error:()=>{
          if(this.orderActionRequest!==request||this.orderActionOrderId!==order.id) return;
          this.orderActionLoading=false;
          this.orderActionPaymentsError=true;
          this.errorMessage='Não foi possível carregar os recebimentos.';
        }
      });
    }
  }

  closeOrderAction(): void {
    if(this.saving) return;
    this.orderActionRequest++;
    this.orderAction=null;
    this.orderActionOrderId=null;
    this.orderActionLoading=false;
    this.orderActionPaymentsError=false;
    this.orderPayments=[];
    this.orderActionDialog?.nativeElement.close();
    this.errorMessage='';
  }

  confirmOrderReversal(): void {
    const payment=this.reversibleOrderPayments.find(p=>p.id===this.orderReversalSelectedId);
    if(payment) this.reverseOrderPayment(payment);
  }

  changeOrderStatus(status: CommerceOrderStatus): void {
    const order = this.selectedOrder;
    if (!this.can('SALES_MANAGE') || !order || this.saving) return;
    const reason = status === 'CANCELLED' ? this.orderCancellationReason.trim() : null;
    if (status === 'CANCELLED' && (!reason || reason.length < 3)) {
      this.errorMessage = 'Informe um motivo de cancelamento.';
      return;
    }
    if (!this.orderAction && !window.confirm('Confirmar a mudança de status? Esta ação fica no histórico de auditoria.')) return;
    this.mutate(this.finance.transitionOrder(order.id,status,
      status === 'DELIVERED' ? this.orderDeliveryDate : null,reason),
      'Status operacional da encomenda atualizado.',()=>{if(this.orderAction) this.closeOrderAction();});
  }

  receiveOrderPayment(): void {
    const order = this.selectedOrder;
    if (!this.can('SALES_MANAGE') || !order || this.orderActionLoading || this.orderActionPaymentsError || order.status === 'CANCELLED' ||
        !Number.isFinite(this.orderReceiptAmount) || this.orderReceiptAmount <= 0 ||
        this.orderReceiptAmount > order.totalAmount - order.paidAmount) {
      this.errorMessage = 'Informe recebimento positivo que não ultrapasse o saldo da encomenda.';
      return;
    }
    if (!this.orderReceiptKey) this.orderReceiptKey = crypto.randomUUID();
    this.mutate(this.finance.receiveOrderPayment(order.id,{
      requestKey:this.orderReceiptKey,amount:this.orderReceiptAmount,
      receivedOn:this.orderReceiptDate,paymentMethod:this.orderReceiptMethod,
      externalReference:this.orderReceiptReference.trim() || null,
      notes:this.orderReceiptNotes.trim() || null
    }), 'Recebimento registrado apenas na encomenda (não no caixa).',() => {
      if(this.orderAction) this.closeOrderAction();
      this.formKind = null;
      this.screen = 'browse';
      this.orderReceiptKey = '';
      this.orderReceiptAmount = 0;
      this.orderReceiptReference = '';
      this.orderReceiptNotes = '';
    });
  }

  hasOrderPaymentReversal(receiptId: number): boolean {
    return this.orderPayments.some(payment => payment.originalEventId === receiptId);
  }

  reverseOrderPayment(payment: CommerceOrderPayment): void {
    const order = this.selectedOrder;
    const reason = this.orderReversalReason.trim();
    if (!this.can('SALES_MANAGE') || !order || payment.eventKind !== 'RECEIPT' ||
        reason.length < 3 || this.orderPayments.some(p => p.originalEventId === payment.id)) {
      this.errorMessage = 'Informe motivo e selecione recebimento ainda não estornado.';
      return;
    }
    if (!this.orderAction && !window.confirm('Estornar o recebimento na encomenda sem excluir o histórico?')) return;
    if (!this.orderReversalKey || this.orderReversalTargetId !== payment.id) {
      this.orderReversalKey = crypto.randomUUID();
      this.orderReversalDate = brazilToday();
      this.orderReversalTargetId = payment.id;
    }
    this.mutate(this.finance.reverseOrderPayment(order.id,payment.id,
      this.orderReversalKey,this.orderReversalDate,reason),
      'Estorno de recebimento registrado.',() => {
        if(this.orderAction) this.closeOrderAction();
        this.orderReversalReason = '';
        this.orderReversalKey = '';
        this.orderReversalDate = '';
        this.orderReversalTargetId = null;
      });
  }

  selectSale(sale: CommercePhysicalSale): void {
    if (!this.can('SALES_MANAGE') && !this.can('FINANCE_VIEW')) return;
    this.selectedSaleId = sale.id;
    this.finance.saleItems(sale.id).pipe(takeUntil(this.destroy$)).subscribe({
      next: items => this.saleDetails = items,
      error: () => this.errorMessage = 'Não foi possível carregar os itens da venda.'
    });
  }

  startCancel(sale: CommercePhysicalSale): void {
    if (!this.can('SALES_MANAGE') || sale.status !== 'CONFIRMED') return;
    this.cancellationTarget = sale.id;
    this.cancellationReason = '';
  }

  cancelSale(): void {
    if (!this.can('SALES_MANAGE') || this.cancellationTarget == null) return;
    if (this.cancellationReason.trim().length < 3) {
      this.errorMessage = 'Informe um motivo para o cancelamento.';
      return;
    }
    if (!window.confirm('Confirmar cancelamento integral? O estoque retorna ao lote e os royalties são estornados apenas se ainda não fechados.')) {
      return;
    }
    const id=this.cancellationTarget;
    this.mutate(this.finance.cancelSale(id,this.cancellationReason.trim()),
      'Venda cancelada com estorno contábil.',() => {
        this.cancellationTarget = null;
        this.cancellationReason = '';
      });
  }

  changePeriod(): void {
    if (!this.can('FINANCE_VIEW')) return;
    this.selectedStatementId = null;
    this.statementDetails = [];
    this.payments = [];
    this.statementArtistId = null;
    this.reload();
  }

  createDraft(): void {
    if (!this.can('SETTLEMENTS_MANAGE') || !this.can('FINANCE_VIEW')
      || this.statementArtistId == null) return;
    this.mutate(this.finance.createStatement(
      this.statementArtistId,this.periodYear,this.periodMonth
    ),'Demonstrativo mensal criado. Revise antes de aprovar.', () => {
      this.formKind = null;
      this.screen = 'browse';
      this.statementArtistId = null;
    });
  }

  selectStatement(statement: CommerceStatement): void {
    if (!this.can('FINANCE_VIEW')) return;
    this.selectedStatementId = statement.id;
    this.loadStatementDetails();
  }

  private loadStatementDetails(): void {
    if (!this.can('FINANCE_VIEW') || this.selectedStatementId == null) return;
    const id=this.selectedStatementId;
    forkJoin({
      items:this.finance.statementItems(id),
      payments:this.finance.payments(id)
    }).pipe(takeUntil(this.destroy$)).subscribe({
      next: ({items,payments}) => {
        if (this.selectedStatementId !== id) return;
        this.statementDetails = items;
        this.payments = payments;
      },
      error: () => this.errorMessage = 'Falha ao carregar o demonstrativo.'
    });
  }

  approveStatement(): void {
    const statement=this.selectedStatement;
    if (!this.can('SETTLEMENTS_MANAGE') || !this.can('FINANCE_VIEW')
      || !statement || statement.status !== 'DRAFT') return;
    if (!window.confirm('Aprovar definitivamente este fechamento mensal? Os lançamentos e valores ficarão congelados.')) {
      return;
    }
    this.mutate(this.finance.approveStatement(statement.id),
      'Fechamento aprovado.');
  }

  discardStatement(): void {
    const statement=this.selectedStatement;
    if (!this.can('SETTLEMENTS_MANAGE') || !this.can('FINANCE_VIEW')
      || !statement || statement.status !== 'DRAFT') return;
    if (!window.confirm('Descartar o rascunho? O período será reaberto para correção das vendas.')) {
      return;
    }
    this.mutate(this.finance.discardStatement(statement.id),
      'Rascunho descartado.',() => {
        this.selectedStatementId = null;
        this.statementDetails = [];
        this.payments = [];
      });
  }

  recordPayment(): void {
    const statement=this.selectedStatement;
    if (!this.can('PAYMENTS_RECORD') || !this.can('FINANCE_VIEW') || !statement
      || !['APPROVED','PARTIALLY_PAID'].includes(statement.status)) return;
    if (!Number.isFinite(this.paymentAmount) || this.paymentAmount <= 0
      || this.paymentAmount > (this.statementBalance ?? 0) ||
      !this.paymentReference.trim()) {
      this.errorMessage = 'Informe um pagamento válido, com referência, que não exceda o saldo.';
      return;
    }
    if (!window.confirm('A transferência já foi realizada fora da plataforma? Registrar pagamento não envia dinheiro.')) {
      return;
    }
    if (!this.paymentRequestKey) this.paymentRequestKey=crypto.randomUUID();
    this.mutate(this.finance.recordPayment(statement.id,{
      requestKey: this.paymentRequestKey,amount:this.paymentAmount,
      paidOn:this.paymentDate,externalReference:this.paymentReference.trim(),
      notes:this.paymentNotes.trim() || null
    }), 'Pagamento externo registrado com auditoria.',() => {
      this.formKind = null;
      this.screen = 'browse';
      this.paymentRequestKey='';
      this.paymentAmount=0;
      this.paymentReference='';
      this.paymentNotes='';
    });
  }

  startPaymentMetadataEdit(payment: CommercePayment): void {
    if(!this.can('PAYMENTS_RECORD') || !this.can('FINANCE_VIEW')
      || payment.eventKind!=='PAYMENT') return;
    this.editingPaymentMetadataId=payment.id;
    this.paymentMetadataReference=payment.externalReference;
    this.paymentMetadataNotes=payment.notes || '';
    this.paymentMetadataReason='';
    this.openForm('payment-metadata');
  }

  cancelPaymentMetadataEdit(): void {
    this.editingPaymentMetadataId=null;
    this.paymentMetadataReason='';
  }

  submitPaymentMetadataCorrection(): void {
    const statement=this.selectedStatement;
    const id=this.editingPaymentMetadataId;
    if(!this.can('PAYMENTS_RECORD') || !this.can('FINANCE_VIEW') ||
       !statement || id==null || !this.paymentMetadataReference.trim() ||
       this.paymentMetadataReason.trim().length<3) {
      this.errorMessage='Informe a nova referência e o motivo da retificação.';
      return;
    }
    this.mutate(this.finance.correctArtistPaymentMetadata(statement.id,id,
      this.paymentMetadataReference.trim(),this.paymentMetadataNotes.trim() || null,
      this.paymentMetadataReason.trim()),
      'Referência/observação retificada; valor do repasse e histórico preservados.',
      ()=>{
        this.cancelPaymentMetadataEdit();
        this.formKind = null;
        this.screen = 'browse';
      });
  }

  togglePaymentMetadataHistory(paymentId:number): void {
    const statement=this.selectedStatement;
    if(!statement || !this.can('FINANCE_VIEW')) return;
    if(this.paymentMetadataHistoryId===paymentId) {
      this.paymentMetadataHistoryId=null;
      this.paymentMetadataHistoryRows=[];
      return;
    }
    this.paymentMetadataHistoryId=paymentId;
    this.paymentMetadataHistoryRows=[];
    this.paymentMetadataHistoryLoading=true;
    this.finance.artistPaymentMetadataHistory(statement.id,paymentId)
      .pipe(takeUntil(this.destroy$)).subscribe({
        next:rows=>{
          if(this.paymentMetadataHistoryId!==paymentId) return;
          this.paymentMetadataHistoryRows=rows;this.paymentMetadataHistoryLoading=false;
        },
        error:()=>{
          if(this.paymentMetadataHistoryId!==paymentId) return;
          this.paymentMetadataHistoryLoading=false;
          this.errorMessage='Não foi possível consultar o histórico de retificações do repasse.';
        }
      });
  }

  artistPaymentWasReversed(id: number): boolean {
    return this.payments.some(p=>p.eventKind==='REVERSAL' && p.originalPaymentId===id);
  }

  beginReverseArtistPayment(payment: CommercePayment): void {
    if(this.access?.owner!==true || payment.eventKind!=='PAYMENT' ||
       this.artistPaymentWasReversed(payment.id)) return;
    this.reversingArtistPaymentId=payment.id;
    this.reversingArtistPaymentReason='';
    this.reversingArtistPaymentDate=brazilToday();
  }

  cancelReverseArtistPayment(): void {
    this.reversingArtistPaymentId=null;
    this.reversingArtistPaymentReason='';
  }

  reverseArtistPayment(): void {
    const statement=this.selectedStatement;
    const paymentId=this.reversingArtistPaymentId;
    const reason=this.reversingArtistPaymentReason.trim();
    if(this.access?.owner!==true || !this.can('FINANCE_VIEW') ||
       !statement || paymentId==null || reason.length<3 ||
       !this.reversingArtistPaymentDate) {
      this.errorMessage='Informe o pagamento, a data e o motivo do estorno.';
      return;
    }
    if(!window.confirm('Registrar compensação contábil? Isto NÃO reembolsa o artista no banco. O pagamento original será mantido no histórico.')) {
      return;
    }
    this.mutate(this.finance.reverseArtistPayment(
      statement.id,paymentId,this.reversingArtistPaymentDate,reason
    ),'Estorno contábil registrado. Verifique o saldo do fechamento.',()=>{
      this.cancelReverseArtistPayment();
      this.selectStatement(statement);
    });
  }

  startCashMetadataEdit(movement:CommerceCashMovement): void {
    if(!this.can('CASHFLOW_MANAGE') || !this.can('FINANCE_VIEW')
      || movement.eventKind!=='POSTED') return;
    this.editingCashMetadataId=movement.id;
    this.cashMetadataDescription=movement.description;
    this.cashMetadataReference=movement.externalReference || '';
    this.cashMetadataNotes=movement.notes || '';
    this.cashMetadataReason='';
    this.openForm('cash-metadata');
  }

  cancelCashMetadataEdit(): void {
    this.editingCashMetadataId=null;
    this.cashMetadataReason='';
  }

  submitCashMetadataCorrection(): void {
    const id=this.editingCashMetadataId;
    if(!this.can('CASHFLOW_MANAGE') || !this.can('FINANCE_VIEW') ||
       id==null || !this.cashMetadataDescription.trim() ||
       this.cashMetadataReason.trim().length<3) {
      this.errorMessage='Informe a descrição e o motivo da retificação.';
      return;
    }
    this.mutate(this.finance.correctCashMetadata(id,
      this.cashMetadataDescription.trim(),this.cashMetadataReference.trim() || null,
      this.cashMetadataNotes.trim() || null,this.cashMetadataReason.trim()),
      'Dados administrativos retificados; valor financeiro preservado.',
      ()=>{
        this.cancelCashMetadataEdit();
        this.formKind = null;
        this.screen = 'browse';
      });
  }

  toggleCashMetadataHistory(id:number): void {
    if(!this.can('FINANCE_VIEW')) return;
    if(this.cashMetadataHistoryId===id) {
      this.cashMetadataHistoryId=null;
      this.cashMetadataHistoryRows=[];
      return;
    }
    this.cashMetadataHistoryId=id;
    this.cashMetadataHistoryRows=[];
    this.cashMetadataHistoryLoading=true;
    this.finance.cashMetadataHistory(id).pipe(takeUntil(this.destroy$)).subscribe({
      next:rows=>{
        if(this.cashMetadataHistoryId!==id) return;
        this.cashMetadataHistoryRows=rows;this.cashMetadataHistoryLoading=false;
      },
      error:()=>{
        if(this.cashMetadataHistoryId!==id) return;
        this.cashMetadataHistoryLoading=false;
        this.errorMessage='Não foi possível consultar o histórico de retificações do caixa.';
      }
    });
  }

  changeCashMovementType(type: CashMovementType): void {
    this.cashForm.movementType = type;
    this.setContributorMode(type === 'CONTRIBUTION' ? 'search' : 'manual');
  }

  setContributorMode(mode: 'search' | 'manual'): void {
    this.contributorMode = mode;
    this.updateContributorQuery('');
  }

  updateContributorQuery(query: string): void {
    this.contributorQuery = query;
    this.contributorLookupVersion++;
    this.contributorLoading = false;
    this.contributorSearched = false;
    this.contributorError = '';
    this.contributorChoices = [];
    this.selectedContributor = null;
    this.cashForm.counterpartyLabel = '';
    this.cashForm.counterpartyUserId = null;
  }

  searchContributors(): void {
    if (!this.can('CASHFLOW_MANAGE') || !this.can('FINANCE_VIEW') ||
        this.cashForm.movementType !== 'CONTRIBUTION' || this.contributorMode !== 'search') return;
    const query = this.contributorQuery.trim();
    if (query.length < 2) return;
    this.updateContributorQuery(this.contributorQuery);
    const version = this.contributorLookupVersion;
    this.contributorLoading = true;
    this.finance.searchContributors(query).pipe(takeUntil(this.destroy$)).subscribe({
      next: choices => {
        if (version !== this.contributorLookupVersion) return;
        this.contributorChoices = choices;
        this.contributorLoading = false;
        this.contributorSearched = true;
      },
      error: () => {
        if (version !== this.contributorLookupVersion) return;
        this.contributorLoading = false;
        this.contributorError = 'Não foi possível pesquisar contribuintes. Tente novamente.';
      }
    });
  }

  selectContributor(choice: CommerceContributorChoice): void {
    if (this.contributorMode !== 'search' || !this.contributorChoices.includes(choice)) return;
    this.selectedContributor = choice;
    this.cashForm.counterpartyLabel = choice.label;
    this.cashForm.counterpartyUserId = choice.userId;
  }

  createCashMovement(): void {
    if (!this.can('CASHFLOW_MANAGE') || !this.can('FINANCE_VIEW')) return;
    const form=this.cashForm;
    if (form.movementType === 'CONTRIBUTION' &&
        this.contributorMode === 'search' && !this.selectedContributor) {
      this.errorMessage = 'Selecione um contribuinte na pesquisa ou use a identificação avulsa.';
      return;
    }
    if (!Number.isFinite(form.amount) || form.amount <= 0
        || !form.category.trim() || !form.description.trim()
        || !form.counterpartyLabel.trim()) {
      this.errorMessage = 'Informe valor, categoria, descrição e origem/destino.';
      return;
    }
    if (!this.cashRequestKey) this.cashRequestKey=crypto.randomUUID();
    this.mutate(this.finance.createCashMovement({
      requestKey:this.cashRequestKey,
      movementType:form.movementType,
      amount:form.amount,
      occurredOn:form.occurredOn,
      category:form.category.trim(),
      description:form.description.trim(),
      counterpartyLabel:form.counterpartyLabel.trim(),
      counterpartyUserId:form.movementType === 'CONTRIBUTION' && this.contributorMode === 'manual'
        ? null : form.counterpartyUserId,
      contributorType:form.movementType === 'CONTRIBUTION' ? form.contributorType : null,
      contributionNature:form.movementType === 'CONTRIBUTION' ? form.contributionNature : null,
      paymentMethod:form.paymentMethod,
      externalReference:form.externalReference.trim() || null,
      notes:form.notes.trim() || null
    }), 'Movimentação registrada com histórico e auditoria.', () => {
      this.formKind = null;
      this.screen = 'browse';
      this.cashRequestKey = '';
      this.cashForm.amount = 0;
      this.cashForm.description = '';
      this.setContributorMode('manual');
      this.cashForm.externalReference = '';
      this.cashForm.notes = '';
    });
  }

  startCashReversal(movement: CommerceCashMovement): void {
    if (!this.can('CASHFLOW_MANAGE') || !this.can('FINANCE_VIEW')
        || movement.eventKind !== 'POSTED') return;
    this.cashReversalId = movement.id;
    this.cashReversalReason = '';
  }

  reverseCashMovement(): void {
    if (!this.can('CASHFLOW_MANAGE') || !this.can('FINANCE_VIEW')
        || this.cashReversalId == null || this.cashReversalReason.trim().length < 3) {
      this.errorMessage = 'Informe um motivo válido para o estorno.';
      return;
    }
    if (!window.confirm('Confirmar estorno compensatório? O lançamento original permanecerá no histórico.')) {
      return;
    }
    this.mutate(this.finance.reverseCashMovement(
      this.cashReversalId,this.cashReversalReason.trim()
    ), 'Movimentação estornada sem apagar o histórico.', () => {
      this.cashReversalId = null;
      this.cashReversalReason = '';
    });
  }

  private mutate(request: Observable<unknown>,message: string,after?: () => void): void {
    if (this.saving) return;
    this.saving = true;
    this.errorMessage = '';
    this.successMessage = '';
    request.pipe(takeUntil(this.destroy$)).subscribe({
      next: () => {
        this.saving = false;
        this.successMessage = message;
        after?.();
        this.reload();
      },
      error: error => {
        this.saving = false;
        this.errorMessage = error?.error?.message ||
          'O registro não foi confirmado. Verifique o histórico antes de repetir.';
      }
    });
  }
}
