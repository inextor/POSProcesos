import { Directive, ElementRef, forwardRef } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

// Campo de dinero: muestra 1,234.50 a la derecha y entrega el numero (o null) al ngModel
@Directive({
	selector: 'input[appMoneyInput]',
	standalone: true,
	host: {
		'class': 'text-end',
		'inputmode': 'decimal',
		'autocomplete': 'off',
		'(focus)': 'onFocus()',
		'(input)': 'onInput()',
		'(blur)': 'onBlur()'
	},
	providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => MoneyInputDirective), multi: true }]
})
export class MoneyInputDirective implements ControlValueAccessor
{
	private value: number | null = null;
	private is_focused: boolean = false;
	private onChange: (value: number | null) => void = () => {};
	private onTouched: () => void = () => {};

	constructor(private element_ref: ElementRef<HTMLInputElement>)
	{
	}

	writeValue(value: number | string | null | undefined): void
	{
		const number_value = value === null || value === undefined || value === '' ? NaN : Number(value);
		this.value = isNaN(number_value) ? null : number_value;
		this.show();
	}

	registerOnChange(fn: (value: number | null) => void): void
	{
		this.onChange = fn;
	}

	registerOnTouched(fn: () => void): void
	{
		this.onTouched = fn;
	}

	setDisabledState(is_disabled: boolean): void
	{
		this.element_ref.nativeElement.disabled = is_disabled;
	}

	onFocus(): void
	{
		this.is_focused = true;
		this.show();
		this.element_ref.nativeElement.select();
	}

	onInput(): void
	{
		const input = this.element_ref.nativeElement;
		const match = input.value.replace(/[^\d.-]/g, '').match(/^-?\d*(\.\d{0,2})?/);
		const text = match ? match[0] : '';

		if (input.value !== text)
		{
			input.value = text;
		}

		const number_value = parseFloat(text);
		this.value = isNaN(number_value) ? null : number_value;
		this.onChange(this.value);
	}

	onBlur(): void
	{
		this.is_focused = false;
		this.show();
		this.onTouched();
	}

	private show(): void
	{
		let text = '';

		if (this.value !== null)
		{
			text = this.is_focused
				? String(Math.round(this.value * 100) / 100)
				: this.value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
		}

		this.element_ref.nativeElement.value = text;
	}
}
