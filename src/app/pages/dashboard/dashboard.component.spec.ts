import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { DashboardComponent } from './dashboard.component';
import { provideComponentMocks, createRestMock, createRestInstanceMock } from '../../modules/shared/test/test-mocks';
import { GetEmpty } from '../../modules/shared/GetEmpty';

describe('DashboardComponent', () => {
	async function createDashboard(rest: any): Promise<ComponentFixture<DashboardComponent>>
	{
		await TestBed.configureTestingModule({
			imports: [DashboardComponent],
			providers: provideComponentMocks({ rest })
		})
		.compileComponents();

		const fixture = TestBed.createComponent(DashboardComponent);
		fixture.detectChanges();
		return fixture;
	}

	function createRestWithSession(type: string, reports: any, me_user: any = null, me_fails = false): any
	{
		return createRestMock({
			user: { ...GetEmpty.user(), type },
			user_permission: { ...GetEmpty.user_permission(), reports },
			preferences: { ...GetEmpty.preferences(), name: 'Mi Tienda' },
			initRestSimple: () => createRestInstanceMock({
				get: () => me_fails ? throwError(() => new Error('me failed')) : of(me_user)
			})
		});
	}

	it('shows the header for a USER with reports permission', async () => {
		const fixture = await createDashboard(createRestWithSession('USER', 1));
		const component = fixture.componentInstance;
		const el = fixture.nativeElement as HTMLElement;

		expect(component.has_reports_permission).toBeTrue();
		expect(el.querySelector('h2')?.textContent).toContain('Mi Tienda');
		expect(el.querySelector('app-dashboard-blank')).toBeNull();
	});

	it('shows blank for a USER without reports permission', async () => {
		const fixture = await createDashboard(createRestWithSession('USER', 0));
		const component = fixture.componentInstance;
		const el = fixture.nativeElement as HTMLElement;

		expect(component.has_reports_permission).toBeFalse();
		expect(el.querySelector('app-dashboard-blank')).not.toBeNull();
		expect(el.querySelector('h2')).toBeNull();
	});

	it('shows blank for a CLIENT even with reports permission', async () => {
		const fixture = await createDashboard(createRestWithSession('CLIENT', 1));
		const component = fixture.componentInstance;
		const el = fixture.nativeElement as HTMLElement;

		expect(component.has_reports_permission).toBeFalse();
		expect(el.querySelector('app-dashboard-blank')).not.toBeNull();
		expect(el.querySelector('h2')).toBeNull();
	});

	it('uses the user returned by get me when there is no session user', async () => {
		const me_user = { ...GetEmpty.user(), type: 'USER' };
		const rest = createRestMock({
			user: null,
			user_permission: { ...GetEmpty.user_permission(), reports: 1 },
			preferences: { ...GetEmpty.preferences(), name: 'Mi Tienda' },
			initRestSimple: () => createRestInstanceMock({ get: () => of(me_user) })
		});

		const fixture = await createDashboard(rest);
		const component = fixture.componentInstance;
		const el = fixture.nativeElement as HTMLElement;

		expect(component.has_reports_permission).toBeTrue();
		expect(el.querySelector('h2')?.textContent).toContain('Mi Tienda');
	});

	it('keeps the session permission when get me fails', async () => {
		const fixture = await createDashboard(createRestWithSession('USER', 1, null, true));
		const component = fixture.componentInstance;

		expect(component.has_reports_permission).toBeTrue();
	});
});
