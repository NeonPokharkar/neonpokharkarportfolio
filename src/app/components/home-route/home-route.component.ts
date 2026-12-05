import { Component } from '@angular/core';

// MARKER: HOME_ROUTE_COMPONENT - Route component extracted from the route configuration
@Component({
  selector: 'app-home-route',
  standalone: true,
  // MARKER: HOME_ROUTE_EXTERNAL_VIEW - Load the component template and styles from adjacent files
  templateUrl: './home-route.component.html',
  styleUrl: './home-route.component.css'
})
export class HomeRouteComponent {}
