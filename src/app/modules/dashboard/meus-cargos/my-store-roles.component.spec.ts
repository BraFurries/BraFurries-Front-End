import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { MyStoreRolesService, OwnedStoreRole } from '../../../core/services/my-store-roles.service';
import { MyStoreRolesComponent } from './my-store-roles.component';

describe('MyStoreRolesComponent', () => {
  let fixture: ComponentFixture<MyStoreRolesComponent>;
  let component: MyStoreRolesComponent;
  let service: jasmine.SpyObj<MyStoreRolesService>;
  const purple: OwnedStoreRole = { id: 1, guildId: '9', guildName: 'Aurora', roleId: '66', name: 'Cor roxa', equipped: true, syncStatus: 'APPLIED' };
  const blue: OwnedStoreRole = { id: 2, guildId: '9', guildName: 'Aurora', roleId: '67', name: 'Cor azul', equipped: false, syncStatus: 'APPLIED' };
  const star: OwnedStoreRole = { id: 3, guildId: '8', guildName: null, roleId: '70', name: 'Estrela', equipped: true, syncStatus: 'FAILED' };

  beforeEach(async () => {
    service = jasmine.createSpyObj('MyStoreRolesService', ['list', 'setEquipped']);
    service.list.and.returnValue(of({ roles: [purple, blue, star] }));
    await TestBed.configureTestingModule({
      imports: [MyStoreRolesComponent],
      providers: [{ provide: MyStoreRolesService, useValue: service }]
    }).compileComponents();
    fixture = TestBed.createComponent(MyStoreRolesComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('groups the roles by server and explains each state', () => {
    expect(component.groups.map(group => [group.guildName, group.roles.length])).toEqual([['Aurora', 2], ['Servidor', 1]]);
    const text = fixture.nativeElement.textContent;
    expect(text).toContain('No seu perfil do servidor');
    expect(text).toContain('Guardado com você');
    expect(text).toContain('tenta de novo sozinho');
    const switches = fixture.nativeElement.querySelectorAll('input[role="switch"]');
    expect(switches.length).toBe(3);
    expect(switches[0].getAttribute('aria-label')).toBe('Desequipar Cor roxa');
  });

  it('records the choice and follows Coddy until it is applied', fakeAsync(() => {
    service.setEquipped.and.returnValue(of({ ...purple, equipped: false, syncStatus: 'PENDING' }));
    service.list.and.returnValue(of({ roles: [{ ...purple, equipped: false, syncStatus: 'APPLIED' }, blue, star] }));

    component.toggle(purple, false);
    fixture.detectChanges();
    expect(service.setEquipped).toHaveBeenCalledWith(1, false);
    expect(fixture.nativeElement.textContent).toContain('Tirando do seu perfil');

    tick(4000);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('Tirando do seu perfil');
    expect(component.groups[0].roles[0].equipped).toBeFalse();
  }));

  it('keeps the previous state and says so when saving fails', () => {
    service.setEquipped.and.returnValue(throwError(() => new Error('offline')));
    component.toggle(blue, true);
    fixture.detectChanges();
    expect(component.groups[0].roles[1].equipped).toBeFalse();
    expect(fixture.nativeElement.textContent).toContain('Não foi possível salvar agora');
  });

  it('points to the store when there is nothing yet', () => {
    service.list.and.returnValue(of({ roles: [] }));
    component.load();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Nenhum cargo por aqui ainda');
  });
});
