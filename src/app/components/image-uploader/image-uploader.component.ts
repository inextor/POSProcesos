import { Component, EventEmitter, Injector, Input, OnChanges, OnInit, Output, SimpleChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import { BaseComponent } from '../../modules/shared/base/base.component';
import { ImageUtils } from '../../modules/shared/ImageUtils';

@Component({
	selector: 'app-image-uploader',
	standalone: true,
	imports: [CommonModule],
	templateUrl: './image-uploader.component.html',
	styleUrl: './image-uploader.component.css'
})
export class ImageUploaderComponent extends BaseComponent implements OnInit, OnChanges
{
	@Input() width:number = 150;
	@Input() height:number = 150;
	@Input() image?:number | null = null;
	@Output() imageChange = new EventEmitter<number | null>();
	@Input() displayUploadedImageName = true;
	@Input() displayUploadedImage = true;
	@Input() container_classes:any = { 'avatar': true, 'avatar-4by3': true };
	@Input() image_classes:any = { 'avatar-img': true, 'rounded': true };
	@Input() max_height:number = 0;
	@Input() max_width:number = 0;
	@Input() can_be_deleted = false;

	image_url:string = '';

	constructor(injector:Injector)
	{
		super(injector);
	}

	ngOnInit():void
	{
		this.updateImageUrl();
	}

	ngOnChanges(_changes:SimpleChanges):void
	{
		this.updateImageUrl();
	}

	updateImageUrl():void
	{
		this.image_url = this.image ? this.rest.getImagePath(this.image) : '';
	}

	uploadImage(evt:any):void
	{
		if( evt.target.files.length )
		{
			let original:File = evt.target.files[0];
			ImageUtils.resizeImageFile(original, this.max_width, this.max_height).then((file) =>
			{
				this.subs.sink = this.rest.uploadImage(file, false, this.max_width, this.max_height).subscribe
				({
					next: (image_data) =>
					{
						if( this.displayUploadedImage )
						{
							this.image = image_data.id;
							this.updateImageUrl();
						}
						this.imageChange.emit(image_data.id);
					},
					error: (error) => this.showError(error)
				});
			});
		}
	}

	onDelete(evt:Event):void
	{
		evt.preventDefault();
		evt.stopPropagation();
		this.imageChange.emit(null);
		this.image = null;
		this.updateImageUrl();
	}
}
