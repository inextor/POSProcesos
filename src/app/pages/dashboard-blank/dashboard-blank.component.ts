import { Component } from '@angular/core';

import { BaseComponent } from '../../modules/shared/base/base.component';

@Component({
	selector: 'app-dashboard-blank',
	templateUrl: './dashboard-blank.component.html',
	styleUrl: './dashboard-blank.component.css',
	standalone: true,
	imports: []
})
export class DashboardBlankComponent extends BaseComponent
{
}
