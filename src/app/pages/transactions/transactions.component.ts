import { Component, OnInit, ViewChild } from '@angular/core';
import {
  PaymentService,
  Transaction,
  ReminderCandidate,
  ReminderRunSummary,
  ReminderRunDetail,
  TriggerRemindersOptions,
} from '../../core/services/payments/payment.service';
import { ToasterComponent } from 'src/app/components/toaster/toaster.component';

@Component({
  selector: 'app-admin-transactions',
  templateUrl: './transactions.component.html',
  styleUrls: ['./transactions.component.css']
})
export class TransactionsComponent implements OnInit {
  @ViewChild(ToasterComponent) toaster?: ToasterComponent;

  transactions: Transaction[] = [];
  filteredTransactions: Transaction[] = [];
  isLoading = true;
  currentPage = 1;
  itemsPerPage = 10;
  totalItems = 0;
  totalPages = 0;
  searchTerm = '';
  statusFilter: string = 'all';
  transactionTypes = ['all', 'online', 'offline'];
  statusTypes = ['all', 'pending', 'success', 'failed'];

  // Candidate selector ("Test / Select Specific Users") & Scheduler Testing state
  showSchedulerTesting = false;
  showCandidateSelector = true;
  reminderCandidates: ReminderCandidate[] = [];
  isLoadingCandidates = false;
  candidateSearchTerm = '';
  selectedTransactionIds: string[] = [];

  // Manual reminder trigger & results state
  isRunningReminders = false;
  lastRunMode: 'targeted' | 'scheduled' | 'force_all' | null = null;
  reminderSummary: ReminderRunSummary | null = null;
  reminderDetailFilter: 'all' | 'sent' | 'skipped' | 'failed' = 'all';

  constructor(private paymentService: PaymentService) {}

  ngOnInit(): void {
    this.loadTransactions();
  }

  toggleSchedulerTesting(): void {
    this.showSchedulerTesting = !this.showSchedulerTesting;
    if (this.showSchedulerTesting && this.reminderCandidates.length === 0) {
      this.loadReminderCandidates();
    }
  }

  loadTransactions(): void {
    this.isLoading = true;
    this.paymentService.getAllTransactions(
      this.currentPage,
      this.itemsPerPage,
      this.searchTerm,
      this.statusFilter
    ).subscribe({
      next: (response) => {
        this.transactions = response.data || [];
        this.filteredTransactions = [...this.transactions];
        this.totalItems = response.pagination?.total || 0;

        // Calculate total pages based on total items and items per page
        this.totalPages = Math.ceil(this.totalItems / this.itemsPerPage);

        this.isLoading = false;
      },
      error: (err) => {
        console.error('Error loading transactions:', err);
        this.isLoading = false;
      }
    });
  }

  loadReminderCandidates(): void {
    this.isLoadingCandidates = true;
    this.paymentService.getPendingReminderCandidates(7, this.candidateSearchTerm).subscribe({
      next: (response) => {
        this.reminderCandidates = response.data || [];
        // Keep only selections that still exist in candidates (optional) or preserve across search
        this.isLoadingCandidates = false;
      },
      error: (err) => {
        console.error('Error loading reminder candidates:', err);
        this.isLoadingCandidates = false;
        this.toaster?.showToast(
          'error',
          err?.error?.message || 'Failed to load pending reminder candidates.'
        );
      }
    });
  }

  searchCandidates(): void {
    this.loadReminderCandidates();
  }

  clearCandidateSearch(): void {
    this.candidateSearchTerm = '';
    this.loadReminderCandidates();
  }

  isCandidateSelected(transactionId: string): boolean {
    return this.selectedTransactionIds.includes(transactionId);
  }

  toggleCandidateSelection(transactionId: string): void {
    if (this.isCandidateSelected(transactionId)) {
      this.selectedTransactionIds = this.selectedTransactionIds.filter((id) => id !== transactionId);
    } else {
      this.selectedTransactionIds = [...this.selectedTransactionIds, transactionId];
    }
  }

  areAllVisibleCandidatesSelected(): boolean {
    if (this.reminderCandidates.length === 0) return false;
    return this.reminderCandidates.every((c) => this.isCandidateSelected(c.transactionId));
  }

  toggleSelectAllVisibleCandidates(): void {
    if (this.areAllVisibleCandidatesSelected()) {
      const visibleSet = new Set(this.reminderCandidates.map((c) => c.transactionId));
      this.selectedTransactionIds = this.selectedTransactionIds.filter((id) => !visibleSet.has(id));
    } else {
      const merged = new Set(this.selectedTransactionIds);
      this.reminderCandidates.forEach((c) => merged.add(c.transactionId));
      this.selectedTransactionIds = Array.from(merged);
    }
  }

  clearSelectedCandidates(): void {
    this.selectedTransactionIds = [];
  }

  sendToSelectedCandidates(): void {
    if (this.selectedTransactionIds.length === 0 || this.isRunningReminders) return;

    const count = this.selectedTransactionIds.length;
    if (
      !confirm(
        `Send test payment reminder(s) to ${count} selected transaction(s)? This bypasses cooldowns for the selected rows.`
      )
    ) {
      return;
    }

    this.executeReminderRun(
      { transactionIds: [...this.selectedTransactionIds], force: true },
      'targeted'
    );
  }

  runSchedulerNow(): void {
    if (this.isRunningReminders) return;
    if (
      !confirm(
        'Run the pending payment reminder scheduler now? This checks eligible pending transactions (30 mins to 7 days old) respecting cooldowns and the 2-reminder cap.'
      )
    ) {
      return;
    }

    this.executeReminderRun({}, 'scheduled');
  }

