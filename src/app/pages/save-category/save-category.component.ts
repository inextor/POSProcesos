import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { forkJoin, mergeMap, of } from 'rxjs';
import { BaseComponent } from '../../modules/shared/base/base.component';
import { RestSimple } from '../../modules/shared/services/Rest';
import { Category, Category_Tree, Producto_Servicio_Sat } from '../../modules/shared/RestModels';
import { GetEmpty } from '../../modules/shared/GetEmpty';
import { LoadingComponent } from '../../components/loading/loading.component';
import { ImageUploaderComponent } from '../../components/image-uploader/image-uploader.component';
import { CategorySearchComponent } from '../../modules/shared/components/category-search/category-search.component';

@Component({
	selector: 'app-save-category',
	imports: [CommonModule, FormsModule, RouterModule, LoadingComponent, ImageUploaderComponent, CategorySearchComponent],
	templateUrl: './save-category.component.html',
	styleUrl: './save-category.component.css'
})
export class SaveCategoryComponent extends BaseComponent implements OnInit {
	category: Category = GetEmpty.category();
	category_type: string = 'PRODUCT';
	productos_servicios_array: Producto_Servicio_Sat[] = [];
	sub_category_array: Category[] = [];

	rest_category: RestSimple<Category> = this.rest.initRestSimple<Category>('category');
	rest_category_tree: RestSimple<Category_Tree> = this.rest.initRestSimple<Category_Tree>('category_tree');
	rest_producto_servicio_sat: RestSimple<Producto_Servicio_Sat> = this.rest.initRestSimple<Producto_Servicio_Sat>('producto_servicio_sat');

	ngOnInit()
	{
		this.subs.sink = this.route.paramMap.pipe
		(
			mergeMap((param_map) =>
			{
				this.is_loading = true;

				if (param_map.has('type'))
				{
					this.category_type = param_map.get('type') || 'PRODUCT';
				}
				else
				{
					this.category_type = 'PRODUCT';
				}

				let category_ob = param_map.has('id') ? this.rest_category.get(param_map.get('id')) : of(GetEmpty.category());

				let tree_ob = param_map.has('id')
					? this.rest_category_tree.search({ eq: { parent_category_id: parseInt(param_map.get('id') as string) }, limit: 999999 })
					: of({ data: [], total: 0 });

				return forkJoin
				({
					productos_servicios: this.rest_producto_servicio_sat.search({ limit: 999999 }),
					category: category_ob,
					sub_category_array: tree_ob.pipe
					(
						mergeMap((response) =>
						{
							let ids: number[] = response.data.map((i) => i.child_category_id);

							if (ids.length == 0)
							{
								return of({ total: 0, data: [] as Category[] });
							}

							return this.rest_category.search({ csv: { id: ids }, limit: 999999 });
						})
					)
				});
			})
		).subscribe({
			next: (response) =>
			{
				this.is_loading = false;
				this.category = response.category;
				if (!this.category.id && !this.category.type)
				{
					this.category.type = this.category_type;
				}
				this.setTitle(this.category.id ? 'Editar Categoría ' + this.category.name : 'Nueva Categoría');
				this.category_type = this.category.type || 'PRODUCT';
				this.sub_category_array = response.sub_category_array.data;
				this.productos_servicios_array = response.productos_servicios.data;
			},
			error: (error: any) =>
			{
				this.is_loading = false;
				this.rest.showError(error);
			}
		});
	}

	save()
	{
		this.is_loading = true;

		let on_response = {
			next: () =>
			{
				this.is_loading = false;
				this.router.navigate(['/list-category', this.category.type || this.category_type]);
				this.rest.showSuccess('La categoría se actualizó exitosamente');
			},
			error: (error: any) =>
			{
				this.is_loading = false;
				this.rest.showError(error);
			}
		};

		let save_tree = () =>
		{
			let foo = this.sub_category_array.map((i) => ({
				parent_category_id: this.category.id,
				child_category_id: i.id
			}));

			return this.rest_category_tree.batchUpdate(foo);
		};

		if (this.category.id)
		{
			this.subs.sink = this.rest_category.update(this.category).pipe
			(
				mergeMap(() => save_tree())
			).subscribe(on_response);
		}
		else
		{
			if (!this.category.type)
			{
				this.category.type = this.category_type;
			}
			this.subs.sink = this.rest_category.create(this.category).pipe
			(
				mergeMap((response) =>
				{
					this.category = response;
					return save_tree();
				})
			).subscribe(on_response);
		}
	}

	onSubcategorySelected(sub_category_id: number | null)
	{
		if (sub_category_id == null)
		{
			return;
		}

		this.subs.sink = this.rest_category.get(sub_category_id).subscribe({
			next: (sub_category: Category) =>
			{
				this.onCategory(sub_category);
			},
			error: (error: any) => this.rest.showError(error)
		});
	}

	onCategory(category: Category)
	{
		if (category.id == this.category.id)
		{
			this.rest.showError('La categoría no puede ser subcategoria de si misma');
			return;
		}

		let index = this.sub_category_array.findIndex((i) => i.id == category.id);

		if (index == -1)
		{
			this.sub_category_array.push(category);
		}
		else
		{
			this.rest.showError('La categoría ya se encuentra en la lista de subcategorias');
		}
	}

	removeSubcategory(category: Category)
	{
		let index = this.sub_category_array.findIndex((i) => i.id == category.id);

		if (index !== -1)
		{
			if (!this.category.id)
			{
				this.sub_category_array.splice(index, 1);
				return;
			}

			this.subs.sink = this.rest_category_tree.search({
				eq: {
					parent_category_id: this.category.id,
					child_category_id: category.id
				},
				limit: 1
			}).pipe
			(
				mergeMap((response) =>
				{
					if (response.total)
					{
						return this.rest_category_tree.delete(response.data[0]);
					}

					return of(true);
				})
			).subscribe({
				next: () =>
				{
					this.sub_category_array.splice(index, 1);
				},
				error: (error: any) => this.rest.showError(error)
			});
		}
	}

	updateBackground(evt: Event)
	{
		let f = evt.target as HTMLInputElement;

		if (f.checked)
		{
			this.category.background = 'transparent';
		}
		else
		{
			this.category.background = '#000000';
		}
	}
}
