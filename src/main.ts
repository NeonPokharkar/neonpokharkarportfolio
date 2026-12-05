import { bootstrapApplication } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { AppComponent } from './app/main/app.component';
import { routes } from './app/main/app.routes';
import { safeErrorDetail } from './app/utility/safe-error';

// MARKER: BOOTSTRAP_URL_FREE_FAILURE - Avoid logging untrusted bootstrap exception text
bootstrapApplication(AppComponent, {
  providers: [provideRouter(routes)]
}).catch((error: unknown) => console.error('Application startup failed.', safeErrorDetail(error)));
