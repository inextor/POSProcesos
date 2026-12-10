import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { AgentCommissionGeneratorComponent } from './agent-commission-generator.component';
import { provideComponentMocks } from '../../modules/shared/test/test-mocks';

describe('AgentCommissionGeneratorComponent', () => {
  let component: AgentCommissionGeneratorComponent;
  let fixture: ComponentFixture<AgentCommissionGeneratorComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AgentCommissionGeneratorComponent],
      providers: provideComponentMocks()
    })
    .compileComponents();

    fixture = TestBed.createComponent(AgentCommissionGeneratorComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should default to the current month', () => {
    expect(component.start_date).toContain('T');
    expect(component.end_date).toContain('T');
    expect(component.end_date > component.start_date).toBeTrue();
  });

  it('should not include the formula flow (it lives in the agent detail page)', () => {
    const any_component = component as any;
    expect(any_component['calculateAgentFormulas']).toBeUndefined();
    expect(any_component['confirmGeneratePreview']).toBeUndefined();
    expect(any_component['show_preview']).toBeUndefined();
  });

  it('generateReport should load agents from the lightweight report', () => {
    const rest_any = (component as any).rest;
    rest_any.httpPost = jasmine.createSpy('httpPost').and.returnValue(of([
      { agent_id: '6129', agent_name: 'Abigail Rosales', total_paid: 681308.83, orders_count: 501, payments_count: 501 }
    ]));
    component.start_date = '2025-12-01T00:00';
    component.end_date = '2025-12-31T23:59';

    component.generateReport();

    expect(rest_any.httpPost).toHaveBeenCalledWith('reports/getCommissionAgentsByPayment.php', {
      date_start: '2025-12-01 00:00:00',
      date_end: '2025-12-31 23:59:59',
      billing_status: 'PENDING'
    });
    expect(component.summaries.length).toBe(1);
    expect(component.summaries[0].agent_name).toBe('Abigail Rosales');
    expect(component.summaries[0].orders_count).toBe(501);
    expect(component.is_loading).toBeFalse();
  });

  it('generateReport should reset loading on error', () => {
    const rest_any = (component as any).rest;
    rest_any.httpPost = jasmine.createSpy('httpPost').and.returnValue(throwError(() => new Error('boom')));
    spyOn(component, 'showError');

    component.generateReport();

    expect(component.showError).toHaveBeenCalled();
    expect(component.is_loading).toBeFalse();
    expect(component.summaries).toEqual([]);
  });
});
