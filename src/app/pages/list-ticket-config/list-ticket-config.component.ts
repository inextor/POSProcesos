import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { filter, mergeMap } from 'rxjs';
import { BaseComponent } from '../../modules/shared/base/base.component';
import { RestSimple } from '../../modules/shared/services/Rest';
import { Ticket } from '../../modules/shared/RestModels';
import { LoadingComponent } from '../../components/loading/loading.component';
import { ModalComponent } from '../../components/modal/modal.component';

@Component({
	selector: 'app-list-ticket-config',
	standalone: true,
	imports: [
		CommonModule,
		FormsModule,
		RouterModule,
		LoadingComponent,
		ModalComponent,
	],
	templateUrl: './list-ticket-config.component.html',
	styleUrl: './list-ticket-config.component.css'
})
export class ListTicketConfigComponent extends BaseComponent implements OnInit
{
	rest_ticket: RestSimple<Ticket> = this.rest.initRestSimple<Ticket>('ticket');
	ticket_array: Ticket[] = [];
	ticket_to_copy: Ticket | null = null;
	new_ticket_name: string = '';
	show_copy_ticket: boolean = false;

	ngOnInit(): void
	{
		this.path = '/list-ticket-config';
		this.setTitle('Configuraciones de Ticket');
		this.loadTickets();
	}

	loadTickets(): void
	{
		this.is_loading = true;

		this.subs.sink = this.rest_ticket.search
		({
			limit: 9999,
			sort_order: ['name_ASC']
		})
		.subscribe
		({
			next: (response) =>
			{
				this.is_loading = false;
				this.ticket_array = response.data;
			},
			error: (error) => this.showError(error)
		});
	}

	showCopyTicket(ticket: Ticket): void
	{
		this.ticket_to_copy = ticket;
		this.new_ticket_name = '';
		this.show_copy_ticket = true;
	}

	buildTicketCopy(source: Ticket, new_name: string): Ticket
	{
		return { ...source, id: 0, name: new_name };
	}

	copyTicket(): void
	{
		if (!this.ticket_to_copy)
		{
			return;
		}

		if (!this.new_ticket_name.trim())
		{
			this.showError('El nombre es requerido');
			return;
		}

		this.is_loading = true;
		let ticket_id = this.ticket_to_copy.id;

		this.subs.sink = this.rest_ticket.get(ticket_id).subscribe
		({
			next: (response) => this.createTicketCopy(response),
			error: () => this.showError('Ocurrio un error al cargar la configuracion por favor intente de nuevo')
		});
	}

	createTicketCopy(source: Ticket): void
	{
		let copy = this.buildTicketCopy(source, this.new_ticket_name.trim());

		this.subs.sink = this.rest_ticket.create(copy).subscribe
		({
			next: () =>
			{
				this.showSuccess('La configuracion se copio con exito');
				this.show_copy_ticket = false;
				this.ticket_to_copy = null;
				this.new_ticket_name = '';
				this.loadTickets();
			},
			error: (error) => this.showError(error)
		});
	}

	deleteTicket(ticket: Ticket): void
	{
		this.subs.sink = this.confirmation.showConfirmAlert
		(
			ticket,
			'Confirmar eliminacion',
			'Eliminar configuracion "' + ticket.name + '"?'
		)
		.pipe
		(
			filter((result) => result.accepted),
			mergeMap(() => this.rest_ticket.delete(ticket))
		)
		.subscribe
		({
			next: () =>
			{
				this.showSuccess('Configuracion eliminada');
				this.loadTickets();
			},
			error: (error) => this.showError(error)
		});
	}
}
