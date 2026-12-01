import { Component, OnInit, ViewChild } from '@angular/core';
import {
  PaymentService,
  Transaction,
  ReminderRunSummary,
  ReminderRunDetail,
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

  // Manual reminder trigger state
  isRunningReminders = false;
  forceReminderRun = false;
  lastRunForced = false;
  reminderSummary: ReminderRunSummary | null = null;
  reminderDetailFilter: 'all' | 'sent' | 'skipped' | 'failed' = 'all';

  constructor(private paymentService: PaymentService) {}

  ngOnInit(): void {
    this.loadTransactions();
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

  runPendingReminders(forceOverride?: boolean): void {
    if (this.isRunningReminders) return;

    const useForce = forceOverride !== undefined ? forceOverride : this.forceReminderRun;
    const confirmMessage = useForce
      ? 'FORCE RUN: This will bypass the 30-minute wait, 24-hour cooldown, and 2-reminder cap for all pending transactions in the last 7 days (for testing). Continue?'
      : 'Run pending payment reminders now? This will check eligible pending transactions (30 mins to 7 days old) and send WhatsApp/Email reminders.';

    if (!confirm(confirmMessage)) {
      return;
    }

    this.isRunningReminders = true;
    this.reminderDetailFilter = 'all';

    this.paymentService.triggerPendingPaymentReminders(useForce).subscribe({
      next: (response) => {
        this.isRunningReminders = false;
        this.lastRunForced = useForce;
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
    this.lastRunForced = false;
    this.reminderDetailFilter = 'all';
  }

  getFilteredReminderDetails(): ReminderRunDetail[] {
    const details = this.reminderSummary?.details || [];
    if (this.reminderDetailFilter === 'all') {
      return details;
    }
    return details.filter((item) => item.status === this.reminderDetailFilter);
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
