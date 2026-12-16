import type { MockedObject } from 'vitest';
import { mockObject } from '../../../../testing/mock-object';
import { TestBed, ComponentFixture } from '@angular/core/testing';
import { flushMicrotasks } from '../../../../testing/flush-microtasks';
import { provideRouter } from '@angular/router';
import { ActivatedRoute } from '@angular/router';
import { of } from 'rxjs';
import { AgentTasksDashboardComponent } from './agent-tasks-dashboard.component';
import { AgentTaskService } from '../../../core/services/agent-task.service';
import { AgentTaskSummary } from '../../../core/models/agent-task.model';

const MOCK_SUMMARIES: AgentTaskSummary[] = [
  { source: 'EMAIL', openCount: 4, inProgressCount: 1, doneCount: 2, rejectedCount: 1 },
  { source: 'GITHUB_ISSUE', openCount: 3, inProgressCount: 0, doneCount: 1, rejectedCount: 0 },
  { source: 'APP_LOG', openCount: 2, inProgressCount: 0, doneCount: 1, rejectedCount: 1 },
  { source: 'ERROR_REPORT', openCount: 1, inProgressCount: 0, doneCount: 2, rejectedCount: 2 },
];

function makeMockService(): MockedObject<AgentTaskService> {
  return mockObject({
    getSummary: vi.fn().mockName('AgentTaskService.getSummary'),
    getAll: vi.fn().mockName('AgentTaskService.getAll'),
    getById: vi.fn().mockName('AgentTaskService.getById'),
    resetAll: vi.fn().mockName('AgentTaskService.resetAll'),
  });
}

function makeRoute(queryParams: Record<string, string> = {}): Partial<ActivatedRoute> {
  return { queryParams: of(queryParams) };
}

describe('AgentTasksDashboardComponent — no source (summary view)', () => {
  let fixture: ComponentFixture<AgentTasksDashboardComponent>;
  let component: AgentTasksDashboardComponent;
  let mockService: MockedObject<AgentTaskService>;

  beforeEach(async () => {
    mockService = makeMockService();
    mockService.getSummary.mockReturnValue(of(MOCK_SUMMARIES));

    await TestBed.configureTestingModule({
      imports: [AgentTasksDashboardComponent],
      providers: [
        provideRouter([]),
        { provide: AgentTaskService, useValue: mockService },
        { provide: ActivatedRoute, useValue: makeRoute() },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AgentTasksDashboardComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('creates the component', () => {
    expect(component).toBeTruthy();
  });

  it('calls getSummary() on init when no source queryParam is present', () => {
    expect(mockService.getSummary).toHaveBeenCalledTimes(1);
  });

  it('renders three source cards (GitHub Issues removed)', () => {
    const cards = fixture.nativeElement.querySelectorAll('.source-card');
    expect(cards.length).toBe(3);
  });

  it('renders four aggregate KPI tiles (one per status)', () => {
    const tiles = fixture.nativeElement.querySelectorAll('.kpi-tile');
    expect(tiles.length).toBe(4);
  });

  it('renders the EMAIL card label "Customer Emails"', () => {
    const text: string = fixture.nativeElement.textContent;
    expect(text).toContain('Customer Emails');
  });

  it('renders the remaining source labels (no GitHub Issues)', () => {
    const text: string = fixture.nativeElement.textContent;
    expect(text).toContain('Customer Emails');
    expect(text).toContain('Application Logs');
    expect(text).toContain('Error Reports');
    expect(text).not.toContain('GitHub Issues');
  });

  it('displays openCount from mock summary in EMAIL card', () => {
    const cards = fixture.nativeElement.querySelectorAll('.source-card');
    const emailCard: HTMLElement = cards[0];
    expect(emailCard.textContent).toContain('4');
  });

  it('displays inProgressCount from mock summary', () => {
    const cards = fixture.nativeElement.querySelectorAll('.source-card');
    const emailCard: HTMLElement = cards[0];
    expect(emailCard.textContent).toContain('1');
  });

  it('shows the total task count for the EMAIL source', () => {
    const cards = fixture.nativeElement.querySelectorAll('.source-card');
    const emailCard: HTMLElement = cards[0];
    // 4 + 1 + 2 + 1 = 8 tasks
    expect(emailCard.textContent).toContain('8 Aufgaben');
  });

  it('renders the reset button "Alle Aufgaben zurücksetzen"', () => {
    const button: HTMLButtonElement = fixture.nativeElement.querySelector(
      'button.btn-outline-danger',
    );
    expect(button).toBeTruthy();
    expect(button.textContent?.trim()).toContain('Alle Aufgaben zurücksetzen');
  });

  it('resetAllTasks() calls resetAll() and reloads summary when window.confirm returns true', async () => {
    mockService.resetAll.mockReturnValue(of({ reset: 16 }));
    mockService.getSummary.mockClear();
    vi.spyOn(window, 'confirm').mockReturnValue(true);

    component.resetAllTasks();
    await flushMicrotasks();

    expect(mockService.resetAll).toHaveBeenCalledTimes(1);
    expect(mockService.getSummary).toHaveBeenCalledTimes(1);
  });

  it('resetAllTasks() does NOT call resetAll() when window.confirm returns false', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(false);

    component.resetAllTasks();
    await flushMicrotasks();

    expect(mockService.resetAll).not.toHaveBeenCalled();
  });
});

describe('AgentTasksDashboardComponent — with source queryParam (list view)', () => {
  let fixture: ComponentFixture<AgentTasksDashboardComponent>;
  let component: AgentTasksDashboardComponent;
  let mockService: MockedObject<AgentTaskService>;

  beforeEach(async () => {
    mockService = makeMockService();
    // getSummary is NOT called when activeSource is set (loadSummary only runs when
    // no source param is present), but wire it up defensively to avoid test errors
    mockService.getSummary.mockReturnValue(of(MOCK_SUMMARIES));
    mockService.getAll.mockReturnValue(
      of({
        content: [],
        totalElements: 0,
        totalPages: 0,
        size: 20,
        number: 0,
        first: true,
        last: true,
      }),
    );

    await TestBed.configureTestingModule({
      imports: [AgentTasksDashboardComponent],
      providers: [
        provideRouter([]),
        { provide: AgentTaskService, useValue: mockService },
        { provide: ActivatedRoute, useValue: makeRoute({ source: 'EMAIL' }) },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AgentTasksDashboardComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('creates the component', () => {
    expect(component).toBeTruthy();
  });

  it('sets activeSource to EMAIL from queryParam', () => {
    expect(component.activeSource).toBe('EMAIL');
  });

  it('renders the <app-agent-task-list> child component instead of the cards', () => {
    const listEl = fixture.nativeElement.querySelector('app-agent-task-list');
    expect(listEl).toBeTruthy();
  });

  it('does NOT render the source cards when source is set', () => {
    const cards = fixture.nativeElement.querySelectorAll('.source-card');
    expect(cards.length).toBe(0);
  });
});
