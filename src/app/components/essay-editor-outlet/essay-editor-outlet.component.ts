import { safeErrorDetail } from '../../utility/safe-error';
import { AfterViewInit, Component, ComponentRef, EventEmitter, Input, OnChanges, OnDestroy, Output, SimpleChanges, ViewChild, ViewContainerRef } from '@angular/core';
import { Subscription } from 'rxjs';
import type { EssayEditorComponent, EssayEditorRecord, EssayEditorSavedEvent } from '../essay-editor/essay-editor.component';

// MARKER: ESSAY_EDITOR_OUTLET_COMPONENT - Route component extracted from the route configuration
@Component({
  selector: 'app-essay-editor-outlet',
  standalone: true,
  // MARKER: ESSAY_EDITOR_OUTLET_EXTERNAL_VIEW - Load the component template and styles from adjacent files
  templateUrl: './essay-editor-outlet.component.html',
  styleUrl: './essay-editor-outlet.component.css'
})
export class EssayEditorOutletComponent implements AfterViewInit, OnChanges, OnDestroy {
  @Input() essay: EssayEditorRecord | null = null;
  @Output() readonly saved = new EventEmitter<EssayEditorSavedEvent>();
  @Output() readonly cancelled = new EventEmitter<void>();
  @ViewChild('editorOutlet', { read: ViewContainerRef }) private editorOutlet!: ViewContainerRef;
  protected loadError = '';
  private editorRef?: ComponentRef<EssayEditorComponent>;
  private subscriptions = new Subscription();
  private destroyed = false;

  ngAfterViewInit(): void {
    void this.loadEditor();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['essay']) {
      this.editorRef?.setInput('essay', this.essay);
    }
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.subscriptions.unsubscribe();
  }

  private async loadEditor(): Promise<void> {
    try {
      const { EssayEditorComponent } = await import('../essay-editor/essay-editor.component');
      if (this.destroyed) {
        return;
      }
      this.editorRef = this.editorOutlet.createComponent(EssayEditorComponent);
      this.editorRef.setInput('essay', this.essay);
      this.subscriptions.add(this.editorRef.instance.saved.subscribe((result) => this.saved.emit(result)));
      this.subscriptions.add(this.editorRef.instance.cancelled.subscribe(() => this.cancelled.emit()));
    } catch (error: unknown) {
      if (!this.destroyed) {
        console.error('The essay editor could not be loaded.', safeErrorDetail(error));
        this.loadError = 'The essay editor could not be loaded. Please try again.';
      }
    }
  }
}
