import { ComponentFixture, TestBed } from '@angular/core/testing';

import { DashboardBlankComponent } from './dashboard-blank.component';
import { provideComponentMocks } from '../../modules/shared/test/test-mocks';

describe('DashboardBlankComponent', () => {
	let component: DashboardBlankComponent;
	let fixture: ComponentFixture<DashboardBlankComponent>;

	beforeEach(async () => {
		await TestBed.configureTestingModule({
			imports: [DashboardBlankComponent],
			providers: provideComponentMocks()
		})
		.compileComponents();

		fixture = TestBed.createComponent(DashboardBlankComponent);
		component = fixture.componentInstance;
		fixture.detectChanges();
	});

	it('should create', () => {
		expect(component).toBeTruthy();
	});

	it('should render blank', () => {
		const el = fixture.nativeElement as HTMLElement;

		expect(el.innerHTML.trim()).toBe('');
		expect(el.textContent?.trim()).toBe('');
	});
});
