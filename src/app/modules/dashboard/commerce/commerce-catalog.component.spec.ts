import { CommonModule } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { MatMenuModule } from '@angular/material/menu';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { RouterTestingModule } from '@angular/router/testing';
import { CommerceNavigationComponent } from './commerce-navigation.component';
import { of, throwError } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';
import { PlatformAccessService } from '../../../core/services/platform-access.service';
import { CommerceCatalogService } from '../../../core/services/commerce-catalog.service';
import { CommerceArtistService } from '../../../core/services/commerce-artist.service';
import { CommerceArtworkPreviewComponent } from './commerce-artwork-preview.component';
import { CommerceCatalogComponent } from './commerce-catalog.component';

describe('CommerceCatalogComponent', () => {
  let fixture: ComponentFixture<CommerceCatalogComponent>;
  let component: CommerceCatalogComponent;
  let access: jasmine.SpyObj<PlatformAccessService>;
  let catalog: jasmine.SpyObj<CommerceCatalogService>;
  let artists: jasmine.SpyObj<CommerceArtistService>;

  async function create(permissions: string[], owner = false, enabled = true,
    setupRequests?: () => void): Promise<void> {
    access = jasmine.createSpyObj<PlatformAccessService>('PlatformAccessService', ['myAccess']);
    catalog = jasmine.createSpyObj<CommerceCatalogService>('CommerceCatalogService', [
      'templates','artworks','suppliers','supplierChoices','products','productionBatches',
      'productArtworks','contracts','contractPreparations','prepareContract',
      'downloadPreparation','uploadSignedPreparation','cancelPreparation',
      'deleteUnsignedPreparation',
      'createArtwork','createTemplate',
      'createSupplier','createProduct','linkArtwork','createProductionBatch','createProductionLot',
      'productVariants','createVariant','createVariants','updateVariant','variantStatistics',
      'correctProductionBatch','productionBatchHistory',
      'searchArtists','downloadContract','terminateContract',
      'artworkFiles','uploadArtworkFile','downloadArtworkFile','archiveArtworkFile','setArtworkPreview','artworkPreview',
      'updateArtwork','setArtworkArchived','deleteArtwork','updateSupplier',
      'setSupplierActive','deleteSupplier','updateProduct','setProductActive','deleteProduct',
      'updateTemplate','setTemplateActive','deleteTemplate','unlinkArtwork'
    ]);
    artists = jasmine.createSpyObj<CommerceArtistService>('CommerceArtistService', [
      'profiles','registerExternal','updateArtist','issueInvitation','revokeInvitation'
    ]);
    artists.profiles.and.returnValue(of([]));
    artists.registerExternal.and.returnValue(of({ id: 44 }));
    artists.updateArtist.and.returnValue(of(void 0));
    catalog.updateArtwork.and.returnValue(of(void 0));
    catalog.setArtworkArchived.and.returnValue(of(void 0));
    catalog.deleteArtwork.and.returnValue(of(void 0));
    catalog.unlinkArtwork.and.returnValue(of(void 0));
    catalog.correctProductionBatch.and.returnValue(of(void 0));
    catalog.createProductionLot.and.returnValue(of({lotGroupId:90,batchIds:[91,92]}));
    catalog.productionBatchHistory.and.returnValue(of([]));
    artists.issueInvitation.and.returnValue(of({
      id:62,token:'a'.repeat(64),confirmationCode:'ABCD1234EF56',
      expiresAt:'2026-11-11T10:00:00'
    }));
    artists.revokeInvitation.and.returnValue(of(void 0));
    access.myAccess.and.returnValue(of({ enabled, owner, permissions }));
    catalog.artworks.and.returnValue(of([
      { id: 12, title: 'Arte A', artistUserId: 31, artistName: 'Artista',
        creationCost: 100, status: 'ACTIVE', description: null }
    ]));
    catalog.templates.and.returnValue(of([{
      id: 13, name: 'Royalties', fullText: 'Termos integrais do acordo.', modality: 'ROYALTY', royaltyMethod: 'PERCENT_GROSS',
      royaltyPercent: 10, royaltyFixedAmount: null, active: true, description: null
    }]));
    catalog.suppliers.and.returnValue(of([]));
    catalog.supplierChoices.and.returnValue(of([{ id: 8, name: 'Oficina' }]));
    catalog.products.and.returnValue(of([{
      id: 3, sku: 'SKU-3', name: 'Caneca', description: null,
      estimatedUnitCost: 20, suggestedPrice: 60, active: true,
      preferredSupplierId: 8, preferredSupplierName: 'Oficina'
    }]));
    catalog.productionBatches.and.returnValue(of([]));
    catalog.contracts.and.returnValue(of([]));
    catalog.contractPreparations.and.returnValue(of([]));
    catalog.prepareContract.and.returnValue(of({id:91}));
    catalog.uploadSignedPreparation.and.returnValue(of({id:92}));
    catalog.cancelPreparation.and.returnValue(of(void 0));
    catalog.deleteUnsignedPreparation.and.returnValue(of(void 0));
    catalog.artworkFiles.and.returnValue(of([]));
    catalog.productVariants.and.returnValue(of([]));
    catalog.variantStatistics.and.returnValue(of([]));
    catalog.createVariant.and.returnValue(of({id:71}));
    catalog.createVariants.and.returnValue(of({ids:[71,72]}));
    catalog.updateVariant.and.returnValue(of(void 0));
    catalog.uploadArtworkFile.and.returnValue(of({ id: 51 }));
    catalog.archiveArtworkFile.and.returnValue(of(void 0));
    catalog.setArtworkPreview.and.returnValue(of(void 0));
    catalog.productArtworks.and.returnValue(of([]));
    catalog.searchArtists.and.returnValue(of([{ id: 31, name: 'Artista' }]));
    catalog.createTemplate.and.returnValue(of({id: 60}));
    catalog.createArtwork.and.returnValue(of({ id: 14 }));
    catalog.linkArtwork.and.returnValue(of(void 0));

    setupRequests?.();

    await TestBed.configureTestingModule({
      declarations: [CommerceCatalogComponent, CommerceNavigationComponent],
      imports: [CommonModule, FormsModule, MatMenuModule, NoopAnimationsModule, RouterTestingModule, CommerceArtworkPreviewComponent],
      providers: [
        { provide: PlatformAccessService, useValue: access },
        { provide: CommerceCatalogService, useValue: catalog },
        { provide: CommerceArtistService, useValue: artists }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(CommerceCatalogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  afterEach(() => fixture?.destroy());

  it('does not query private catalog endpoints for unapproved people', async () => {
    await create([]);
    expect(fixture.nativeElement.textContent).toContain('Você não tem permissão');
    expect(catalog.artworks).not.toHaveBeenCalled();
    expect(catalog.products).not.toHaveBeenCalled();
    expect(catalog.templates).not.toHaveBeenCalled();
  });

  it('does not query other business areas for limited product managers', async () => {
    await create(['PRODUCTS_MANAGE']);
    expect(component.visibleTabs().map(t => t.key)).toEqual(['products']);
    expect(catalog.products).toHaveBeenCalledTimes(1);
    expect(catalog.artworks).not.toHaveBeenCalled();
    expect(catalog.templates).not.toHaveBeenCalled();
    expect(catalog.suppliers).not.toHaveBeenCalled();
  });

  it('reports failing contract-template endpoint without hiding successfully loaded artworks', async () => {
    await create(['ARTWORKS_MANAGE','CONTRACTS_MANAGE'],false,true,() => {
      catalog.templates.and.returnValue(throwError(() =>
        new HttpErrorResponse({status:500,statusText:'Internal Server Error'})));
    });
    expect(component.artworks.length).toBe(1);
    expect(component.templates.length).toBe(0);
    expect(component.loadErrorMessage).toContain('Modelos de contratos (HTTP 500)');
    expect(component.loadErrorMessage).not.toContain('Internal Server Error');
    component.selectTab('templates');
    expect(component.loadErrorMessage).toContain('Modelos de contratos (HTTP 500)');
  });

  it('highlights contract-template status separately from the model details', async () => {
    await create(['CONTRACTS_MANAGE']);
    component.selectTab('templates');
    fixture.detectChanges();

    const article = fixture.nativeElement.querySelector('section article') as HTMLElement;
    const activeBadge = article.querySelector('[aria-label="Modelo ativo"]') as HTMLElement;
    expect(activeBadge).toBeTruthy();
    expect(activeBadge.textContent).toContain('Ativo');
    expect(activeBadge.classList.contains('bg-emerald-50')).toBeTrue();

    component.templates[0].active = false;
    fixture.detectChanges();

    const inactiveBadge = article.querySelector('[aria-label="Modelo desativado"]') as HTMLElement;
    expect(inactiveBadge).toBeTruthy();
    expect(inactiveBadge.textContent).toContain('Desativado');
    expect(inactiveBadge.classList.contains('bg-amber-50')).toBeTrue();
    expect(article.querySelectorAll('[aria-label^="Modelo "]').length).toBe(1);
  });

  it('keeps the contract full text collapsed until the individual model is expanded', async () => {
    await create(['CONTRACTS_MANAGE'], false, true, () => {
      catalog.templates.and.returnValue(of([
        { id: 13, name: 'Modelo A', fullText: 'Cláusulas do modelo A.',
          modality: 'ROYALTY', royaltyMethod: 'PERCENT_GROSS',
          royaltyPercent: 10, royaltyFixedAmount: null, active: true, description: null },
        { id: 14, name: 'Modelo B', fullText: 'Cláusulas do modelo B.',
          modality: 'ROYALTY', royaltyMethod: 'PERCENT_GROSS',
          royaltyPercent: 15, royaltyFixedAmount: null, active: false, description: null }
      ]));
    });
    component.selectTab('templates');
    fixture.detectChanges();

    const articles = Array.from((fixture.nativeElement as HTMLElement)
      .querySelectorAll('section article')) as HTMLElement[];
    const first = articles[0].querySelector('details') as HTMLDetailsElement;
    const second = articles[1].querySelector('details') as HTMLDetailsElement;

    expect(first).toBeTruthy();
    expect(second).toBeTruthy();
    expect(first.open).toBeFalse();
    expect(second.open).toBeFalse();
    expect(first.querySelector('summary')?.textContent).toContain('Texto integral do contrato');
    expect(first.querySelector('p.whitespace-pre-wrap')?.textContent).toContain('Cláusulas do modelo A.');

    (first.querySelector('summary') as HTMLElement).click();
    fixture.detectChanges();
    expect(first.open).toBeTrue();
    expect(second.open).toBeFalse();

    (first.querySelector('summary') as HTMLElement).click();
    fixture.detectChanges();
    expect(first.open).toBeFalse();
  });

  it('continues to display legacy templates without full text', async () => {
    await create(['CONTRACTS_MANAGE'],false,true,() => {
      catalog.templates.and.returnValue(of([{
        id:13,name:'Modelo antigo',description:null,fullText:null,
        modality:'ROYALTY',royaltyMethod:'PERCENT_GROSS',
        royaltyPercent:10,royaltyFixedAmount:null,active:true
      }]));
    });
    component.selectTab('templates');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Modelo antigo');
    expect(fixture.nativeElement.textContent).toContain('Modelo antigo sem texto integral');
    expect((fixture.nativeElement as HTMLElement).querySelector('section article details')).toBeNull();
  });

  it('lets artist managers search real users and register artwork', async () => {
    await create(['ARTWORKS_MANAGE']);
    component.artistSearch = 'Art';
    component.searchForArtists();
    component.artworkForm = { title: 'Nova arte', description: '',
      artistUserId: 31, creationCost: 150 };
    component.createArtwork();

    expect(catalog.searchArtists).toHaveBeenCalledWith('Art');
    expect(catalog.createArtwork).toHaveBeenCalledWith(jasmine.objectContaining({
      artistUserId: 31, creationCost: 150
    }));
    expect(component.successMessage).toContain('Arte cadastrada');
  });

  it('requires both product and contract permissions to allocate royalty shares', async () => {
    await create(['PRODUCTS_MANAGE']);
    component.selectedProductId = 3;
    component.linkedArtworkId = 12;
    component.linkArtwork();
    expect(catalog.linkArtwork).not.toHaveBeenCalled();

    component.access = { enabled: true, owner: false,
      permissions: ['PRODUCTS_MANAGE','CONTRACTS_MANAGE'] };
    component.linkArtwork();
    expect(catalog.linkArtwork).toHaveBeenCalledWith(3,12,null);
  });

  it('limits document interactions to authorized contract managers', async () => {
    await create(['PRODUCTS_MANAGE']);
    expect(component.visibleTabs().some(t => t.key === 'contracts')).toBeFalse();
    expect(catalog.contracts).not.toHaveBeenCalled();
    expect(catalog.downloadContract).not.toHaveBeenCalled();
  });

  it('keeps only operational catalog and finance navigation, without Teams or Access', async () => {
    await create(['PRODUCTS_MANAGE']);
    const header = fixture.nativeElement.querySelector('header') as HTMLElement;
    expect(header.textContent).not.toContain('Equipe e Acessos');
    expect(header.textContent).not.toContain('Gerenciar permissões');
    expect(header.querySelector('a[href="/painel/gestao-comercial/financeiro"]')).toBeTruthy();
    expect(header.querySelector('a[href="/painel/gestao-comercial"]')).toBeNull();
  });

  it('restricts artwork file listing to explicitly authorized artwork managers', async () => {
    await create(['PRODUCTS_MANAGE']);
    expect(component.visibleTabs().some(tab => tab.key === 'files')).toBeFalse();
    expect(catalog.artworkFiles).not.toHaveBeenCalled();
    component.reloadFiles();
    expect(catalog.artworkFiles).not.toHaveBeenCalled();
  });

  it('uploads artwork source files only for authorized accounts and selected artwork', async () => {
    await create(['ARTWORKS_MANAGE']);
    const file = new File(['sample'], 'source.psd', { type: 'application/octet-stream' });
    component.artworkUpload = file;
    component.selectedArtworkId = 12;
    component.artworkFileKind = 'SOURCE';
    component.artworkFileDescription = 'Original editável';
    component.uploadArtworkFile();
    expect(catalog.uploadArtworkFile).toHaveBeenCalledWith(
      12,'SOURCE','Original editável',file);
    expect(component.successMessage).toContain('Arquivo da arte');
  });

  it('offers seven consolidated catalog sections to an authorized owner', async () => {
    await create([],true);
    expect(component.visibleTabs().length).toBe(7);
    expect(catalog.artworks).toHaveBeenCalled();
    expect(catalog.templates).toHaveBeenCalled();
    expect(catalog.suppliers).toHaveBeenCalled();
    expect(catalog.products).toHaveBeenCalled();
  });
  it('lets managers create Telegram artists without losing the pending artwork', async () => {
    await create(['ARTWORKS_MANAGE']);
    component.artworkForm.title = 'Arte encomendada';
    component.externalArtistForm.artistName = 'Artista Telegram';
    component.externalArtistForm.telegramHandle = '@canal';
    component.createExternalArtist();
    expect(artists.registerExternal).toHaveBeenCalledWith(jasmine.objectContaining({
      artistName: 'Artista Telegram', telegramHandle: '@canal',
      contactEmail: null
    }));
    expect(component.artworkForm.artistUserId).toBe(44);
    expect(component.artworkForm.title).toBe('Arte encomendada');
    expect(component.artistCandidates.some(a => a.id === 44)).toBeTrue();
  });

  it('only an owner can issue invitations for unactivated external artists', async () => {
    await create(['ARTWORKS_MANAGE'],false);
    const external = {
      userId:44,artistName:'Artista Telegram',telegramHandle:'@canal',
      instagramHandle:null,contactEmail:null,internalNotes:null,
      canInvite:1,createdAt:'2026-11-09'
    };
    component.issueInvitation(external);
    expect(artists.issueInvitation).not.toHaveBeenCalled();
    component.access={enabled:true,owner:true,permissions:[]};
    component.issueInvitation(external);
    expect(artists.issueInvitation).toHaveBeenCalledWith(44);
    expect(component.issuedInvitationLink).toContain('/artist-invite?token=');
    expect(component.issuedInvitationLink).not.toContain('artistUserId');
    expect(component.issuedInvitation?.confirmationCode).toBe('ABCD1234EF56');
    component.clearIssuedInvitation();
    expect(component.issuedInvitation).toBeNull();
  });

  it('never issues a new invite for already activated accounts', async () => {
    await create([],true);
    component.issueInvitation({
      userId:44,artistName:'Ativada',telegramHandle:null,
      instagramHandle:null,contactEmail:null,internalNotes:null,
      canInvite:0,createdAt:'2026-11-09'
    });
    expect(artists.issueInvitation).not.toHaveBeenCalled();
  });

  it('edits an artwork without creating a second artwork or changing its owner', async () => {
    await create(['ARTWORKS_MANAGE']);
    const artwork=component.artworks[0];
    component.startEditArtwork(artwork);
    expect(component.editingArtworkId).toBe(12);
    component.artworkForm.title='Arte corrigida';
    component.createArtwork();
    expect(catalog.updateArtwork).toHaveBeenCalledWith(12,jasmine.objectContaining({
      title:'Arte corrigida',artistUserId:31,creationCost:100
    }));
    expect(catalog.createArtwork).not.toHaveBeenCalled();
  });

  it('uses the API to archive an artwork and only deletes after confirmation', async () => {
    await create(['ARTWORKS_MANAGE']);
    const artwork=component.artworks[0];
    spyOn(window,'confirm').and.returnValue(true);
    component.toggleArtwork(artwork);
    expect(catalog.setArtworkArchived).toHaveBeenCalledWith(12,true);
    component.deleteArtwork(artwork);
    expect(catalog.deleteArtwork).toHaveBeenCalledWith(12);
  });

  it('allows updating administrative artist information without changing account credentials', async () => {
    await create(['ARTWORKS_MANAGE']);
    const artist={userId:35,artistName:'Artista externa',telegramHandle:'@ar',
      instagramHandle:null,contactEmail:null,internalNotes:null,
      canInvite:true,createdAt:'2026-11-09'};
    component.startEditArtist(artist);
    component.externalArtistForm.artistName='Artista revisada';
    component.createExternalArtist();
    expect(artists.updateArtist).toHaveBeenCalledWith(35,jasmine.objectContaining({
      artistName:'Artista revisada',telegramHandle:'@ar'
    }));
    expect(artists.registerExternal).not.toHaveBeenCalled();
  });

  it('corrects a lot with reason and never creates another lot', async () => {
    await create(['PRODUCTS_MANAGE','SUPPLIERS_MANAGE']);
    component.startEditBatch({
      id:45,productId:3,productName:'Caneca',supplierId:8,supplierName:'Oficina',
      quantity:20,unitCost:8,additionalCost:10,totalCost:170,
      producedOn:'2026-11-03',reference:'NF-1'
    });
    component.productionForm.reference='NF-2';
    component.batchCorrectionReason='Referência fiscal incorreta';
    component.createProduction();
    expect(catalog.correctProductionBatch).toHaveBeenCalledWith(45,
      jasmine.objectContaining({
        productId:3,supplierId:8,quantity:20,unitCost:8,reference:'NF-2'
      }),'Referência fiscal incorreta');
    expect(catalog.createProductionBatch).not.toHaveBeenCalled();
    expect(component.editingBatchId).toBeNull();
  });

  it('generates combinations and sends only selected catalog combinations in a single request', async () => {
    await create(['PRODUCTS_MANAGE']);
    const product=component.products[0];
    component.toggleVariants(product.id);
    component.variantAttributes=[{name:'Tamanho',value:'P\nM'},{name:'Cor',value:'Preta\nBranca'}];
    component.variantSuggestedPrice=70;
    component.generateVariantCombinations();
    expect(component.selectedVariantCount).toBe(4);
    component.variantCombinations[1].selected=false;
    component.variantCombinations[2].selected=false;
    component.saveVariant(product);
    expect(catalog.createVariants).toHaveBeenCalledWith(product.id,[
      {attributes:[{name:'Tamanho',value:'P'},{name:'Cor',value:'Preta'}],suggestedPrice:70,estimatedUnitCost:null},
      {attributes:[{name:'Tamanho',value:'M'},{name:'Cor',value:'Branca'}],suggestedPrice:70,estimatedUnitCost:null}
    ]);
    expect(catalog.createVariant).not.toHaveBeenCalled();
  });

  it('does not select existing combinations or duplicate options, even inactive variants', async () => {
    await create(['PRODUCTS_MANAGE']);
    const product=component.products[0];
    catalog.productVariants.and.returnValue(of([{
      id:10,productId:product.id,label:'Tamanho: M',active:false,suggestedPrice:null,estimatedUnitCost:null,
      attributes:[{name:'Tamanho',value:'M'}]
    }]));
    component.toggleVariants(product.id);
    component.variantAttributes[0].value='M\nm\nG';
    component.generateVariantCombinations();
    expect(component.variantCombinations.length).toBe(2);
    expect(component.variantCombinations[0].existing).toBeTrue();
    expect(component.selectedVariantCount).toBe(1);
    component.selectVariantCombinations(true);
    expect(component.selectedVariantCount).toBe(1);
    component.invalidateVariantCombinations();
    expect(component.selectedVariantCount).toBe(0);
  });

  it('bounds generated combinations before expanding the Cartesian product', async () => {
    await create(['PRODUCTS_MANAGE']);
    component.variantAttributes=[
      {name:'Tamanho',value:Array.from({length:11},(_,i)=>String(i)).join('\n')},
      {name:'Cor',value:Array.from({length:10},(_,i)=>String(i)).join('\n')}
    ];
    component.generateVariantCombinations();
    expect(component.variantCombinations.length).toBe(0);
    expect(component.errorMessage).toContain('100 combinações');
  });

  it('opens variant management without loading or showing performance even with finance access', async () => {
    await create(['PRODUCTS_MANAGE','FINANCE_VIEW']);
    component.activeTab='products';
    component.screen='browse';
    const product=component.products[0];
    component.toggleVariants(product.id);
    fixture.detectChanges();
    expect(catalog.productVariants).toHaveBeenCalledWith(product.id);
    expect(catalog.variantStatistics).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).not.toContain('Desempenho por variação');
    expect(fixture.nativeElement.textContent).toContain('Cadastrar combinações');
    expect(fixture.nativeElement.textContent).toContain('Característica');
    expect(fixture.nativeElement.textContent).toContain('Opções (uma por linha)');
    expect(fixture.nativeElement.textContent).toContain('uma opção por linha');
  });

  it('registers several active variants as one production lot with shared costs', async () => {
    await create(['PRODUCTS_MANAGE','SUPPLIERS_MANAGE']);
    component.products=[{...component.products[0],variantRequired:true,variants:[
      {id:21,productId:3,label:'Tamanho: P',active:true,suggestedPrice:60,estimatedUnitCost:20},
      {id:22,productId:3,label:'Tamanho: G',active:true,suggestedPrice:65,estimatedUnitCost:25},
      {id:23,productId:3,label:'Tamanho: GG',active:false,suggestedPrice:70,estimatedUnitCost:30}
    ]}];
    component.productionForm.productId=3;
    component.productionForm.supplierId=null;
    component.productionForm.producedOn='2026-11-03';
    component.productionForm.reference='NF-1';
    component.productionForm.additionalCost=10;
    component.onProductionProductSelected();
    component.addProductionLine();
    component.addProductionLine();
    expect(component.productionLines.length).toBe(2);
    component.productionLines[0].quantity=3;
    component.productionLines[1].quantity=7;
    expect(component.productionLineQuantity).toBe(10);
    expect(component.productionPreviewTotal).toBe(245);
    component.createProduction();
    expect(catalog.createProductionLot).toHaveBeenCalledWith({
      productId:3,supplierId:null,producedOn:'2026-11-03',reference:'NF-1',additionalCost:10,
      lines:[{variantId:21,quantity:3,unitCost:20},{variantId:22,quantity:7,unitCost:25}]
    });
    expect(catalog.createProductionBatch).not.toHaveBeenCalled();
  });

  it('creates a single stock batch without a supplier and keeps it visible', async () => {
    await create(['PRODUCTS_MANAGE','SUPPLIERS_MANAGE']);
    catalog.createProductionBatch.and.returnValue(of({id:45}));
    component.openCreate('production');
    component.productionForm.productId=3;
    component.productionForm.supplierId=null;
    component.productionForm.quantity=2;
    component.productionForm.unitCost=10;
    component.productionForm.producedOn='2026-11-03';
    component.createProduction();
    expect(catalog.createProductionBatch).toHaveBeenCalledWith(jasmine.objectContaining({
      productId:3,supplierId:null,quantity:2,unitCost:10
    }));
    component.batches=[{id:45,productId:3,productName:'Caneca',supplierId:null,supplierName:null,
      quantity:2,unitCost:10,additionalCost:0,totalCost:20,producedOn:'2026-11-03',reference:null}];
    component.selectTab('production');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Fornecedor: Não informado');
  });

  it('groups variant stock without merging unrelated legacy lots with identical numeric IDs', async () => {
    await create(['PRODUCTS_MANAGE','SUPPLIERS_MANAGE']);
    const base={productId:3,productName:'Caneca',supplierId:8,supplierName:'Oficina',
      producedOn:'2026-11-03',reference:'NF-1',unitCost:20,additionalCost:0};
    component.batches=[
      {...base,id:1,lotGroupId:3,variantId:21,variantLabel:'P',quantity:3,soldQuantity:1,totalCost:60},
      {...base,id:2,lotGroupId:3,variantId:22,variantLabel:'G',quantity:7,soldQuantity:2,totalCost:140},
      {...base,id:3,quantity:2,soldQuantity:0,totalCost:40}
    ];
    const groups=component.productionGroups;
    expect(groups.length).toBe(2);
    expect(groups[0].quantity).toBe(10);
    expect(groups[0].sold).toBe(3);
    expect(groups[0].total).toBe(200);
    expect(groups[0].rows.map(r=>r.id)).toEqual([1,2]);
    expect(groups[1].rows.map(r=>r.id)).toEqual([3]);
  });

  it('does not submit a production correction without justification', async () => {
    await create(['PRODUCTS_MANAGE','SUPPLIERS_MANAGE']);
    component.startEditBatch({
      id:45,productId:3,productName:'Caneca',supplierId:8,supplierName:'Oficina',
      quantity:20,unitCost:8,additionalCost:10,totalCost:170,
      producedOn:'2026-11-03',reference:'NF-1'
    });
    component.batchCorrectionReason='';
    component.createProduction();
    expect(catalog.correctProductionBatch).not.toHaveBeenCalled();
  });

  it('loads and displays before/after production revision history', async () => {
    await create(['PRODUCTS_MANAGE','SUPPLIERS_MANAGE']);
    catalog.productionBatchHistory.and.returnValue(of([{
      id:1,beforeJson:'{"quantity":10,"productId":3,"supplierId":8,"unitCost":10,"additionalCost":0,"producedOn":"2026-11-02","reference":"OLD"}',
      afterJson:'{"quantity":12,"productId":3,"supplierId":8,"unitCost":10,"additionalCost":0,"producedOn":"2026-11-02","reference":"NEW"}',
      reason:'Quantidade digitada errada',actorUserId:7,createdAt:'2026-11-09T13:00:00'
    }]));
    component.loadBatchHistory(45);
    expect(catalog.productionBatchHistory).toHaveBeenCalledWith(45);
    expect(component.batchRevisions.length).toBe(1);
    expect(component.describeBatchSnapshot(component.batchRevisions[0].afterJson))
      .toContain('12 un.');
  });

  it('renders readable artwork status using the same visual badge pattern as contract models', async () => {
    await create(['ARTWORKS_MANAGE']);
    const root = fixture.nativeElement as HTMLElement;
    const card = root.querySelector('#commerce-artwork-record-12') as HTMLElement;
    expect(card?.querySelector('button[aria-controls="commerce-artwork-details-12"]')).toBeTruthy();

    expect(card).toBeTruthy();
    const active = card.querySelector('[aria-label="Arte ativa"]') as HTMLElement;
    expect(active).toBeTruthy();
    expect(active.textContent?.trim()).toBe('Ativo');
    expect(active.classList.contains('bg-emerald-50')).toBeTrue();
    expect(active.classList.contains('rounded-full')).toBeTrue();
    expect(card.textContent).not.toContain('ACTIVE');

    component.artworks[0].status = 'ARCHIVED';
    fixture.detectChanges();

    const archived = card.querySelector('[aria-label="Arte arquivada"]') as HTMLElement;
    expect(archived).toBeTruthy();
    expect(archived.textContent?.trim()).toBe('Arquivado');
    expect(archived.classList.contains('bg-amber-50')).toBeTrue();
    expect(archived.classList.contains('rounded-full')).toBeTrue();
    expect(card.textContent).not.toContain('ARCHIVED');
  });

  it('keeps artwork browsing and editing on different screens', async () => {
    await create(['ARTWORKS_MANAGE']);
    expect(fixture.nativeElement.textContent).toContain('Artes cadastradas');
    component.openCreate('artworks');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Cadastrar arte');
    expect(fixture.nativeElement.textContent).not.toContain('Artes cadastradas');
    component.backToList();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Artes cadastradas');
  });

  it('starts with every artwork files and links section collapsed, even with an artwork selected', async () => {
    await create(['ARTWORKS_MANAGE']);
    const root = fixture.nativeElement as HTMLElement;
    const toggle = root.querySelector('button[aria-controls="commerce-artwork-details-12"]') as HTMLButtonElement;

    expect(component.selectedArtworkId).toBe(12);
    expect(component.expandedArtworkId).toBeNull();
    expect(toggle).toBeTruthy();
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(toggle.textContent).toContain('Ver arquivos e vínculos da arte');
    expect(root.querySelector('#commerce-artwork-details-12')).toBeNull();

    toggle.click();
    fixture.detectChanges();
    expect(component.selectedArtworkId).toBe(12);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(root.querySelector('#commerce-artwork-details-12')).toBeTruthy();

    toggle.click();
    fixture.detectChanges();
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(root.querySelector('#commerce-artwork-details-12')).toBeNull();
    // Collapsing must not clear the selection used by the file/contract workflows.
    expect(component.selectedArtworkId).toBe(12);
  });

  it('shows files and links only for the currently expanded artwork', async () => {
    await create(['ARTWORKS_MANAGE']);
    component.artworks.push({
      ...component.artworks[0], id: 23, title: 'Arte adicional'
    });
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const first = root.querySelector('button[aria-controls="commerce-artwork-details-12"]') as HTMLButtonElement;
    const second = root.querySelector('button[aria-controls="commerce-artwork-details-23"]') as HTMLButtonElement;
    expect(first.getAttribute('aria-expanded')).toBe('false');
    expect(second.getAttribute('aria-expanded')).toBe('false');

    first.click();
    fixture.detectChanges();
    expect(root.querySelector('#commerce-artwork-details-12')).toBeTruthy();

    second.click();
    fixture.detectChanges();
    expect(root.querySelector('#commerce-artwork-details-12')).toBeNull();
    expect(root.querySelector('#commerce-artwork-details-23')).toBeTruthy();
    expect(component.selectedArtworkId).toBe(23);

    component.selectTab('artworks');
    fixture.detectChanges();
    expect(component.expandedArtworkId).toBeNull();
    expect(root.querySelector('#commerce-artwork-details-23')).toBeNull();
    expect(component.selectedArtworkId).toBe(23);
  });

  it('shows private files within the selected artwork record, never under a detached tab', async () => {
    await create(['ARTWORKS_MANAGE']);
    catalog.artworkFiles.and.returnValue(of([{
      id: 51, artworkId: 12, kind: 'SOURCE', originalName: 'mascote.psd',
      extension: 'psd', mediaType: 'application/octet-stream', description: null,
      sha256: 'abc', sizeBytes: 4096, status: 'ACTIVE', uploadedByUserId: 1,
      createdAt: '2026-11-11T13:00:00', archivedAt: null
    }]));
    component.reloadFiles();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('mascote.psd');
    const toggle = (fixture.nativeElement as HTMLElement)
      .querySelector('button[aria-controls="commerce-artwork-details-12"]') as HTMLButtonElement;
    toggle.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('mascote.psd');
    expect(component.visibleTabs().some(tab => tab.key === 'files')).toBeFalse();
    component.openCreate('files', 12);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Enviar arquivo privado');
    expect(fixture.nativeElement.textContent).not.toContain('Artes cadastradas');
  });

  it('allows active supported images up to the original upload limit to be selected as the artwork preview', async () => {
    await create(['ARTWORKS_MANAGE']);
    catalog.artworkFiles.and.returnValue(of([{
      id: 51, artworkId: 12, kind: 'EXPORT', originalName: 'mascote.png',
      extension: 'png', mediaType: 'image/png', description: null,
      sha256: 'abc', sizeBytes: 4096, status: 'ACTIVE', uploadedByUserId: 1,
      createdAt: '2026-11-11T13:00:00', archivedAt: null
    }]));
    component.selectArtwork(12);
    fixture.detectChanges();
    const file = component.artworkFiles[0];
    expect(component.canPreviewArtworkFile(file)).toBeTrue();
    expect(component.canPreviewArtworkFile({...file, extension: 'svg', mediaType: 'image/svg+xml'})).toBeFalse();
    expect(component.canPreviewArtworkFile({...file, status: 'ARCHIVED'})).toBeFalse();
    expect(component.canPreviewArtworkFile({...file, sizeBytes: 6010000})).toBeTrue();
    expect(component.canPreviewArtworkFile({...file, sizeBytes: 26214401})).toBeFalse();
    expect(fixture.nativeElement.textContent).toContain('Definir como prévia');
    component.setArtworkPreview({...file, artworkId: 23}, true);
    expect(catalog.setArtworkPreview).not.toHaveBeenCalled();
    component.setArtworkPreview(file, true);
    expect(catalog.setArtworkPreview).toHaveBeenCalledWith(12, 51, true);
  });

  it('starts product artwork links collapsed even when a product is selected', async () => {
    await create(['PRODUCTS_MANAGE']);
    const root = fixture.nativeElement as HTMLElement;
    const toggle = root.querySelector('button[aria-controls="commerce-product-artworks-3"]') as HTMLButtonElement;

    expect(component.selectedProductId).toBe(3);
    expect(component.expandedProductId).toBeNull();
    expect(toggle).toBeTruthy();
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(toggle.textContent).toContain('Artes vinculadas');
    expect(root.querySelector('#commerce-product-artworks-3')).toBeNull();

    toggle.click();
    fixture.detectChanges();
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(root.querySelector('#commerce-product-artworks-3')).toBeTruthy();
    expect(component.selectedProductId).toBe(3);

    toggle.click();
    fixture.detectChanges();
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(root.querySelector('#commerce-product-artworks-3')).toBeNull();
    expect(component.selectedProductId).toBe(3);
  });

  it('expands only one product artwork listing and collapses on tab re-entry', async () => {
    await create(['PRODUCTS_MANAGE']);
    component.products.push({
      ...component.products[0], id: 4, name: 'Produto adicional', sku: 'SKU-4'
    });
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const first = root.querySelector('button[aria-controls="commerce-product-artworks-3"]') as HTMLButtonElement;
    const second = root.querySelector('button[aria-controls="commerce-product-artworks-4"]') as HTMLButtonElement;
    expect(first.getAttribute('aria-expanded')).toBe('false');
    expect(second.getAttribute('aria-expanded')).toBe('false');

    first.click();
    fixture.detectChanges();
    expect(root.querySelector('#commerce-product-artworks-3')).toBeTruthy();

    second.click();
    fixture.detectChanges();
    expect(root.querySelector('#commerce-product-artworks-3')).toBeNull();
    expect(root.querySelector('#commerce-product-artworks-4')).toBeTruthy();
    expect(component.selectedProductId).toBe(4);

    component.selectTab('products');
    fixture.detectChanges();
    expect(component.expandedProductId).toBeNull();
    expect(root.querySelector('#commerce-product-artworks-4')).toBeNull();
    expect(component.selectedProductId).toBe(4);
  });

  it('shows linked artwork names in product details without requiring contract management to view', async () => {
    await create(['PRODUCTS_MANAGE']);
    catalog.productArtworks.and.returnValue(of([{
      artworkId: 12, title: 'Arte do mascote', royaltyAllocationPercent: 50
    }]));
    component.reloadLinks();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('Arte do mascote');
    const toggle = (fixture.nativeElement as HTMLElement)
      .querySelector('button[aria-controls="commerce-product-artworks-3"]') as HTMLButtonElement;
    toggle.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Arte do mascote');
    expect(fixture.nativeElement.textContent).not.toContain('+ Vincular arte');
    component.openCreate('links', 3);
    expect(component.activeTab).toBe('products');
    component.access = { enabled: true, owner: false,
      permissions: ['PRODUCTS_MANAGE', 'CONTRACTS_MANAGE'] };
    component.openCreate('links', 3);
    fixture.detectChanges();
    expect(component.screen).toBe('form');
    expect(fixture.nativeElement.textContent).not.toContain('Catálogo de produtos');
  });

  it('preserves pending artwork values through separate external artist registration', async () => {
    await create(['ARTWORKS_MANAGE']);
    component.openCreate('artworks');
    component.artworkForm.title = 'Obra em andamento';
    component.openCreate('artists');
    component.externalArtistForm.artistName = 'Criadora';
    component.createExternalArtist();
    expect(component.activeTab).toBe('artworks');
    expect(component.screen).toBe('form');
    expect(component.artworkForm.title).toBe('Obra em andamento');
    expect(component.artworkForm.artistUserId).toBe(44);
  });

  it('visually relates each signed contract to its artwork and template', async () => {
    await create(['ARTWORKS_MANAGE','CONTRACTS_MANAGE']);
    catalog.contracts.and.returnValue(of([{
      id: 21, artworkId: 12, templateId: 13, artistUserId: 31,
      modality: 'ROYALTY', royaltyMethod: 'PERCENT_GROSS',
      royaltyPercent: 10, royaltyFixedAmount: null, oneTimeAmount: 0,
      effectiveFrom: '2026-11-01', effectiveUntil: null,
      sha256: 'abc123', sizeBytes: 5000, status: 'ACTIVE'
    }]));
    component.selectTab('contracts');
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Arte: Arte A');
    expect(text).toContain('Modelo: Royalties');
    expect(text).toContain('Assinado #21');
    component.openCreate('contracts', 12);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('Assinado #21');
    expect(fixture.nativeElement.textContent).toContain('Gerar PDF para assinatura');
  });

  it('filters visible products by name or SKU without changing the source list or querying the API', async () => {
    await create(['PRODUCTS_MANAGE']);
    const root = fixture.nativeElement as HTMLElement;
    component.catalogQuery = 'sku-3';
    fixture.detectChanges();
    expect(component.filteredProducts.map(item => item.id)).toEqual([3]);
    expect(component.catalogVisibleCount).toBe(1);
    component.catalogQuery = 'inexistente';
    fixture.detectChanges();
    expect(component.products.length).toBe(1);
    expect(root.textContent).toContain('Nenhum resultado para esta busca.');
    expect(catalog.products).toHaveBeenCalledTimes(1);
    component.selectTab('products');
    fixture.detectChanges();
    expect(component.catalogQuery).toBe('');
    expect(component.catalogVisibleCount).toBe(1);
  });

  it('does not expose search or other catalog tabs to a user without commercial access', async () => {
    await create([]);
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('nav[aria-label="Seções do catálogo"]')).toBeNull();
    expect(root.querySelector('input[type="search"]')).toBeNull();
  });

  it('collapses management actions in narrow product cards and keeps them available in wider cards', async () => {
    await create(['PRODUCTS_MANAGE']);
    component.products.push({...component.products[0],id:4,name:'Outro produto'});
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const first = root.querySelector<HTMLElement>('#commerce-product-record-3')!;
    const second = root.querySelector<HTMLElement>('#commerce-product-record-4')!;
    first.style.width='320px';
    second.style.width='320px';
    const firstToggle = first.querySelector<HTMLButtonElement>('[aria-controls="commerce-product-options-3"]')!;
    const secondToggle = second.querySelector<HTMLButtonElement>('[aria-controls="commerce-product-options-4"]')!;
    const firstPanel = first.querySelector<HTMLElement>('#commerce-product-options-3')!;
    const secondPanel = second.querySelector<HTMLElement>('#commerce-product-options-4')!;
    expect(firstToggle.getAttribute('aria-expanded')).toBe('false');
    expect(getComputedStyle(firstPanel).display).toBe('none');
    expect(getComputedStyle(firstToggle).display).not.toBe('none');
    firstToggle.click();
    fixture.detectChanges();
    expect(firstToggle.getAttribute('aria-expanded')).toBe('true');
    expect(getComputedStyle(firstPanel).display).toBe('block');
    expect(firstPanel.textContent).toContain('Editar');
    expect(firstPanel.textContent).toContain('Artes vinculadas');
    expect(firstPanel.querySelector('[aria-controls="commerce-product-variants-3"]')).toBeTruthy();
    expect(firstPanel.querySelector('[aria-label="Excluir produto se não utilizado"]')).toBeTruthy();
    secondToggle.click();
    fixture.detectChanges();
    expect(firstToggle.getAttribute('aria-expanded')).toBe('false');
    expect(getComputedStyle(firstPanel).display).toBe('none');
    expect(getComputedStyle(secondPanel).display).toBe('block');
    secondToggle.click();
    fixture.detectChanges();
    expect(getComputedStyle(secondPanel).display).toBe('none');
    first.style.width='560px';
    expect(getComputedStyle(firstToggle).display).toBe('none');
    expect(getComputedStyle(firstPanel).display).toBe('block');
  });

  it('shows a private product thumbnail only when preview metadata and artwork permission are present', async () => {
    await create(['PRODUCTS_MANAGE','ARTWORKS_MANAGE']);
    catalog.artworkPreview.and.returnValue(of(new Blob(['preview'],{type:'image/png'})));
    component.products[0] = {...component.products[0],primaryArtworkId:12,primaryArtworkTitle:'Arte A',primaryArtworkPreviewFileId:51};
    component.products.push({...component.products[0],id:4,primaryArtworkId:null,primaryArtworkPreviewFileId:null});
    component.selectTab('products');
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('#commerce-product-record-3 [data-product-preview]')).toBeTruthy();
    expect(root.querySelector('#commerce-product-record-4 [data-product-preview-placeholder]')).toBeTruthy();
    expect(root.querySelector('#commerce-product-record-3 [aria-controls="commerce-product-variants-3"]')).toBeTruthy();
    expect(root.querySelector('#commerce-product-record-3 [aria-controls="commerce-product-artworks-3"]')).toBeTruthy();
  });

  it('keeps product previews unavailable without artwork permission even if metadata is present', async () => {
    await create(['PRODUCTS_MANAGE']);
    component.products[0] = {...component.products[0],primaryArtworkId:12,primaryArtworkPreviewFileId:51};
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-product-preview]')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-product-preview-placeholder]')).toBeTruthy();
    expect(catalog.artworkPreview).not.toHaveBeenCalled();
  });

  it('shares the compact section selector and keeps catalog actions permission-filtered', async () => {
    await create(['ARTWORKS_MANAGE','PRODUCTS_MANAGE']);
    const root = fixture.nativeElement as HTMLElement;
    const trigger = root.querySelector('[data-commerce-section-trigger]') as HTMLButtonElement;
    trigger.click();
    fixture.detectChanges();
    await fixture.whenStable();
    const menu = document.querySelector('.commerce-section-menu') as HTMLElement;
    const options = Array.from(menu.querySelectorAll<HTMLButtonElement>('[data-commerce-section]'));
    expect(options.map(option => option.getAttribute('data-commerce-section'))).toEqual(['artworks','artists','products']);
    expect(menu.querySelector('[data-commerce-section="artworks"]')?.getAttribute('aria-current')).toBe('page');
    menu.querySelector<HTMLButtonElement>('[data-commerce-section="products"]')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(component.activeTab).toBe('products');
    expect(root.textContent).toContain('Catálogo de produtos');
    expect(root.querySelector('[data-commerce-toolbar]')).toBeTruthy();
    component.selectTab('contracts');
    expect(component.activeTab).toBe('products');
  });

  it('separates the catalog refresh action from navigation between sections', async () => {
    await create(['PRODUCTS_MANAGE']);
    const root = fixture.nativeElement as HTMLElement;
    const nav = root.querySelector('nav[aria-label="Seções do catálogo"]') as HTMLElement;
    const refresh = root.querySelector('button[aria-label="Atualizar dados do catálogo"]') as HTMLButtonElement;

    expect(nav).toBeTruthy();
    expect(refresh).toBeTruthy();
    expect(nav.contains(refresh)).toBeFalse();
    expect(nav.querySelectorAll('button').length).toBe(component.visibleTabs().length);
    expect(refresh.textContent).toContain('Atualizar dados');
    expect(refresh.querySelector('svg[aria-hidden="true"]')).toBeTruthy();

    const reload = spyOn(component, 'reload');
    refresh.click();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('renders the same fixed navigation base and link order as Financeiro', async () => {
    await create(['ARTWORKS_MANAGE']);
    const nav = fixture.nativeElement.querySelector('nav[aria-label="Áreas da Gestão Comercial"]') as HTMLElement;
    const links = Array.from(nav.querySelectorAll('a')) as HTMLAnchorElement[];
    expect(links.map(link => link.textContent?.trim())).toEqual(['Financeiro', 'Cadastros']);
    expect(links.map(link => new URL(link.href).pathname)).toEqual([
      '/painel/gestao-comercial/financeiro', '/painel/gestao-comercial/catalogo'
    ]);
    expect(links[1].getAttribute('aria-current')).toBe('page');
  });

  it('requires complete clauses in template editing and includes them in the API payload', async () => {
    await create(['CONTRACTS_MANAGE']);
    component.openCreate('templates');
    component.templateForm.name = 'Licença de obras';
    component.templateForm.fullText = '';
    component.createTemplate();
    expect(catalog.createTemplate).not.toHaveBeenCalled();
    component.templateForm.fullText = '1. A licença de reprodução não transfere direitos morais.';
    component.createTemplate();
    expect(catalog.createTemplate).toHaveBeenCalledWith(jasmine.objectContaining({
      fullText:'1. A licença de reprodução não transfere direitos morais.'
    }));
  });

  it('prepares a PDF using explicit legal parties without registering a signed contract', async () => {
    await create(['CONTRACTS_MANAGE']);
    component.selectTab('contracts');
    component.openCreate('contracts',12);
    component.contractForm.templateId=13;
    component.contractorParty={legalName:'Responsável',
      document:'12345678900',address:'Rua A',representative:''};
    component.artistParty={legalName:'Artista titular',
      document:'98765432100',address:'Rua B',representative:''};
    component.prepareContract();
    expect(catalog.prepareContract).toHaveBeenCalledWith(12,
      jasmine.objectContaining({
        templateId:13,
        contractor:jasmine.objectContaining({legalName:'Responsável'}),
        artist:jasmine.objectContaining({legalName:'Artista titular'})
      }));
    expect(catalog.uploadSignedPreparation).not.toHaveBeenCalled();
    expect(component.screen).toBe('browse');
  });

  it('registers a signed PDF only after explicit human review of a pending draft', async () => {
    await create(['CONTRACTS_MANAGE']);
    const item={
      id:91, artworkId:12,templateId:13,artistUserId:31,templateName:'Royalties',
      status:'PENDING' as const,signedContractId:null,effectiveFrom:'2026-11-12',
      effectiveUntil:null,createdAt:'2026-11-12T02:00:00',completedAt:null
    };
    component.openUploadPreparation(item);
    const file = new File(['%PDF-1.4\n%%EOF'],'assinado.pdf',{type:'application/pdf'});
    component.contractFile=file;
    component.uploadSignedPreparation();
    expect(catalog.uploadSignedPreparation).not.toHaveBeenCalled();
    component.signedFileReviewed=true;
    component.uploadSignedPreparation();
    expect(catalog.uploadSignedPreparation).toHaveBeenCalledWith(12,91,file);
    expect(component.screen).toBe('browse');
  });

  it('shows pending and signed preparations separately from signed contract history', async () => {
    await create(['CONTRACTS_MANAGE']);
    catalog.contractPreparations.and.returnValue(of([{
      id:91,artworkId:12,templateId:13,artistUserId:31,templateName:'Royalties',
      status:'PENDING',signedContractId:null,effectiveFrom:'2026-11-12',
      effectiveUntil:null,createdAt:'2026-11-12T02:00:00',completedAt:null
    }]));
    component.selectTab('contracts');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Aguardando assinatura');
    expect(fixture.nativeElement.textContent).toContain('Baixar PDF gerado');
    expect(fixture.nativeElement.textContent).not.toContain('+ Gerar contrato para assinatura');
  });

  it('shows readable labels in model cards and form while preserving enum values in the API payload', async () => {
    await create(['CONTRACTS_MANAGE'], false, true, () => {
      catalog.templates.and.returnValue(of([{
        id: 13, name: 'Compra única', description: null, fullText: 'Cláusulas do acordo.',
        modality: 'ONE_TIME_FEE', royaltyMethod: 'NONE', royaltyPercent: null,
        royaltyFixedAmount: null, active: true
      }]));
    });
    component.selectTab('templates');
    fixture.detectChanges();
    const listing = fixture.nativeElement.textContent as string;
    expect(listing).toContain('Pagamento único pela obra');
    expect(listing).toContain('Sem royalties previstos');
    expect(listing).not.toContain('ONE_TIME_FEE');

    component.openCreate('templates');
    component.templateForm = {
      ...component.templateForm, name: 'Compra única',
      modality: 'ONE_TIME_FEE', royaltyMethod: 'NONE',
      royaltyPercent: null, royaltyFixedAmount: null, fullText: 'Cláusulas do acordo.'
    };
    fixture.detectChanges();
    const form = fixture.nativeElement.textContent as string;
    expect(form).toContain('Os direitos concedidos dependem das cláusulas');
    expect(form).toContain('isso não exclui um pagamento único');
    component.createTemplate();
    expect(catalog.createTemplate).toHaveBeenCalledWith(jasmine.objectContaining({
      modality: 'ONE_TIME_FEE', royaltyMethod: 'NONE'
    }));
  });

  it('describes the legacy signed-contract snapshot without exposing raw contract codes', async () => {
    await create(['CONTRACTS_MANAGE'], false, true, () => {
      catalog.contracts.and.returnValue(of([{
        id: 21, artworkId: 12, templateId: 13, artistUserId: 31,
        modality: 'ONE_TIME_FEE', royaltyMethod: 'NONE',
        royaltyPercent: null, royaltyFixedAmount: null, oneTimeAmount: 800,
        effectiveFrom: '2026-11-01', effectiveUntil: null,
        sha256: 'abc123', sizeBytes: 5000, status: 'ACTIVE'
      }]));
    });
    component.selectTab('contracts');
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Pagamento único pela obra');
    expect(text).toContain('Sem royalties previstos');
    expect(text).toContain('Pagamento único acordado:');
    expect(text).not.toContain('ONE_TIME_FEE');
  });

  it('allows the owner to delete an unsigned draft and private PDF without signing it', async () => {
    await create(['CONTRACTS_MANAGE'],true);
    const draft = {
      id:91,artworkId:12,templateId:13,artistUserId:31,templateName:'Teste',
      status:'PENDING' as const,signedContractId:null,effectiveFrom:'2026-11-12',
      effectiveUntil:null,createdAt:'2026-11-12T02:00:00',completedAt:null
    };
    catalog.contractPreparations.and.returnValue(of([draft]));
    component.selectTab('contracts');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Excluir minuta e PDF definitivamente');
    spyOn(window,'confirm').and.returnValue(true);
    component.deleteUnsignedPreparation(draft);
    expect(catalog.deleteUnsignedPreparation).toHaveBeenCalledOnceWith(12,91);
    expect(component.successMessage).toContain('excluídos definitivamente');
  });

  it('never offers irreversible deletion to non-owners or for signed contracts', async () => {
    await create(['CONTRACTS_MANAGE'],false);
    const draft = {
      id:91,artworkId:12,templateId:13,artistUserId:31,templateName:'Teste',
      status:'CANCELLED' as const,signedContractId:null,effectiveFrom:'2026-11-12',
      effectiveUntil:null,createdAt:'2026-11-12T02:00:00',completedAt:'2026-11-12T02:30:00'
    };
    catalog.contractPreparations.and.returnValue(of([draft]));
    component.selectTab('contracts');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('Excluir minuta e PDF definitivamente');
    component.deleteUnsignedPreparation(draft);
    expect(catalog.deleteUnsignedPreparation).not.toHaveBeenCalled();
    component.access={enabled:true,owner:true,permissions:['CONTRACTS_MANAGE']};
    component.deleteUnsignedPreparation({...draft,status:'SIGNED',signedContractId:21});
    expect(catalog.deleteUnsignedPreparation).not.toHaveBeenCalled();
  });
});
