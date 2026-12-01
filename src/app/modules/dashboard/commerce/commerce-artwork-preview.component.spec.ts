import { ElementRef, NgZone, SimpleChange } from '@angular/core';
import { fakeAsync, flushMicrotasks, tick } from '@angular/core/testing';
import { NEVER, of, throwError } from 'rxjs';
import { CommerceCatalogService } from '../../../core/services/commerce-catalog.service';
import { CommerceArtworkPreviewComponent } from './commerce-artwork-preview.component';

describe('CommerceArtworkPreviewComponent', () => {
  let catalog: jasmine.SpyObj<CommerceCatalogService>;
  let component: CommerceArtworkPreviewComponent;

  beforeEach(() => {
    catalog = jasmine.createSpyObj<CommerceCatalogService>('CommerceCatalogService', ['artworkPreview']);
    component = new CommerceArtworkPreviewComponent(catalog,
      new ElementRef(document.createElement('div')),
      new NgZone({enableLongStackTrace: false}), 'browser' as unknown as object);
    component.artworkId = 1;
    component.fileId = 2;
    component.eager = true;
  });

  afterEach(() => component.ngOnDestroy());

  it('starts priority thumbnails immediately and does not refetch on title changes', fakeAsync(() => {
    catalog.artworkPreview.and.returnValue(of(new Blob(['image'], {type:'image/webp'})));
    component.ngAfterViewInit();
    flushMicrotasks();
    const url = component.url;
    expect(url).toBeTruthy();
    expect(catalog.artworkPreview).toHaveBeenCalledOnceWith(1,2);
    component.ngOnChanges({title:new SimpleChange('Old','New',false)});
    expect(component.url).toBe(url);
    expect(catalog.artworkPreview).toHaveBeenCalledTimes(1);
  }));

  it('allows retry after a failed preview request', fakeAsync(() => {
    catalog.artworkPreview.and.returnValue(throwError(() => new Error('network')));
    component.ngAfterViewInit();
    flushMicrotasks();
    expect(component.failed).toBeTrue();
    catalog.artworkPreview.and.returnValue(of(new Blob(['image'], {type:'image/webp'})));
    component.retry();
    expect(component.failed).toBeFalse();
    expect(component.url).toBeTruthy();
    expect(catalog.artworkPreview).toHaveBeenCalledTimes(2);
  }));

  it('stops indefinite loading and offers retry after timeout', fakeAsync(() => {
    catalog.artworkPreview.and.returnValue(NEVER);
    component.ngAfterViewInit();
    flushMicrotasks();
    tick(20000);
    expect(component.failed).toBeTrue();
    expect(component.url).toBeNull();
  }));
});
