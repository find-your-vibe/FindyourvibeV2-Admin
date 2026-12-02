import { Component, OnInit, ViewChild } from '@angular/core';
import {
  UserService,
  User,
} from '../../core/services/user/user.service';
import { ToasterComponent } from 'src/app/components/toaster/toaster.component';

@Component({
  selector: 'app-users',
  templateUrl: './users.component.html',
  styleUrls: ['./users.component.css'],
})
export class UsersComponent implements OnInit {
  @ViewChild(ToasterComponent) toaster?: ToasterComponent;

  users: User[] = [];
  isLoading = true;
  currentPage = 1;
  itemsPerPage = 10;
  totalItems = 0;
  totalPages = 1;
  searchQuery = '';
  selectedStatus: 'all' | 'active' | 'deleted' = 'all';
  selectedBankDetails: 'all' | 'true' | 'false' = 'all';

  // User / Bank Details modal state
  showDetailsModal = false;
  selectedUser: User | null = null;
  isLoadingUserDetails = false;
  copiedField: 'accountNumber' | 'ifscCode' | 'upiId' | null = null;

  constructor(private userService: UserService) {}

  ngOnInit(): void {
    this.loadUsers();
  }

  loadUsers(): void {
    this.isLoading = true;
    this.userService
      .getAllUsers(
        this.currentPage,
        this.itemsPerPage,
        this.searchQuery,
        this.selectedStatus,
        this.selectedBankDetails
      )
      .subscribe({
        next: (response) => {
          this.users = response.data || [];
          this.totalItems = response.pagination?.total || 0;
          this.totalPages = response.pagination?.totalPages || 1;
          this.isLoading = false;
        },
        error: (err) => {
          console.error('Error loading users:', err);
          this.toaster?.showToast(
            'error',
            err?.error?.message || 'Failed to load users.'
          );
          this.isLoading = false;
        },
      });
  }

  onStatusChange(): void {
    this.currentPage = 1;
    this.loadUsers();
  }

  onBankDetailsFilterChange(): void {
    this.currentPage = 1;
    this.loadUsers();
  }

  onItemsPerPageChange(): void {
    this.currentPage = 1;
    this.loadUsers();
  }

  clearSearch(): void {
    this.searchQuery = '';
    this.searchUsers();
  }

  hasBankDetails(user?: User | null): boolean {
    return Boolean(
      user?.bankDetails?.accountNumber && user?.bankDetails?.ifscCode
    );
  }

  openUserDetailsModal(user: User): void {
    this.selectedUser = user;
    this.showDetailsModal = true;
    this.copiedField = null;

    if (!user._id) return;

    this.isLoadingUserDetails = true;
    this.userService.getUserById(user._id).subscribe({
      next: (response) => {
        if (response?.data) {
          this.selectedUser = response.data;
          // Also keep table row synced
          const idx = this.users.findIndex((u) => u._id === response.data._id);
          if (idx !== -1) {
            this.users[idx] = { ...this.users[idx], ...response.data };
          }
        }
        this.isLoadingUserDetails = false;
      },
      error: (err) => {
        console.error('Error loading user details:', err);
        this.toaster?.showToast(
          'error',
          err?.error?.message || 'Failed to fetch latest user details.'
        );
        this.isLoadingUserDetails = false;
      },
    });
  }

  closeDetailsModal(): void {
    this.showDetailsModal = false;
    this.selectedUser = null;
    this.isLoadingUserDetails = false;
    this.copiedField = null;
  }

