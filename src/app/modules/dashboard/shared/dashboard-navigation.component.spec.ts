import { DashboardNavigationComponent } from './dashboard-navigation.component';

describe('DashboardNavigationComponent', () => {
  let component: DashboardNavigationComponent;

  beforeEach(() => {
    component = new DashboardNavigationComponent();
    component.tabs = [{key: 'one', label: 'First'}, {key: 'two', label: 'Second'}];
    component.selectedTab = 'one';
  });

  it('emits only selectable, changed tabs', () => {
    const emit = spyOn(component.sectionChange, 'emit');
    component.choose('unknown');
    component.choose('one');
    expect(emit).not.toHaveBeenCalled();
    component.choose('two');
    expect(emit).toHaveBeenCalledOnceWith('two');
    expect(component.activeLabel).toBe('First');
  });

  it('blocks section changes and refresh when disabled', () => {
    const select = spyOn(component.sectionChange, 'emit');
    const refresh = spyOn(component.refresh, 'emit');
    component.showRefresh = true;
    component.disabled = true;
    component.choose('two');
    component.requestRefresh();
    expect(select).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });

  it('emits refresh only if available and enabled', () => {
    const refresh = spyOn(component.refresh, 'emit');
    component.requestRefresh();
    component.showRefresh = true;
    component.refreshDisabled = true;
    component.requestRefresh();
    expect(refresh).not.toHaveBeenCalled();
    component.refreshDisabled = false;
    component.requestRefresh();
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});
