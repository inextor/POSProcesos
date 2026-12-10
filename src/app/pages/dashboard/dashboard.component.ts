import { Component, OnInit } from '@angular/core';

import { BaseComponent } from '../../modules/shared/base/base.component';
import { DashboardBlankComponent } from '../dashboard-blank/dashboard-blank.component';
import { RestSimple } from '../../modules/shared/services/Rest';
import { User } from '../../modules/shared/RestModels';

@Component({
	selector: 'app-dashboard',
	templateUrl: './dashboard.component.html',
	styleUrl: './dashboard.component.css',
	standalone: true,
	imports: [DashboardBlankComponent]
})
export class DashboardComponent extends BaseComponent implements OnInit
{
	rest_user: RestSimple<User> = this.rest.initRestSimple<User>('user');
	has_reports_permission = false;

	ngOnInit(): void
	{
		this.refreshHasReportsPermission();

		this.subs.sink = this.rest_user.get('me').subscribe({
			next: (user) =>
			{
				if (user)
				{
					this.rest.user = user;
					localStorage.setItem('user', JSON.stringify(user));
				}
				this.refreshHasReportsPermission();
			},
			error: () =>
			{
				this.refreshHasReportsPermission();
			}
		});
	}

	refreshHasReportsPermission()
	{
		this.has_reports_permission = this.rest.user?.type == 'USER' && this.rest.user_permission?.reports == 1;
	}
}
