import { bootstrapApplication } from '@angular/platform-browser';
import { registerLocaleData } from '@angular/common';
import localeEsUS from '@angular/common/locales/es-US';
import { appConfig } from './app/appConfig';
import { AppComponent } from './app/app.component';

registerLocaleData(localeEsUS);

bootstrapApplication(AppComponent, appConfig)
  .catch((err) => console.error(err));
