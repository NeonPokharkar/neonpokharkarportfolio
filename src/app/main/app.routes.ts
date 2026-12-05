import { Routes } from '@angular/router';
import { InvestContactComponent } from '../components/invest-contact/invest-contact.component';
import { ProjectListComponent } from '../components/project-list/project-list.component';
import { HobbyListComponent } from '../components/hobby-list/hobby-list.component';
import { ShayariComponent } from '../components/shayari/shayari.component';
import { HomeRouteComponent } from '../components/home-route/home-route.component';
import { EssayListComponent } from '../components/essay-list/essay-list.component';
import { EssayPageComponent } from '../components/essay-page/essay-page.component';
import { DummyPageComponent } from '../components/dummy-page/dummy-page.component';

// MARKER: APPLICATION_ROUTES - Route definitions and lazy-loaded pages
export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    component: HomeRouteComponent
  },
  {
    path: 'chat',
    pathMatch: 'full',
    loadComponent: () => import('../components/chat-page/chat-page.component').then(module => module.ChatPageComponent)
  },
  {
    path: 'home',
    redirectTo: '/',
    pathMatch: 'full'
  },
  {
    path: 'me',
    component: DummyPageComponent,
    data: {
      content: {
        eyebrow: 'A little about me',
        title: 'About',
        accent: 'Aditya.',
        description: 'A Full Stack Developer with 3+ years of experience building scalable backend systems and intuitive frontend experiences.',
        biography: 'I grew up curious about how systems work, how products are shaped, and why some experiences feel effortless while others create friction. That curiosity led me into engineering, where I learned to enjoy both the logic of backend systems and the clarity of thoughtful interfaces. I care about building technology that is useful, reliable, and genuinely improves the way people work and learn. During my time at IIT BHU, I also developed a strong interest in creative expression and leadership, which led me to contribute to the Film and Media Council and the Cine Club through storytelling, cinematography, and community building.',
        profileSource: 'assets/profile/profile.json',
        whereToNext: 'I am learning how human experience grows alongside products, and how businesses can grow sustainably with themselves, society, and the consumers they serve. Currently, I am working in engineering and taking a low-level view of overarching systems: understanding how their foundations, interactions, and constraints shape the experiences built on top of them.',
        nextLinks: [
          { label: 'Read more about my vision', href: '/vision-mission' },
          { label: 'Read my thoughts in detail', href: '/essays' }
        ],
        educationSource: 'assets/education/education.json',
        cards: []
      }
    },
  },
  {
    path: 'about',
    redirectTo: '/me',
    pathMatch: 'full'
  },
  {
    path: 'projects',
    component: ProjectListComponent
  },
  {
    path: 'experience',
    component: DummyPageComponent,
    data: {
      content: {
        eyebrow: 'The journey so far',
        title: 'Experience that',
        accent: 'shaped me.',
        description: 'Professional experience focused on backend engineering, API design, databases, performance, and collaborative product development.',
        experienceSource: 'assets/experience/experience.json',
        cards: []
      }
    }
  },
  {
    path: 'vision-mission',
    component: DummyPageComponent,
    data: {
      content: {
        eyebrow: 'Personal direction',
        title: 'Personal vision and',
        accent: 'mission.',
        description: 'A space for the principles, ambitions, and long-term direction that guide Aditya’s work.',
        contextCategory: 'vision',
        cardsSource: 'assets/vision/vision.json',
        cards: []
      }
    }
  },
  {
    path: 'essays',
    component: EssayListComponent
  },
  {
    path: 'essays/new',
    component: EssayPageComponent,
    data: { createEssay: true }
  },
  {
    path: 'essays/:slug',
    component: EssayPageComponent
  },
  {
    path: 'invest',
    component: InvestContactComponent
  },
  {
    path: 'privacy-policy',
    loadComponent: () => import('../components/legal-page/legal-page.component').then(module => module.LegalPageComponent),
    data: { legalDocument: 'privacy' }
  },
  {
    path: 'terms-of-service',
    loadComponent: () => import('../components/legal-page/legal-page.component').then(module => module.LegalPageComponent),
    data: { legalDocument: 'terms' }
  },
  {
    path: 'gallery',
    component: HobbyListComponent
  },
  {
    path: 'shayari',
    component: ShayariComponent
  },
  {
    path: 'links',
    component: DummyPageComponent,
    data: {
      content: {
        eyebrow: 'Find me elsewhere',
        title: 'Useful',
        accent: 'links.',
        description: 'A simple directory for professional profiles, code, writing, and other places to connect with Aditya.',
        contextCategory: 'links',
        reminder: 'It is better to contact me here, as I am likely to respond faster.',
        reminderLink: { label: 'Visit the Invest page', href: '/invest' },
        linksSource: 'assets/links/links.json',
        cards: []
      }
    }
  },
  { path: '**', redirectTo: '/' }
];
