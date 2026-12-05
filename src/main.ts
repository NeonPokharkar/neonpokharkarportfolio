import { bootstrapApplication } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { AppComponent } from './app/main/app.component';
import { routes } from './app/main/app.routes';

bootstrapApplication(AppComponent, {
  providers: [provideRouter(routes)]
}).catch((error: unknown) => console.error(error));