  forceRunAll(): void {
    if (this.isRunningReminders) return;
    if (
      !confirm(
        'FORCE RUN ALL: This will bypass the 30-minute wait, 24-hour cooldown, and 2-reminder cap for ALL pending transactions in the last 7 days. Continue?'
      )
    ) {
      return;
    }

    this.executeReminderRun({ force: true }, 'force_all');
  }

  private executeReminderRun(
    payload: TriggerRemindersOptions,
    mode: 'targeted' | 'scheduled' | 'force_all'
  ): void {
    this.isRunningReminders = true;
    this.reminderDetailFilter = 'all';

    this.paymentService.triggerPendingPaymentReminders(payload).subscribe({
      next: (response) => {
        this.isRunningReminders = false;
        this.lastRunMode = mode;
        const summary = response?.data || {
          found: 0,
          sent: 0,
          skipped: 0,
          failed: 0,
          details: [],
          diagnostics: null
        };
        this.reminderSummary = summary;

        if (summary.skippedRun) {
          this.toaster?.showToast(
            'warning',
            'Reminder job is already running or waiting on DB. Please try again shortly.'
          );
          return;
        }

        if (summary.failed > 0 && summary.sent === 0) {
          this.toaster?.showToast(
            'warning',
            `Reminder run completed: ${summary.found} found, ${summary.failed} failed, ${summary.skipped} skipped.`
          );
        } else {
          this.toaster?.showToast(
            'success',
            `Reminders completed: ${summary.sent} sent, ${summary.skipped} skipped, ${summary.failed} failed (of ${summary.found} found).`
          );
        }

        if (summary.sent > 0 || summary.skipped > 0) {
          this.loadTransactions();
          this.loadReminderCandidates();
        }
      },
      error: (err) => {
        console.error('Error triggering pending payment reminders:', err);
        this.isRunningReminders = false;
        this.toaster?.showToast(
          'error',
          err?.error?.message || 'Failed to trigger pending payment reminders.'
        );
      }
    });
  }

  dismissReminderSummary(): void {
    this.reminderSummary = null;
    this.lastRunMode = null;
    this.reminderDetailFilter = 'all';
  }

  getFilteredReminderDetails(): ReminderRunDetail[] {
    const details = this.reminderSummary?.details || [];
    if (this.reminderDetailFilter === 'all') {
      return details;
    }
    return details.filter((item) => item.status === this.reminderDetailFilter);
  }

  getDetailEmailAddress(detail: ReminderRunDetail): string | null {
    if (typeof detail.email === 'string' && detail.email.trim()) {
      return detail.email;
    }
    const candidate = this.reminderCandidates.find((c) => c.transactionId === detail.id);
    return candidate?.email || null;
  }

  getCandidateIneligibleLabel(reason?: string | null): string {
    switch (reason) {
      case 'waiting_30m_delay':
        return 'Waiting 30m delay';
      case 'in_24h_cooldown':
        return 'In 24h cooldown';
      case 'max_reminders_reached':
        return 'Max reminders (2+)';
      case 'event_missing':
        return 'Event missing';
      case 'event_inactive':
        return 'Event inactive';
      case 'event_ended':
        return 'Event ended';
      case 'no_contact_info':
        return 'No contact info';
      default:
        return reason || 'Not eligible';
    }
  }

  getSkipReasonLabel(reason?: string): string {
    switch (reason) {
      case 'event_missing':
        return 'Event missing / deleted';
      case 'event_inactive':
        return 'Event inactive';
      case 'event_ended':
        return 'Event already ended';
      case 'already_booked':
        return 'User already completed booking';
      case 'no_contact_info':
        return 'No phone or email available';
      case 'event_missing_or_inactive':
        return 'Event missing or inactive';
      default:
        return reason || 'Skipped';
    }
  }

  searchTransactions(): void {
    this.currentPage = 1;
    this.loadTransactions();
  }

  clearSearch(): void {
    this.searchTerm = '';
    this.searchTransactions();
  }

  onStatusFilterChange(): void {
    this.currentPage = 1;
    this.loadTransactions();
  }

  getStatusBadgeClass(status: string): string {
    switch (status) {
      case 'success':
        return 'badge bg-success';
      case 'failed':
        return 'badge bg-danger';
      case 'pending':
        return 'badge bg-warning text-dark';
      default:
        return 'badge bg-secondary';
    }
  }

  pageChanged(page: number): void {
    if (page >= 1 && page <= this.totalPages) {
      this.currentPage = page;
      this.loadTransactions();
    }
  }

  getPageNumbers(): number[] {
    const pages: number[] = [];
    const maxVisiblePages = 5;

    if (this.totalPages <= maxVisiblePages) {
      for (let i = 1; i <= this.totalPages; i++) {
        pages.push(i);
      }
    } else {
      let startPage: number, endPage: number;

      if (this.currentPage <= Math.ceil(maxVisiblePages / 2)) {
        startPage = 1;
        endPage = maxVisiblePages;
      } else if (this.currentPage + Math.floor(maxVisiblePages / 2) >= this.totalPages) {
        startPage = this.totalPages - maxVisiblePages + 1;
        endPage = this.totalPages;
      } else {
        startPage = this.currentPage - Math.floor(maxVisiblePages / 2);
        endPage = this.currentPage + Math.floor(maxVisiblePages / 2);
      }

      for (let i = startPage; i <= endPage; i++) {
        pages.push(i);
      }
    }

    return pages;
  }

  getMinValue(a: number, b: number): number {
    return Math.min(a, b);
  }
}
