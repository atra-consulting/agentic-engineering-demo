import type { MockedObject } from 'vitest';
import { mockObject } from '../../../../testing/mock-object';
import { TestBed, ComponentFixture } from '@angular/core/testing';
import { flushMicrotasks } from '../../../../testing/flush-microtasks';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';
import { AktivitaetListComponent } from './aktivitaet-list.component';
import { AktivitaetService } from '../../../core/services/aktivitaet.service';
import { Aktivitaet } from '../../../core/models/aktivitaet.model';

describe('AktivitaetListComponent', () => {
  let fixture: ComponentFixture<AktivitaetListComponent>;
  let component: AktivitaetListComponent;
  let mockAktivitaetService: MockedObject<AktivitaetService>;
  let httpMock: HttpTestingController;

  const sampleAktivitaeten: Aktivitaet[] = [
    {
      id: 1,
      typ: 'ANRUF',
      subject: 'Test Anruf',
      description: 'Beschreibung',
      datum: '2024-01-15T10:00:00.000Z',
      createdAt: '2024-01-15T10:00:00.000Z',
      firmaId: 1,
      firmaName: 'Test GmbH',
      personId: null,
      personName: null,
    },
    {
      id: 2,
      typ: 'EMAIL',
      subject: 'Test E-Mail',
      description: 'E-Mail Beschreibung',
      datum: '2024-01-20T09:30:00.000Z',
      createdAt: '2024-01-20T09:30:00.000Z',
      firmaId: null,
      firmaName: null,
      personId: 5,
      personName: 'Max Mustermann',
    },
  ];

  beforeEach(async () => {
    mockAktivitaetService = mockObject({
      listAll: vi.fn().mockName('AktivitaetService.listAll'),
    });
    mockAktivitaetService.listAll.mockReturnValue(of([]));

    await TestBed.configureTestingModule({
      imports: [AktivitaetListComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AktivitaetService, useValue: mockAktivitaetService },
      ],
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);

    fixture = TestBed.createComponent(AktivitaetListComponent);
    component = fixture.componentInstance;
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should create the component', () => {
    fixture.detectChanges();
    expect(component).toBeTruthy();
  });

  it('should call listAll on init', () => {
    fixture.detectChanges();
    expect(mockAktivitaetService.listAll).toHaveBeenCalledTimes(1);
  });

  it('should have datum column with initialSort desc', () => {
    const datumCol = component.columnDefs.find((col) => col.field === 'datum');
    expect(datumCol?.initialSort).toBe('desc');
  });

  it('should start with loading set to true before ngOnInit runs', () => {
    expect(component.loading).toBe(true);
  });

  it('should set loading to false after service responds', async () => {
    fixture.detectChanges();
    await flushMicrotasks();
    expect(component.loading).toBe(false);
  });

  it('should populate rowData with data returned by the service', async () => {
    mockAktivitaetService.listAll.mockReturnValue(of(sampleAktivitaeten));
    fixture.detectChanges();
    await flushMicrotasks();
    expect(component.rowData).toEqual(sampleAktivitaeten);
  });

  it('should show loading spinner while service is pending', async () => {
    const subject = new Subject<Aktivitaet[]>();
    mockAktivitaetService.listAll.mockReturnValue(subject.asObservable());
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-loading-spinner')).not.toBeNull();
    subject.next([]);
    subject.complete();
    await flushMicrotasks();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-loading-spinner')).toBeNull();
  });

  it('should hide spinner and show grid after data loads', async () => {
    mockAktivitaetService.listAll.mockReturnValue(of(sampleAktivitaeten));
    fixture.detectChanges();
    await flushMicrotasks();
    fixture.detectChanges();
    const spinner = fixture.nativeElement.querySelector('app-loading-spinner');
    expect(spinner).toBeNull();
    const grid = fixture.nativeElement.querySelector('ag-grid-angular');
    expect(grid).not.toBeNull();
  });

  it('should set loading to false even when service returns an error', async () => {
    mockAktivitaetService.listAll.mockReturnValue(throwError(() => new Error('fail')));
    fixture.detectChanges();
    await flushMicrotasks();
    expect(component.loading).toBe(false);
  });
});
