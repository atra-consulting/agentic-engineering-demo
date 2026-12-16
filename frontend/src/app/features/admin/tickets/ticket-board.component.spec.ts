import type { MockedObject } from 'vitest';
import { mockObject } from '../../../../testing/mock-object';
import { TestBed, ComponentFixture } from '@angular/core/testing';
import { flushMicrotasks } from '../../../../testing/flush-microtasks';
import { signal } from '@angular/core';
import { provideRouter, Router } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { CdkDragDrop } from '@angular/cdk/drag-drop';
import { TicketBoardComponent } from './ticket-board.component';
import { TicketService } from '../../../core/services/ticket.service';
import { NotificationService } from '../../../core/services/notification.service';
import { AuthService } from '../../../core/services/auth.service';
import { BenutzerInfo } from '../../../core/models/auth.model';
import { Ticket, TicketBoard, TicketSummary } from '../../../core/models/ticket.model';

// ─── Test-data factories ──────────────────────────────────────────────────────
// Create fresh objects on every call to avoid shared-reference mutations between tests.

function makeTicket(id: number, overrides: Partial<Ticket> = {}): Ticket {
  return {
    id,
    owner: 'AI',
    type: 'FEATURE',
    title: `Ticket ${id}`,
    body: `Body of ticket ${id}`,
    status: 'TODO',
    solution: null,
    agentTaskId: null,
    commentCount: 0,
    comments: [],
    pickedUpAt: null,
    resolvedAt: null,
    createdAt: '2024-06-01T07:00:00.000Z',
    updatedAt: '2024-06-01T07:00:00.000Z',
    ...overrides,
  };
}

// Board factory — always returns fresh arrays to prevent cross-test mutation.
function makeMockBoard(): TicketBoard {
  return {
    DEFINITION: [makeTicket(0, { status: 'DEFINITION' })],
    TODO: [makeTicket(1), makeTicket(2)],
    IN_PROGRESS: [makeTicket(3, { status: 'IN_PROGRESS' })],
    ON_HOLD: [makeTicket(4, { status: 'ON_HOLD', owner: 'HUMAN' })],
    DONE: [makeTicket(5, { status: 'DONE', solution: 'DONE' })],
  };
}

const MOCK_SUMMARY: TicketSummary = {
  byStatus: { DEFINITION: 1, TODO: 2, IN_PROGRESS: 1, ON_HOLD: 1, DONE: 1 },
  byType: { FEATURE: 5, BUG: 0, CHORE: 0 },
  byOwner: { AI: 4, HUMAN: 1 },
  bySolution: { DONE: 1, WONT_DO: 0 },
};

// ─── TestBed helpers ─────────────────────────────────────────────────────────

function makeMockTicketService(): MockedObject<TicketService> {
  return mockObject({
    getBoard: vi.fn().mockName('TicketService.getBoard'),
    getSummary: vi.fn().mockName('TicketService.getSummary'),
    getById: vi.fn().mockName('TicketService.getById'),
    getAll: vi.fn().mockName('TicketService.getAll'),
    create: vi.fn().mockName('TicketService.create'),
    setStatus: vi.fn().mockName('TicketService.setStatus'),
    setOwner: vi.fn().mockName('TicketService.setOwner'),
    wontDo: vi.fn().mockName('TicketService.wontDo'),
    addComment: vi.fn().mockName('TicketService.addComment'),
  });
}

function makeMockNotification(): MockedObject<NotificationService> {
  return mockObject({
    success: vi.fn().mockName('NotificationService.success'),
    error: vi.fn().mockName('NotificationService.error'),
    info: vi.fn().mockName('NotificationService.info'),
    warning: vi.fn().mockName('NotificationService.warning'),
  });
}

// A minimal NgbModal stub: open() returns a promise-like result
function makeModalStub(resolveResult: unknown = undefined): Partial<NgbModal> {
  return {
    open: vi.fn().mockReturnValue({
      componentInstance: {},
      result: Promise.resolve(resolveResult),
    }),
  };
}

// ─── Role fixtures ─────────────────────────────────────────────────────────────

const adminUser: BenutzerInfo = {
  id: 1,
  benutzername: 'admin',
  vorname: 'Admin',
  nachname: 'User',
  email: 'admin@test.de',
  rollen: ['ROLE_ADMIN', 'ROLE_USER'],
  permissions: [],
};

const regularUser: BenutzerInfo = {
  id: 2,
  benutzername: 'user',
  vorname: 'Regular',
  nachname: 'User',
  email: 'user@test.de',
  rollen: ['ROLE_USER'],
  permissions: [],
};

function makeMockAuthService(user: BenutzerInfo | null = adminUser): {
  currentUser: ReturnType<typeof signal<BenutzerInfo | null>>;
} {
  return { currentUser: signal(user) };
}

// Defaults to an ADMIN user so every pre-existing (pre-role-gate) spec keeps
// seeing the full admin UI without having to opt in explicitly. Specs that
// exercise the non-admin view pass an explicit `authService` mock built with
// `makeMockAuthService(regularUser)`.
async function setupTestBed(
  mockService: MockedObject<TicketService>,
  notif?: MockedObject<NotificationService>,
  authService?: {
    currentUser: ReturnType<typeof signal<BenutzerInfo | null>>;
  },
): Promise<void> {
  await TestBed.configureTestingModule({
    imports: [TicketBoardComponent],
    providers: [
      provideRouter([]),
      { provide: TicketService, useValue: mockService },
      { provide: NotificationService, useValue: notif ?? makeMockNotification() },
      { provide: NgbModal, useValue: makeModalStub() },
      { provide: AuthService, useValue: authService ?? makeMockAuthService(adminUser) },
    ],
  }).compileComponents();
}

// ─── ngOnInit — board loading ─────────────────────────────────────────────────