  copyToClipboard(
    value: string | undefined,
    field: 'accountNumber' | 'ifscCode' | 'upiId',
    label: string
  ): void {
    if (!value) return;

    const markCopied = () => {
      this.copiedField = field;
      this.toaster?.showToast('success', `${label} copied to clipboard`);
      setTimeout(() => {
        if (this.copiedField === field) {
          this.copiedField = null;
        }
      }, 2000);
    };

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(value)
        .then(markCopied)
        .catch(() => this.fallbackCopy(value, markCopied));
    } else {
      this.fallbackCopy(value, markCopied);
    }
  }

  private fallbackCopy(value: string, onSuccess: () => void): void {
    try {
      const textarea = document.createElement('textarea');
      textarea.value = value;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      onSuccess();
    } catch (err) {
      console.error('Clipboard copy failed:', err);
      this.toaster?.showToast('error', 'Unable to copy to clipboard.');
    }
  }

  changePage(page: number): void {
    if (page < 1 || page > this.totalPages) return;
    this.currentPage = page;
    this.loadUsers();
  }

  onRoleChange(user: User, event: Event): void {
    const selectElement = event.target as HTMLSelectElement;
    const newRole = selectElement.value;
    this.updateUserRole(user, newRole);
  }

  updateUserRole(user: User, newRole: string): void {
    if (!user._id) return;

    if (!confirm(`Are you sure you want to change the role to ${newRole}?`)) {
      return;
    }

    this.userService.updateUserRole(user._id, newRole).subscribe({
      next: () => {
        user.role = newRole;
        this.toaster?.showToast('success', `User role updated to ${newRole}.`);
      },
      error: (err) => {
        console.error('Error updating user role:', err);
        this.toaster?.showToast(
          'error',
          err?.error?.message || 'Failed to update user role.'
        );
      },
    });
  }

  deleteUser(userId: string): void {
    if (
      confirm(
        'Are you sure you want to deactivate this user? Their account history will be preserved.'
      )
    ) {
      this.userService.deleteUser(userId).subscribe({
        next: (response) => {
          this.toaster?.showToast(
            'success',
            response?.message || 'User account deactivated successfully!'
          );
          if (this.selectedStatus === 'active') {
            this.users = this.users.filter((u) => u._id !== userId);
            this.totalItems = Math.max(0, this.totalItems - 1);
            if (this.users.length === 0 && this.currentPage > 1) {
              this.currentPage--;
              this.loadUsers();
            }
          } else {
            const target = this.users.find((u) => u._id === userId);
            if (target) {
              target.isDeleted = true;
              target.deletedAt = new Date().toISOString();
            }
          }
        },
        error: (err) => {
          console.error('Error deactivating user:', err);
          this.toaster?.showToast(
            'error',
            err?.error?.message || 'Failed to deactivate user.'
          );
        },
      });
    }
  }

  restoreUser(userId: string): void {
    if (confirm('Are you sure you want to restore access for this user?')) {
      this.userService.restoreUser(userId).subscribe({
        next: (response) => {
          this.toaster?.showToast(
            'success',
            response?.message || 'User account restored successfully!'
          );
          if (this.selectedStatus === 'deleted') {
            this.users = this.users.filter((u) => u._id !== userId);
            this.totalItems = Math.max(0, this.totalItems - 1);
            if (this.users.length === 0 && this.currentPage > 1) {
              this.currentPage--;
              this.loadUsers();
            }
          } else {
            const target = this.users.find((u) => u._id === userId);
            if (target) {
              target.isDeleted = false;
              target.deletedAt = null;
            }
          }
        },
        error: (err) => {
          console.error('Error restoring user:', err);
          this.toaster?.showToast(
            'error',
            err?.error?.message || 'Failed to restore user access.'
          );
        },
      });
    }
  }

  searchUsers(): void {
    this.currentPage = 1; // Reset to first page when searching
    this.loadUsers(); // This will now include the searchQuery
  }

  // Helper method to calculate the minimum value
  getMinValue(a: number, b: number): number {
    return Math.min(a, b);
  }

  getPageNumbers(): number[] {
    const pages: number[] = [];
    const maxVisiblePages = 5;
    let startPage = Math.max(
      1,
      this.currentPage - Math.floor(maxVisiblePages / 2)
    );
    let endPage = startPage + maxVisiblePages - 1;

    if (endPage > this.totalPages) {
      endPage = this.totalPages;
      startPage = Math.max(1, endPage - maxVisiblePages + 1);
    }

    for (let i = startPage; i <= endPage; i++) {
      pages.push(i);
    }
    return pages;
  }
}
