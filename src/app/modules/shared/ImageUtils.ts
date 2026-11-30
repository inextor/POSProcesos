export class ImageUtils
{
	static readonly OUTPUT_QUALITY = 0.9;
	static readonly WEBP_MIME = 'image/webp';
	private static readonly WEBP_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
	private static readonly WEBP_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp'];

	static isSvg(file:File):boolean
	{
		return file.type === 'image/svg+xml' || /\.svg$/i.test( file.name );
	}

	static resizableType(file:File):string | null
	{
		if( ImageUtils.isSvg( file ) )
			return null;

		if( ImageUtils.WEBP_TYPES.indexOf( file.type ) !== -1 )
			return ImageUtils.WEBP_MIME;

		const ext_match = /\.([^.]+)$/.exec( file.name.toLowerCase() );
		if( ext_match && ImageUtils.WEBP_EXTENSIONS.indexOf( ext_match[1] ) !== -1 )
			return ImageUtils.WEBP_MIME;

		return null;
	}

	static getTargetSize(natural_width:number, natural_height:number, max_width:number = 0, max_height:number = 0):{width:number,height:number}
	{
		if( !(natural_width > 0) || !(natural_height > 0) )
			return { width: natural_width, height: natural_height };

		const max_w = max_width > 0 ? max_width : 0;
		const max_h = max_height > 0 ? max_height : 0;

		if( max_w <= 0 && max_h <= 0 )
			return { width: natural_width, height: natural_height };

		let scale = 1;
		if( max_w > 0 )
			scale = Math.min( scale, max_w / natural_width );
		if( max_h > 0 )
			scale = Math.min( scale, max_h / natural_height );

		if( scale >= 1 )
			return { width: natural_width, height: natural_height };

		return {
			width: Math.max( 1, Math.round( natural_width * scale ) ),
			height: Math.max( 1, Math.round( natural_height * scale ) )
		};
	}

	static resizeImageFile(file:File, max_width:number = 0, max_height:number = 0):Promise<File>
	{
		const output_type = ImageUtils.resizableType( file );
		if( output_type === null )
			return Promise.resolve( file );

		return ImageUtils.decodeImage( file ).then((source) =>
		{
			const natural_width = (source as ImageBitmap).width || (source as HTMLImageElement).naturalWidth;
			const natural_height = (source as ImageBitmap).height || (source as HTMLImageElement).naturalHeight;
			const target = ImageUtils.getTargetSize( natural_width, natural_height, max_width, max_height );

			if( target.width <= 0 || target.height <= 0 )
				return file;

			const canvas = document.createElement('canvas');
			canvas.width = target.width;
			canvas.height = target.height;

			const ctx = canvas.getContext('2d');
			if( !ctx )
				return file;

			ctx.drawImage( source, 0, 0, target.width, target.height );

			if( typeof (source as ImageBitmap).close === 'function' )
				( source as ImageBitmap ).close();

			return new Promise<File>((resolve) =>
			{
				canvas.toBlob((blob) =>
				{
					if( !blob || blob.size === 0 )
					{
						resolve( file );
						return;
					}

					ImageUtils.verifyBlob( blob, target.width, target.height ).then((valid) =>
					{
						if( !valid )
						{
							resolve( file );
							return;
						}
						const base_name = file.name.replace(/\.[^.]*$/, '');
						resolve( new File([blob], `${base_name}.webp`, { type: output_type, lastModified: Date.now() }) );
					});
				}, output_type, ImageUtils.OUTPUT_QUALITY );
			});
		}).catch(() => file );
	}

	private static verifyBlob(blob:Blob, width:number, height:number):Promise<boolean>
	{
		const url = URL.createObjectURL( blob );
		return new Promise<boolean>((resolve) =>
		{
			const img = new Image();
			img.onload = () =>
			{
				URL.revokeObjectURL( url );
				const portrait = (img.naturalWidth === height && img.naturalHeight === width);
				resolve( (img.naturalWidth === width && img.naturalHeight === height) || portrait );
			};
			img.onerror = () =>
			{
				URL.revokeObjectURL( url );
				resolve( false );
			};
			img.src = url;
		});
	}

	private static decodeImage(file:File):Promise<ImageBitmap | HTMLImageElement>
	{
		if( typeof createImageBitmap === 'function' )
		{
			try
			{
				// No options: imageOrientation already defaults to 'from-image' per spec.
				const decoded = createImageBitmap( file );
				if( decoded && typeof decoded.then === 'function' )
					return decoded.catch(() => ImageUtils.decodeWithElement( file ) );
				return decoded;
			}
			catch(_e)
			{
				// Fall through to the <img> element fallback below.
			}
		}

		return ImageUtils.decodeWithElement( file );
	}

	private static decodeWithElement(file:File):Promise<HTMLImageElement>
	{
		const url = URL.createObjectURL( file );
		return new Promise<HTMLImageElement>((resolve, reject) =>
		{
			const img = new Image();
			img.onload = () =>
			{
				URL.revokeObjectURL( url );
				resolve( img );
			};
			img.onerror = () =>
			{
				URL.revokeObjectURL( url );
				reject( new Error('Could not decode image') );
			};
			img.src = url;
		});
	}
}