describe('TicketBoardComponent — board loading', () => {
  let fixture: ComponentFixture<TicketBoardComponent>;
  let component: TicketBoardComponent;
  let mockService: MockedObject<TicketService>;

  beforeEach(async () => {
    mockService = makeMockTicketService();
    mockService.getBoard.mockReturnValue(of(makeMockBoard()));
    mockService.getSummary.mockReturnValue(of(MOCK_SUMMARY));
    await setupTestBed(mockService);

    fixture = TestBed.createComponent(TicketBoardComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('creates the component', () => {
    expect(component).toBeTruthy();
  });

  it('calls getBoard() on init', () => {
    expect(mockService.getBoard).toHaveBeenCalledTimes(1);
  });

  it('calls getSummary() after board load', () => {
    expect(mockService.getSummary).toHaveBeenCalledTimes(1);
  });

  it('sets loading to false after board load', () => {
    expect(component.loading).toBe(false);
  });

  it('populates the definition array from board.DEFINITION', () => {
    expect(component.definition.length).toBe(1);
    expect(component.definition[0].id).toBe(0);
  });

  it('populates the todo array from board.TODO', () => {
    expect(component.todo.length).toBe(2);
    expect(component.todo[0].id).toBe(1);
    expect(component.todo[1].id).toBe(2);
  });

  it('populates the inProgress array from board.IN_PROGRESS', () => {
    expect(component.inProgress.length).toBe(1);
    expect(component.inProgress[0].id).toBe(3);
  });

  it('populates the onHold array from board.ON_HOLD', () => {
    expect(component.onHold.length).toBe(1);
    expect(component.onHold[0].id).toBe(4);
  });

  it('populates the done array from board.DONE', () => {
    expect(component.done.length).toBe(1);
    expect(component.done[0].id).toBe(5);
  });
});

// ─── Template rendering ───────────────────────────────────────────────────────

describe('TicketBoardComponent — template rendering', () => {
  let fixture: ComponentFixture<TicketBoardComponent>;

  beforeEach(async () => {
    const mockService = makeMockTicketService();
    mockService.getBoard.mockReturnValue(of(makeMockBoard()));
    mockService.getSummary.mockReturnValue(of(MOCK_SUMMARY));
    await setupTestBed(mockService);

    fixture = TestBed.createComponent(TicketBoardComponent);
    fixture.detectChanges();
  });

  it('renders a "Definition" column header', () => {
    const header: HTMLElement = fixture.nativeElement.querySelector(
      '.column-definition .column-title',
    );
    expect(header).toBeTruthy();
    expect(header.textContent).toContain('Definition');
  });

  it('renders a DEFINITION ticket title in the Definition column', () => {
    const definitionColumn: HTMLElement = fixture.nativeElement.querySelector('#list-DEFINITION');
    expect(definitionColumn.textContent).toContain('Ticket 0');
  });

  it('renders the "Bereit" column header for the TODO column', () => {
    const header: HTMLElement = fixture.nativeElement.querySelector('.column-todo .column-title');
    expect(header).toBeTruthy();
    expect(header.textContent).toContain('Bereit');
  });

  it('renders exactly 5 board columns', () => {
    const columns = fixture.nativeElement.querySelectorAll('.board-column');
    expect(columns.length).toBe(5);
  });

  it('renders a TODO ticket title in the board', () => {
    const text: string = fixture.nativeElement.textContent;
    expect(text).toContain('Ticket 1');
    expect(text).toContain('Ticket 2');
  });

  it('renders an IN_PROGRESS ticket title', () => {
    const text: string = fixture.nativeElement.textContent;
    expect(text).toContain('Ticket 3');
  });

  it('renders an ON_HOLD ticket title', () => {
    const text: string = fixture.nativeElement.textContent;
    expect(text).toContain('Ticket 4');
  });

  it('renders a DONE ticket title', () => {
    const text: string = fixture.nativeElement.textContent;
    expect(text).toContain('Ticket 5');
  });

  it('does not render loading spinner after board loads', () => {
    const spinner = fixture.nativeElement.querySelector('app-loading-spinner');
    expect(spinner).toBeNull();
  });
});

// ─── Ticket number on card ─────────────────────────────────────────────────────

describe('TicketBoardComponent — ticket number on card', () => {
  let fixture: ComponentFixture<TicketBoardComponent>;

  beforeEach(async () => {
    const mockService = makeMockTicketService();
    mockService.getBoard.mockReturnValue(of(makeMockBoard()));
    mockService.getSummary.mockReturnValue(of(MOCK_SUMMARY));
    await setupTestBed(mockService);

    fixture = TestBed.createComponent(TicketBoardComponent);
    fixture.detectChanges();
  });

  it('renders "#0" as the ticket number in the Definition column', () => {
    const numberEl: HTMLElement = fixture.nativeElement.querySelector(
      '#list-DEFINITION .ticket-number',
    );
    expect(numberEl).toBeTruthy();
    expect(numberEl.textContent?.trim()).toBe('#0');
  });

  it('renders "#1" as the ticket number for the first card in the Bereit (TODO) column', () => {
    const numberEl: HTMLElement = fixture.nativeElement.querySelector('#list-TODO .ticket-number');
    expect(numberEl).toBeTruthy();
    expect(numberEl.textContent?.trim()).toBe('#1');
  });

  it('renders "#3" as the ticket number in the In Arbeit (IN_PROGRESS) column', () => {
    const numberEl: HTMLElement = fixture.nativeElement.querySelector(
      '#list-IN_PROGRESS .ticket-number',
    );
    expect(numberEl).toBeTruthy();
    expect(numberEl.textContent?.trim()).toBe('#3');
  });

  it('renders "#4" as the ticket number in the Wartet (ON_HOLD) column', () => {
    const numberEl: HTMLElement = fixture.nativeElement.querySelector(
      '#list-ON_HOLD .ticket-number',
    );
    expect(numberEl).toBeTruthy();
    expect(numberEl.textContent?.trim()).toBe('#4');
  });

  it('renders "#5" as the ticket number in the Erledigt (DONE) column', () => {
    const numberEl: HTMLElement = fixture.nativeElement.querySelector('#list-DONE .ticket-number');
    expect(numberEl).toBeTruthy();
    expect(numberEl.textContent?.trim()).toBe('#5');
  });

  it('renders the ticket number as a descendant of .ticket-body-click, not a direct child of .ticket-card', () => {
    const numberEl: HTMLElement = fixture.nativeElement.querySelector(
      '#list-DEFINITION .ticket-number',
    );
    // Must be nested inside the clickable region...
    expect(numberEl.closest('.ticket-body-click')).toBeTruthy();

    // ...not a sibling of .ticket-body-click directly under .ticket-card.
    const card: HTMLElement | null = numberEl.closest('.ticket-card');
    expect(card).toBeTruthy();
    expect(Array.from(card!.children)).not.toContain(numberEl);
  });

  it('the .ticket-number element carries no tabindex and is neither a <button> nor an <a>', () => {
    const numberEls: NodeListOf<HTMLElement> =
      fixture.nativeElement.querySelectorAll('.ticket-number');
    // Mock board has 6 tickets total (ids 0–5) across the 5 columns.
    expect(numberEls.length).toBe(6);
    numberEls.forEach((el) => {
      expect(el.hasAttribute('tabindex')).toBe(false);
      expect(el.tagName.toLowerCase()).not.toBe('button');
      expect(el.tagName.toLowerCase()).not.toBe('a');
    });
  });
});

// ─── Card content sanity check (title, badges, comment count) ────────────────
// Quick check that adding the ticket number did not disturb existing card
// content — the existing suite already covers title/badges/comments in detail.

describe('TicketBoardComponent — card content still renders alongside the ticket number', () => {
  let fixture: ComponentFixture<TicketBoardComponent>;

  beforeEach(async () => {
    const boardWithComments: TicketBoard = {
      DEFINITION: [],
      TODO: [makeTicket(20, { type: 'BUG', owner: 'HUMAN', commentCount: 3 })],
      IN_PROGRESS: [],
      ON_HOLD: [],
      DONE: [],
    };

    const mockService = makeMockTicketService();
    mockService.getBoard.mockReturnValue(of(boardWithComments));
    mockService.getSummary.mockReturnValue(of(MOCK_SUMMARY));
    await setupTestBed(mockService);

    fixture = TestBed.createComponent(TicketBoardComponent);
    fixture.detectChanges();
  });

  it('still renders title, type badge, owner badge, and comment count on the card', () => {
    const card: HTMLElement = fixture.nativeElement.querySelector('#list-TODO .ticket-card');
    expect(card).toBeTruthy();
    expect(card.querySelector('.ticket-title')?.textContent).toContain('Ticket 20');
    expect(card.querySelector('.type-bug')?.textContent).toContain('Bug');
    expect(card.querySelector('.owner-human')?.textContent).toContain('Mensch');
    expect(card.querySelector('.ticket-comment-count')?.textContent).toContain('3');
  });
});

// ─── Loading and error states ──────────────────────────────────────────────────

describe('TicketBoardComponent — loading state', () => {
  it('shows loading spinner while board request is pending', async () => {
    const mockService = makeMockTicketService();
    // Observable that never emits — loading stays true
    mockService.getBoard.mockReturnValue(new Observable(() => {}));
    mockService.getSummary.mockReturnValue(of(MOCK_SUMMARY));
    await setupTestBed(mockService);

    const fixture = TestBed.createComponent(TicketBoardComponent);
    fixture.detectChanges();

    const spinner = fixture.nativeElement.querySelector('app-loading-spinner');
    expect(spinner).toBeTruthy();
  });
});

describe('TicketBoardComponent — error state', () => {
  it('shows error message when getBoard() fails', async () => {
    const mockService = makeMockTicketService();
    mockService.getBoard.mockReturnValue(throwError(() => new Error('HTTP 500')));
    mockService.getSummary.mockReturnValue(of(MOCK_SUMMARY));
    await setupTestBed(mockService);

    const fixture = TestBed.createComponent(TicketBoardComponent);
    fixture.detectChanges();

    const alert: HTMLElement = fixture.nativeElement.querySelector('.alert-danger');
    expect(alert).toBeTruthy();
    expect(alert.textContent).toContain('Fehler beim Laden des Boards');
  });
});

// ─── onDrop() — cross-column drop (success) ───────────────────────────────────
// Each test creates its own component (fresh board state) to avoid array mutation pollution.

describe('TicketBoardComponent — onDrop() success path', () => {
  let mockService: MockedObject<TicketService>;

  beforeEach(async () => {
    mockService = makeMockTicketService();
    mockService.getBoard.mockImplementation(() => of(makeMockBoard()));
    mockService.getSummary.mockReturnValue(of(MOCK_SUMMARY));
    mockService.setStatus.mockReturnValue(of(makeTicket(1, { status: 'IN_PROGRESS' })));
    await setupTestBed(mockService);
  });

  it('calls setStatus with the target status on a cross-column drop', async () => {
    const fixture = TestBed.createComponent(TicketBoardComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    const ticket = component.todo[0];

    const dropEvent = {
      previousContainer: { data: component.todo },
      container: { data: component.inProgress },
      previousIndex: 0,
      currentIndex: 0,
      item: { data: ticket },
    } as unknown as CdkDragDrop<Ticket[]>;

    component.onDrop(dropEvent, 'IN_PROGRESS');
    await flushMicrotasks();

    expect(mockService.setStatus).toHaveBeenCalledWith(1, 'IN_PROGRESS');
  });

  it('does nothing when the card is dropped in the same column (no HTTP call)', async () => {
    const fixture = TestBed.createComponent(TicketBoardComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    const ticket = component.todo[0];
    // Use the SAME object reference for both containers so === comparison is true
    const sameContainer = { data: component.todo };

    const dropEvent = {
      previousContainer: sameContainer,
      container: sameContainer,
      previousIndex: 0,
      currentIndex: 1,
      item: { data: ticket },
    } as unknown as CdkDragDrop<Ticket[]>;

    component.onDrop(dropEvent, 'TODO');
    await flushMicrotasks();

    expect(mockService.setStatus).not.toHaveBeenCalled();
  });

  it('refreshes summary after a successful drop', async () => {
    const fixture = TestBed.createComponent(TicketBoardComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    // Reset call count after ngOnInit
    mockService.getSummary.mockClear();

    const ticket = component.todo[0];
    const dropEvent = {
      previousContainer: { data: component.todo },
      container: { data: component.inProgress },
      previousIndex: 0,
      currentIndex: 0,
      item: { data: ticket },
    } as unknown as CdkDragDrop<Ticket[]>;

    component.onDrop(dropEvent, 'IN_PROGRESS');
    await flushMicrotasks();

    expect(mockService.getSummary).toHaveBeenCalledTimes(1);
  });

  it('moves the card to the target column optimistically before HTTP resolves', async () => {
    // Use a deferred observable to check the intermediate state
    let resolver: ((t: Ticket) => void) | undefined;
    const deferred$ = new Observable<Ticket>((obs) => {
      resolver = (t) => {
        obs.next(t);
        obs.complete();
      };
    });
    mockService.setStatus.mockReturnValue(deferred$);

    const fixture = TestBed.createComponent(TicketBoardComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    const initialTodoLength = component.todo.length;
    const ticket = component.todo[0];

    const dropEvent = {
      previousContainer: { data: component.todo },
      container: { data: component.inProgress },
      previousIndex: 0,
      currentIndex: 0,
      item: { data: ticket },
    } as unknown as CdkDragDrop<Ticket[]>;

    component.onDrop(dropEvent, 'IN_PROGRESS');

    // Before HTTP resolves: card should have moved optimistically
    expect(component.todo.length).toBe(initialTodoLength - 1);
    expect(component.inProgress.length).toBe(2); // was 1, now 2

    // Resolve to clean up subscription
    resolver!(makeTicket(1, { status: 'IN_PROGRESS' }));
    await flushMicrotasks();
  });

  it('sets solution to "DONE" on the moved card when dropping INTO the DONE column', async () => {
    mockService.setStatus.mockReturnValue(of(makeTicket(1, { status: 'DONE', solution: 'DONE' })));

    const fixture = TestBed.createComponent(TicketBoardComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    const ticket = component.todo[0]; // starts with solution: null
    expect(ticket.solution).toBeNull();

    const dropEvent = {
      previousContainer: { data: component.todo },
      container: { data: component.done },
      previousIndex: 0,
      currentIndex: 0,
      item: { data: ticket },
    } as unknown as CdkDragDrop<Ticket[]>;

    component.onDrop(dropEvent, 'DONE');
    await flushMicrotasks();

    // After optimistic update the moved card in the done array has solution === 'DONE'
    expect(component.done[0].solution).toBe('DONE');
  });

  it('sets solution to null on the moved card when dropping OUT of the DONE column', async () => {
    mockService.setStatus.mockReturnValue(of(makeTicket(5, { status: 'TODO', solution: null })));

    // Build a board that has a DONE ticket to drag out
    const boardWithDone: TicketBoard = {
      DEFINITION: [],
      TODO: [],
      IN_PROGRESS: [],
      ON_HOLD: [],
      DONE: [makeTicket(5, { status: 'DONE', solution: 'DONE' })],
    };
    mockService.getBoard.mockReturnValue(of(boardWithDone));

    const fixture = TestBed.createComponent(TicketBoardComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    const ticket = component.done[0]; // solution === 'DONE'
    expect(ticket.solution).toBe('DONE');

    const dropEvent = {
      previousContainer: { data: component.done },
      container: { data: component.todo },
      previousIndex: 0,
      currentIndex: 0,
      item: { data: ticket },
    } as unknown as CdkDragDrop<Ticket[]>;

    component.onDrop(dropEvent, 'TODO');
    await flushMicrotasks();

    // After optimistic update the moved card in todo has solution === null
    expect(component.todo[0].solution).toBeNull();
  });
});

// ─── onDrop() — rollback on HTTP error ────────────────────────────────────────

describe('TicketBoardComponent — onDrop() error rollback', () => {
  let mockService: MockedObject<TicketService>;
  let mockNotification: MockedObject<NotificationService>;

  beforeEach(async () => {
    // Start from a known-clean slate — see afterEach below for why this matters.
    sessionStorage.removeItem('ticketBoard.recentOnly');

    mockService = makeMockTicketService();
    mockNotification = makeMockNotification();
    mockService.getBoard.mockImplementation(() => of(makeMockBoard()));
    mockService.getSummary.mockReturnValue(of(MOCK_SUMMARY));
    mockService.setStatus.mockReturnValue(throwError(() => new Error('Server error')));

    await TestBed.configureTestingModule({
      imports: [TicketBoardComponent],
      providers: [
        provideRouter([]),
        { provide: TicketService, useValue: mockService },
        { provide: NotificationService, useValue: mockNotification },
        { provide: NgbModal, useValue: makeModalStub() },
        { provide: AuthService, useValue: makeMockAuthService(adminUser) },
      ],
    }).compileComponents();
  });

  afterEach(() => {
    // One test below calls toggleRecent(), which now persists to sessionStorage.
    // Clear it so it can't leak recentOnly=true into a sibling spec.
    sessionStorage.removeItem('ticketBoard.recentOnly');
  });

  it('rolls back the card to the source column when setStatus() fails', async () => {
    const fixture = TestBed.createComponent(TicketBoardComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    const initialTodoLength = component.todo.length;
    const initialInProgressLength = component.inProgress.length;
    const ticket = component.todo[0];

    const dropEvent = {
      previousContainer: { data: component.todo },
      container: { data: component.inProgress },
      previousIndex: 0,
      currentIndex: 0,
      item: { data: ticket },
    } as unknown as CdkDragDrop<Ticket[]>;

    component.onDrop(dropEvent, 'IN_PROGRESS');
    await flushMicrotasks();
    fixture.detectChanges();

    expect(component.todo.length).toBe(initialTodoLength);
    expect(component.inProgress.length).toBe(initialInProgressLength);
  });

  it('restores the original status and solution on the rolled-back card', async () => {
    const fixture = TestBed.createComponent(TicketBoardComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    const ticket = component.todo[0];
    const originalStatus = ticket.status; // 'TODO'
    const originalSolution = ticket.solution; // null

    const dropEvent = {
      previousContainer: { data: component.todo },
      container: { data: component.inProgress },
      previousIndex: 0,
      currentIndex: 0,
      item: { data: ticket },
    } as unknown as CdkDragDrop<Ticket[]>;

    component.onDrop(dropEvent, 'IN_PROGRESS');
    await flushMicrotasks();

    // After rollback the ticket is back at index 0 in todo
    expect(component.todo[0].status).toBe(originalStatus);
    expect(component.todo[0].solution).toBe(originalSolution);
  });

  it('sets dropError message after failed drop', async () => {
    const fixture = TestBed.createComponent(TicketBoardComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    const ticket = component.todo[0];

    const dropEvent = {
      previousContainer: { data: component.todo },
      container: { data: component.inProgress },
      previousIndex: 0,
      currentIndex: 0,
      item: { data: ticket },
    } as unknown as CdkDragDrop<Ticket[]>;

    component.onDrop(dropEvent, 'IN_PROGRESS');
    await flushMicrotasks();

    expect(component.dropError).toContain('Fehler beim Verschieben');
  });

  it('shows a notification error after failed drop', async () => {
    const fixture = TestBed.createComponent(TicketBoardComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    const ticket = component.todo[0];

    const dropEvent = {
      previousContainer: { data: component.todo },
      container: { data: component.inProgress },
      previousIndex: 0,
      currentIndex: 0,
      item: { data: ticket },
    } as unknown as CdkDragDrop<Ticket[]>;

    component.onDrop(dropEvent, 'IN_PROGRESS');
    await flushMicrotasks();

    expect(mockNotification.error).toHaveBeenCalled();
  });

  it('keeps the filtered view arrays consistent with the master arrays after a failed drop while recentOnly is active', async () => {
    const fixture = TestBed.createComponent(TicketBoardComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    // Make the affected tickets "recent" so they survive the recentOnly filter,
    // then switch to the filtered view — view arrays become copies, not the master arrays.
    const now = new Date().toISOString();
    component.todo.forEach((t) => {
      t.updatedAt = now;
      t.createdAt = now;
    });
    component.inProgress.forEach((t) => {
      t.updatedAt = now;
      t.createdAt = now;
    });
    component.toggleRecent();
    expect(component.recentOnly).toBe(true);

    const ticket = component.todo[0];
    const dropEvent = {
      previousContainer: { data: component.todo },
      container: { data: component.inProgress },
      previousIndex: 0,
      currentIndex: 0,
      item: { data: ticket },
    } as unknown as CdkDragDrop<Ticket[]>;

    component.onDrop(dropEvent, 'IN_PROGRESS');
    await flushMicrotasks();

    // After the rollback, the filtered view arrays must reflect the rolled-back master arrays.
    expect(component.viewTodo).toEqual(component.todo);
    expect(component.viewInProgress).toEqual(component.inProgress);
  });
});

// ─── Done column: solution badge ──────────────────────────────────────────────

describe('TicketBoardComponent — Done column solution badge', () => {
  let fixture: ComponentFixture<TicketBoardComponent>;
  let component: TicketBoardComponent;

  beforeEach(async () => {
    const doneTicket = makeTicket(5, { status: 'DONE', solution: 'DONE' });
    const wontDoTicket = makeTicket(6, { status: 'DONE', solution: 'WONT_DO', owner: 'HUMAN' });
    const boardWithDoneTickets: TicketBoard = {
      DEFINITION: [],
      TODO: [],
      IN_PROGRESS: [],
      ON_HOLD: [],
      DONE: [doneTicket, wontDoTicket],
    };

    const mockService = makeMockTicketService();
    mockService.getBoard.mockReturnValue(of(boardWithDoneTickets));
    mockService.getSummary.mockReturnValue(of(MOCK_SUMMARY));
    await setupTestBed(mockService);

    fixture = TestBed.createComponent(TicketBoardComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('solutionBadgeClass returns solution-done class for DONE solution', () => {
    expect(component.solutionBadgeClass('DONE')).toContain('solution-done');
  });

  it('solutionBadgeClass returns solution-wontdo class for WONT_DO solution', () => {
    expect(component.solutionBadgeClass('WONT_DO')).toContain('solution-wontdo');
  });

  it('solutionLabel returns "Erledigt" for DONE solution', () => {
    expect(component.solutionLabel('DONE')).toBe('Erledigt');
  });

  it('solutionLabel returns "Wird nicht gemacht" for WONT_DO solution', () => {
    expect(component.solutionLabel('WONT_DO')).toBe('Wird nicht gemacht');
  });

  it('done column renders both solution badge labels within THIS component', () => {
    // Scoped to fixture.nativeElement — not document.body — to prevent cross-test leakage.
    const text: string = fixture.nativeElement.textContent ?? '';
    expect(text).toContain('Erledigt');
    expect(text).toContain('Wird nicht gemacht');
  });
});

// ─── Solution badge absent on non-Done cards ──────────────────────────────────

describe('TicketBoardComponent — solution badge absent on non-Done cards', () => {
  let fixture: ComponentFixture<TicketBoardComponent>;

  beforeEach(async () => {
    // Board with only TODO / IN_PROGRESS / ON_HOLD tickets — all solution: null
    const boardNoSolution: TicketBoard = {
      DEFINITION: [],
      TODO: [makeTicket(1), makeTicket(2)],
      IN_PROGRESS: [makeTicket(3, { status: 'IN_PROGRESS' })],
      ON_HOLD: [makeTicket(4, { status: 'ON_HOLD' })],
      DONE: [],
    };

    const mockService = makeMockTicketService();
    mockService.getBoard.mockReturnValue(of(boardNoSolution));
    mockService.getSummary.mockReturnValue(of(MOCK_SUMMARY));
    await setupTestBed(mockService);

    fixture = TestBed.createComponent(TicketBoardComponent);
    fixture.detectChanges();
  });

  it('does not render any solution badge for TODO tickets', () => {
    const solutionBadges = fixture.nativeElement.querySelectorAll(
      '[class*="solution-done"], [class*="solution-wontdo"]',
    );
    expect(solutionBadges.length).toBe(0);
  });

  it('does not render "Erledigt" solution label in the TODO column', () => {
    // The word "Erledigt" appears in the KPI tile label — verify no solution BADGE text.
    // Check that no element with a solution CSS class exists.
    const badges: NodeListOf<Element> = fixture.nativeElement.querySelectorAll(
      '.solution-done, .solution-wontdo',
    );
    expect(badges.length).toBe(0);
  });

  it('does not render "Wird nicht gemacht" solution label anywhere in the board columns', () => {
    // This label only appears on WONT_DO solution badges — should be absent here.
    const boardContainer: HTMLElement | null =
      fixture.nativeElement.querySelector('.board-container');
    expect(boardContainer).toBeTruthy();
    expect(boardContainer!.textContent).not.toContain('Wird nicht gemacht');
  });
});

// ─── Owner badge ──────────────────────────────────────────────────────────────

describe('TicketBoardComponent — owner badge helpers', () => {
  let component: TicketBoardComponent;

  beforeEach(async () => {
    const mockService = makeMockTicketService();
    mockService.getBoard.mockReturnValue(of(makeMockBoard()));
    mockService.getSummary.mockReturnValue(of(MOCK_SUMMARY));
    await setupTestBed(mockService);

    const fixture = TestBed.createComponent(TicketBoardComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('ownerBadgeClass returns "badge owner-ai" for AI owner', () => {
    expect(component.ownerBadgeClass('AI')).toBe('badge owner-ai');
  });

  it('ownerBadgeClass returns "badge owner-human" for HUMAN owner', () => {
    expect(component.ownerBadgeClass('HUMAN')).toBe('badge owner-human');
  });

  it('ownerLabel returns "KI" for AI', () => {
    expect(component.ownerLabel('AI')).toBe('KI');
  });

  it('ownerLabel returns "Mensch" for HUMAN', () => {
    expect(component.ownerLabel('HUMAN')).toBe('Mensch');
  });

  it('todo column contains at least one AI-owned ticket', () => {
    expect(component.todo.some((t) => t.owner === 'AI')).toBe(true);
  });
});

// ─── Type badge helpers ───────────────────────────────────────────────────────

describe('TicketBoardComponent — typeBadgeClass() and typeLabel()', () => {
  let component: TicketBoardComponent;

  beforeEach(async () => {
    const mockService = makeMockTicketService();
    mockService.getBoard.mockReturnValue(of(makeMockBoard()));
    mockService.getSummary.mockReturnValue(of(MOCK_SUMMARY));
    await setupTestBed(mockService);

    const fixture = TestBed.createComponent(TicketBoardComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('typeBadgeClass returns "badge type-feature" for FEATURE', () => {
    expect(component.typeBadgeClass('FEATURE')).toBe('badge type-feature');
  });

  it('typeBadgeClass returns "badge type-bug" for BUG', () => {
    expect(component.typeBadgeClass('BUG')).toBe('badge type-bug');
  });

  it('typeBadgeClass returns "badge type-chore" for CHORE', () => {
    expect(component.typeBadgeClass('CHORE')).toBe('badge type-chore');
  });

  it('typeLabel returns "Feature" for FEATURE', () => {
    expect(component.typeLabel('FEATURE')).toBe('Feature');
  });

  it('typeLabel returns "Bug" for BUG', () => {
    expect(component.typeLabel('BUG')).toBe('Bug');
  });

  it('typeLabel returns "Aufgabe" for CHORE', () => {
    expect(component.typeLabel('CHORE')).toBe('Aufgabe');
  });
});

// ─── "Kürzlich geändert" toggle ────────────────────────────────────────────────

describe('TicketBoardComponent — recent-only toggle', () => {
  let fixture: ComponentFixture<TicketBoardComponent>;
  let component: TicketBoardComponent;

  beforeEach(async () => {
    // toggleRecent() persists to sessionStorage — start from a known-clean slate
    // regardless of what a sibling spec (possibly run before this one under
    // Jasmine's random spec order) may have left behind.
    sessionStorage.removeItem('ticketBoard.recentOnly');

    const mockService = makeMockTicketService();
    mockService.getBoard.mockReturnValue(of(makeMockBoard()));
    mockService.getSummary.mockReturnValue(of(MOCK_SUMMARY));
    await setupTestBed(mockService);

    fixture = TestBed.createComponent(TicketBoardComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    // Several tests below call toggleRecent(), writing to real sessionStorage —
    // clear it so it can't leak recentOnly=true into a sibling spec.
    sessionStorage.removeItem('ticketBoard.recentOnly');
  });

  it('defaults recentOnly to false', () => {
    expect(component.recentOnly).toBe(false);
  });

  it('populates the view arrays with the full arrays after loadBoard()', () => {
    expect(component.viewDefinition).toEqual(component.definition);
    expect(component.viewTodo).toEqual(component.todo);
    expect(component.viewInProgress).toEqual(component.inProgress);
    expect(component.viewOnHold).toEqual(component.onHold);
    expect(component.viewDone).toEqual(component.done);
  });

  it('isRecent() returns true for a ticket updated 30 minutes ago', () => {
    const ticket = makeTicket(100, {
      updatedAt: new Date(Date.now() - 30 * 60 * 1000).toISOString(),
      createdAt: new Date(Date.now() - 30 * 60 * 1000).toISOString(),
    });
    expect(component.isRecent(ticket)).toBe(true);
  });

  it('isRecent() returns false when both createdAt and updatedAt are 90 minutes ago', () => {
    const ticket = makeTicket(101, {
      updatedAt: new Date(Date.now() - 90 * 60 * 1000).toISOString(),
      createdAt: new Date(Date.now() - 90 * 60 * 1000).toISOString(),
    });
    expect(component.isRecent(ticket)).toBe(false);
  });

  it('toggleRecent() sets recentOnly to true and filters the view arrays to only recent tickets', () => {
    // Make one ticket recent, the rest old — reuse the TODO column (2 tickets)
    component.todo[0].updatedAt = new Date(Date.now() - 5 * 60 * 1000).toISOString();
    component.todo[0].createdAt = new Date(Date.now() - 5 * 60 * 1000).toISOString();
    component.todo[1].updatedAt = new Date(Date.now() - 90 * 60 * 1000).toISOString();
    component.todo[1].createdAt = new Date(Date.now() - 90 * 60 * 1000).toISOString();

    component.toggleRecent();

    expect(component.recentOnly).toBe(true);
    expect(component.viewTodo.length).toBe(1);
    expect(component.viewTodo[0].id).toBe(component.todo[0].id);
  });

  it('toggling recentOnly a second time restores the full view arrays (same references)', () => {
    component.toggleRecent();
    expect(component.recentOnly).toBe(true);

    component.toggleRecent();

    expect(component.recentOnly).toBe(false);
    expect(component.viewDefinition).toBe(component.definition);
    expect(component.viewTodo).toBe(component.todo);
    expect(component.viewInProgress).toBe(component.inProgress);
    expect(component.viewOnHold).toBe(component.onHold);
    expect(component.viewDone).toBe(component.done);
  });

  it('renders the "Kürzlich geändert" label by default and flips to "Alle" when pressed', () => {
    const button: HTMLButtonElement = fixture.nativeElement.querySelector(
      '.page-header button.btn-outline-secondary',
    );
    expect(button).toBeTruthy();
    expect(button.textContent).toContain('Kürzlich geändert');

    button.click();
    fixture.detectChanges();

    expect(button.textContent).toContain('Alle');
    expect(button.getAttribute('aria-pressed')).toBe('true');
  });

  it('shows the recent-only info banner while filtering is active, and hides it again when toggled off', () => {
    let banner: HTMLElement | null = fixture.nativeElement.querySelector('.alert-info');
    expect(banner).toBeNull();

    component.toggleRecent();
    fixture.detectChanges();

    banner = fixture.nativeElement.querySelector('.alert-info');
    expect(banner).toBeTruthy();
    expect(banner!.textContent).toContain('Gefiltert');

    component.toggleRecent();
    fixture.detectChanges();

    banner = fixture.nativeElement.querySelector('.alert-info');
    expect(banner).toBeNull();
  });

  it('shows "Keine kürzlich geänderten Tickets" in every column while filtering is active', () => {
    // The mock board tickets are all far outside the 60-minute window, so every column empties out.
    component.toggleRecent();
    fixture.detectChanges();

    const emptyMessages: NodeListOf<HTMLElement> =
      fixture.nativeElement.querySelectorAll('.column-empty');
    expect(emptyMessages.length).toBe(5);
    emptyMessages.forEach((el) => {
      expect(el.textContent).toContain('Keine kürzlich geänderten Tickets');
    });
  });
});

// ─── recentOnly sessionStorage persistence ────────────────────────────────────

describe('TicketBoardComponent — recentOnly sessionStorage persistence', () => {
  const STORAGE_KEY = 'ticketBoard.recentOnly';

  // Create (but do not initialize) a component so the caller can seed sessionStorage
  // BEFORE the first detectChanges()/ngOnInit() call.
  async function createUninitializedComponent(): Promise<{
    fixture: ComponentFixture<TicketBoardComponent>;
    component: TicketBoardComponent;
  }> {
    const mockService = makeMockTicketService();
    mockService.getBoard.mockReturnValue(of(makeMockBoard()));
    mockService.getSummary.mockReturnValue(of(MOCK_SUMMARY));
    await setupTestBed(mockService);

    const fixture = TestBed.createComponent(TicketBoardComponent);
    return { fixture, component: fixture.componentInstance };
  }

  beforeEach(() => {
    // Defensive: start from a known-clean slate regardless of what a sibling
    // spec (possibly run before this one under Jasmine's random spec order)
    // may have left behind — don't rely on other blocks cleaning up first.
    sessionStorage.removeItem(STORAGE_KEY);
  });

  afterEach(() => {
    sessionStorage.removeItem(STORAGE_KEY);
  });

  it('initializes recentOnly to true when sessionStorage holds "true"', async () => {
    sessionStorage.setItem(STORAGE_KEY, 'true');

    const { fixture, component } = await createUninitializedComponent();
    fixture.detectChanges();

    expect(component.recentOnly).toBe(true);
  });

  it('filters the view arrays to match the restored recentOnly value on init', async () => {
    sessionStorage.setItem(STORAGE_KEY, 'true');

    const { fixture, component } = await createUninitializedComponent();
    fixture.detectChanges();

    // Mock board tickets are dated 2024-06-01 — none fall inside the 60-minute
    // "recent" window, so a restored recentOnly=true empties every view array.
    expect(component.viewDefinition.length).toBe(0);
    expect(component.viewTodo.length).toBe(0);
    expect(component.viewInProgress.length).toBe(0);
    expect(component.viewOnHold.length).toBe(0);
    expect(component.viewDone.length).toBe(0);
  });

  it('initializes recentOnly to false when nothing is stored in sessionStorage', async () => {
    const { fixture, component } = await createUninitializedComponent();
    fixture.detectChanges();

    expect(component.recentOnly).toBe(false);
  });

  it('initializes recentOnly to false when sessionStorage holds a value other than "true"', async () => {
    sessionStorage.setItem(STORAGE_KEY, 'false');

    const { fixture, component } = await createUninitializedComponent();
    fixture.detectChanges();

    expect(component.recentOnly).toBe(false);
  });

  it('toggleRecent() writes "true" to sessionStorage when switching filtering on', async () => {
    const { fixture, component } = await createUninitializedComponent();
    fixture.detectChanges();
    expect(component.recentOnly).toBe(false);

    component.toggleRecent();

    expect(sessionStorage.getItem(STORAGE_KEY)).toBe('true');
  });

  it('toggleRecent() writes "false" to sessionStorage when switching filtering off', async () => {
    sessionStorage.setItem(STORAGE_KEY, 'true');
    const { fixture, component } = await createUninitializedComponent();
    fixture.detectChanges();
    expect(component.recentOnly).toBe(true);

    component.toggleRecent();

    expect(sessionStorage.getItem(STORAGE_KEY)).toBe('false');
  });

  it('does not throw on init and defaults recentOnly to false when sessionStorage.getItem() throws', async () => {
    vi.spyOn(sessionStorage, 'getItem').mockImplementation(() => {
      throw new Error('Storage disabled');
    });

    const { fixture, component } = await createUninitializedComponent();

    expect(() => fixture.detectChanges()).not.toThrow();
    expect(component.recentOnly).toBe(false);
  });

  it('toggleRecent() does not throw when sessionStorage.setItem() throws', async () => {
    const { fixture, component } = await createUninitializedComponent();
    fixture.detectChanges();

    vi.spyOn(sessionStorage, 'setItem').mockImplementation(() => {
      throw new Error('Storage disabled');
    });

    expect(() => component.toggleRecent()).not.toThrow();
    // The in-memory toggle still happens even though persistence failed silently.
    expect(component.recentOnly).toBe(true);
  });
});

// ─── Role-based visibility (isAdmin) — R5.14 / R5.17 ─────────────────────────
// Admins see the "Neues Ticket" button and the drag handles; non-admins see
// neither, but the board itself (columns, KPI tiles, badges, comment counts)
// stays fully visible and readable for everyone.

describe('TicketBoardComponent — role-based visibility (isAdmin)', () => {
  // One test below calls toggleRecent(), which persists to sessionStorage —
  // start clean and clean up after so it can't leak into a sibling spec.
  beforeEach(() => {
    sessionStorage.removeItem('ticketBoard.recentOnly');
  });

  afterEach(() => {
    sessionStorage.removeItem('ticketBoard.recentOnly');
  });

  async function createBoard(authService: {
    currentUser: ReturnType<typeof signal<BenutzerInfo | null>>;
  }): Promise<ComponentFixture<TicketBoardComponent>> {
    const mockService = makeMockTicketService();
    mockService.getBoard.mockReturnValue(of(makeMockBoard()));
    mockService.getSummary.mockReturnValue(of(MOCK_SUMMARY));
    await setupTestBed(mockService, undefined, authService);

    const fixture = TestBed.createComponent(TicketBoardComponent);
    fixture.detectChanges();
    return fixture;
  }

  it('shows the "Neues Ticket" button and the drag handles for an admin user', async () => {
    const fixture = await createBoard(makeMockAuthService(adminUser));

    const createButton: HTMLElement | null = fixture.nativeElement.querySelector(
      '.page-header button.btn-primary',
    );
    expect(createButton).toBeTruthy();
    expect(createButton!.textContent).toContain('Neues Ticket');

    const dragHandles = fixture.nativeElement.querySelectorAll('.ticket-drag-handle');
    expect(dragHandles.length).toBeGreaterThan(0);
  });

  it('hides the "Neues Ticket" button and the drag handles for a non-admin user', async () => {
    const fixture = await createBoard(makeMockAuthService(regularUser));

    const createButton: HTMLElement | null = fixture.nativeElement.querySelector(
      '.page-header button.btn-primary',
    );
    expect(createButton).toBeNull();

    const dragHandles = fixture.nativeElement.querySelectorAll('.ticket-drag-handle');
    expect(dragHandles.length).toBe(0);
  });

  it('still navigates to the ticket detail page when a non-admin clicks a card body (R5.14)', async () => {
    const fixture = await createBoard(makeMockAuthService(regularUser));
    const router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate');

    const cardBody: HTMLElement | null = fixture.nativeElement.querySelector(
      '#list-TODO .ticket-body-click',
    );
    expect(cardBody).toBeTruthy();

    cardBody!.click();

    expect(router.navigate).toHaveBeenCalledWith(['/admin/tickets', 1]);
  });

  it('keeps a non-admin card drag-disabled even when recentOnly is false (the OR condition)', async () => {
    const fixture = await createBoard(makeMockAuthService(regularUser));
    const component = fixture.componentInstance;
    expect(component.recentOnly).toBe(false);

    const card: HTMLElement | null = fixture.nativeElement.querySelector('#list-TODO .ticket-card');
    expect(card).toBeTruthy();
    expect(card!.classList.contains('cdk-drag-disabled')).toBe(true);
  });

  it('keeps an admin card drag-disabled when recentOnly is true (the other half of the OR)', async () => {
    // A ticket dated "now" so it survives the recentOnly filter and stays
    // visible in the TODO column while filtering is active.
    const now = new Date().toISOString();
    const recentBoard: TicketBoard = {
      DEFINITION: [],
      TODO: [makeTicket(1, { updatedAt: now, createdAt: now })],
      IN_PROGRESS: [],
      ON_HOLD: [],
      DONE: [],
    };

    const mockService = makeMockTicketService();
    mockService.getBoard.mockReturnValue(of(recentBoard));
    mockService.getSummary.mockReturnValue(of(MOCK_SUMMARY));
    await setupTestBed(mockService, undefined, makeMockAuthService(adminUser));

    const fixture = TestBed.createComponent(TicketBoardComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    component.toggleRecent();
    fixture.detectChanges();
    expect(component.recentOnly).toBe(true);

    const card: HTMLElement | null = fixture.nativeElement.querySelector('#list-TODO .ticket-card');
    expect(card).toBeTruthy();
    expect(card!.classList.contains('cdk-drag-disabled')).toBe(true);
  });

  it('still renders all five columns, KPI tiles, badges, and comment counts for a non-admin user', async () => {
    const boardWithComments: TicketBoard = {
      DEFINITION: [makeTicket(0, { status: 'DEFINITION' })],
      TODO: [makeTicket(1, { type: 'BUG', commentCount: 2 })],
      IN_PROGRESS: [makeTicket(3, { status: 'IN_PROGRESS' })],
      ON_HOLD: [makeTicket(4, { status: 'ON_HOLD', owner: 'HUMAN' })],
      DONE: [makeTicket(5, { status: 'DONE', solution: 'DONE' })],
    };

    const mockService = makeMockTicketService();
    mockService.getBoard.mockReturnValue(of(boardWithComments));
    mockService.getSummary.mockReturnValue(of(MOCK_SUMMARY));
    await setupTestBed(mockService, undefined, makeMockAuthService(regularUser));

    const fixture = TestBed.createComponent(TicketBoardComponent);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('.board-column').length).toBe(5);
    expect(fixture.nativeElement.querySelectorAll('.kpi-tile').length).toBeGreaterThan(0);
    expect(fixture.nativeElement.querySelector('.type-bug')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('.owner-human')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('.ticket-comment-count')?.textContent).toContain(
      '2',
    );
  });
});
