import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { of } from 'rxjs';

import { LoginComponent } from './login.component';
import { provideComponentMocks, createRestMock, createRestInstanceMock } from '../../modules/shared/test/test-mocks';
import { GetEmpty } from '../../modules/shared/GetEmpty';

describe('LoginComponent', () => {
	function createPermission(reports: any): any
	{
		return { ...GetEmpty.user_permission(), reports };
	}

	function createUser(type: string): any
	{
		return { ...GetEmpty.user(), type };
	}

	function createLoginResponse(type: string, reports: any): any
	{
		return {
			user: createUser(type),
			user_permission: createPermission(reports),
			token: '',
			session: { id: 'token-1' }
		};
	}

	async function createLogin(rest: any): Promise<{ fixture: ComponentFixture<LoginComponent>, component: LoginComponent, router: any }>
	{
		await TestBed.configureTestingModule({
			imports: [LoginComponent],
			providers: provideComponentMocks({ rest })
		})
		.compileComponents();

		const fixture = TestBed.createComponent(LoginComponent);
		const router: any = TestBed.inject(Router);
		fixture.detectChanges();
		return { fixture, component: fixture.componentInstance, router };
	}

	function createRestForLogin(response: any): any
	{
		return createRestMock({
			getUserFromSession: () => null,
			getPreferencesFromSession: () => GetEmpty.preferences(),
			initRest: () => createRestInstanceMock({ create: () => of(response) })
		});
	}

	it('getDashboardUrl returns reports dashboard for a USER with reports permission', async () => {
		const { component } = await createLogin(createRestForLogin(createLoginResponse('USER', 1)));

		expect(component.getDashboardUrl(createUser('USER'), createPermission(1))).toBe('/reports-dashboard');
		expect(component.getDashboardUrl(createUser('USER'), createPermission('1'))).toBe('/reports-dashboard');
	});

	it('getDashboardUrl returns blank dashboard without reports permission', async () => {
		const { component } = await createLogin(createRestForLogin(createLoginResponse('USER', 0)));

		expect(component.getDashboardUrl(createUser('USER'), createPermission(0))).toBe('/dashboard');
		expect(component.getDashboardUrl(createUser('CLIENT'), createPermission(1))).toBe('/dashboard');
		expect(component.getDashboardUrl(null, createPermission(1))).toBe('/dashboard');
		expect(component.getDashboardUrl(createUser('USER'), null)).toBe('/dashboard');
	});

	it('doLogin navigates to reports dashboard for a USER with reports permission', async () => {
		const { component, router } = await createLogin(createRestForLogin(createLoginResponse('USER', 1)));

		component.doLogin();

		expect(router.navigate).toHaveBeenCalledWith(['/reports-dashboard']);
	});

	it('doLogin navigates to blank dashboard for a USER without reports permission', async () => {
		const { component, router } = await createLogin(createRestForLogin(createLoginResponse('USER', 0)));

		component.doLogin();

		expect(router.navigate).toHaveBeenCalledWith(['/dashboard']);
	});

	it('doLogin navigates to return_url when present', async () => {
		const { component, router } = await createLogin(createRestForLogin(createLoginResponse('USER', 1)));
		component.return_url = '/list-order';

		component.doLogin();

		expect(router.navigate).toHaveBeenCalledWith(['/list-order']);
	});

	it('ngOnInit navigates a session USER with reports permission to reports dashboard', async () => {
		const session_user = createUser('USER');
		const rest = createRestMock({
			user: session_user,
			user_permission: createPermission(1),
			getUserFromSession: () => session_user,
			getPreferencesFromSession: () => GetEmpty.preferences()
		});

		const { router } = await createLogin(rest);

		expect(router.navigate).toHaveBeenCalledWith(['/reports-dashboard']);
	});

	it('ngOnInit navigates a session USER without reports permission to blank dashboard', async () => {
		const session_user = createUser('USER');
		const rest = createRestMock({
			user: session_user,
			user_permission: createPermission(0),
			getUserFromSession: () => session_user,
			getPreferencesFromSession: () => GetEmpty.preferences()
		});

		const { router } = await createLogin(rest);

		expect(router.navigate).toHaveBeenCalledWith(['/dashboard']);
	});
});
